import {
  createStart,
  createMiddleware,
  type CustomFetch,
} from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

function allowedAppOrigins(): Set<string> {
  const configured = [
    process.env["APP_URL"] ?? "",
    ...(process.env["APP_ALLOWED_ORIGINS"] ?? "").split(","),
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
  ];
  return new Set(
    configured
      .map((value) => value.trim())
      .filter((value) => value.length > 0),
  );
}

function corsHeaders(origin: string, requestedHeaders?: string | null): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": requestedHeaders || "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  });
  return headers;
}

const corsMiddleware = createMiddleware().server(async ({ next }) => {
  const request = getRequest();
  const origin = request.headers.get("origin");
  const allowed = origin !== null && allowedAppOrigins().has(origin);

  if (request.method === "OPTIONS") {
    if (!allowed || !origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin, request.headers.get("access-control-request-headers")),
    });
  }

  if (allowed && origin) {
    const headers = corsHeaders(origin, request.headers.get("access-control-request-headers"));
    headers.forEach((value, key) => setResponseHeader(key, value));
  }

  return next();
});

const appOriginGuard = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const request = getRequest();
  const origin = request.headers.get("origin");
  if (!origin || !allowedAppOrigins().has(origin)) {
    throw new Error("Request origin is not allowed.");
  }
  return next();
});

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

const serverFnFetch: CustomFetch = (url, init) => {
  const apiOrigin = import.meta.env["VITE_SERVER_FN_ORIGIN"];
  if (typeof window !== "undefined" && apiOrigin) {
    return fetch(new URL(String(url), apiOrigin), init);
  }
  return fetch(url, init);
};

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth, appOriginGuard],
  requestMiddleware: [corsMiddleware, errorMiddleware],
  serverFns: { fetch: serverFnFetch },
}));
