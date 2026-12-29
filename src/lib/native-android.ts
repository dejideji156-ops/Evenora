import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import { FilePicker } from "@capawesome/capacitor-file-picker";

export function isNativeAndroid(): boolean {
  return typeof window !== "undefined" && Capacitor.getPlatform() === "android";
}

function notificationId(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483647 || 1;
}

/** Schedule a real Android notification for 9:00 AM on a record due date. */
export async function scheduleLifeItemReminder(id: string, title: string, dueDate: string): Promise<"scheduled" | "permission-denied" | "past" | "not-android"> {
  if (!isNativeAndroid()) return "not-android";
  const at = new Date(dueDate + "T09:00:00");
  if (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now()) return "past";
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") permission = await LocalNotifications.requestPermissions();
  if (permission.display !== "granted") return "permission-denied";
  const idNumber = notificationId(id);
  await LocalNotifications.cancel({ notifications: [{ id: idNumber }] });
  await LocalNotifications.schedule({
    notifications: [{
      id: idNumber,
      title: "EVENORA reminder",
      body: title,
      schedule: { at, allowWhileIdle: true },
      extra: { lifeItemId: id },
    }],
  });
  return "scheduled";
}

/** Opens Android’s native document picker and returns a File for the existing private upload flow. */
export async function pickNativeDocument(): Promise<File | null> {
  if (!isNativeAndroid()) return null;
  const result = await FilePicker.pickFiles({
    multiple: false,
    readData: true,
    types: [
      "application/pdf", "image/*", "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "text/csv", "text/plain", "application/octet-stream",
    ],
  });
  const picked = result.files[0];
  if (!picked) return null;
  if (!picked.data) throw new Error("Android did not return the selected file data. Please try another file.");
  const binary = atob(picked.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], picked.name, { type: picked.mimeType || "application/octet-stream" });
}

/** Uses the Android Sharesheet for a record. */
export async function shareLifeItem(title: string, detail: string): Promise<void> {
  if (isNativeAndroid()) {
    await Share.share({ title, text: detail, dialogTitle: "Share with" });
    return;
  }
  if (typeof navigator !== "undefined" && navigator.share) {
    await navigator.share({ title, text: detail });
    return;
  }
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(title + "\n" + detail);
  }
}

/** Respect Android’s system Back button rather than trapping users in the WebView. */
export function listenForAndroidBackButton(): () => void {
  if (!isNativeAndroid()) return () => undefined;
  let listener: PluginListenerHandle | undefined;
  void App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else App.exitApp();
  }).then((handle) => { listener = handle; });
  return () => { void listener?.remove(); };
}
