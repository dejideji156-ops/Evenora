// Supabase auth persistence for the production web app and Android WebView.
// No editor or preview-session broker is used in production.
export interface PreviewAuthStorage {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
}

export function brokeredPreviewStorage(): PreviewAuthStorage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const storage = window.localStorage;
    storage.getItem("__evenora_storage_probe__");
    return storage;
  } catch {
    // Supabase falls back to in-memory auth when WebView/browser storage is unavailable.
    return undefined;
  }
}
