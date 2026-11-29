// Browser alerts: asking the browser for permission, subscribing it to the server's push messages,
// and switching that off again. The browser does the delivery; /sw.js shows the alert.
import { api } from "~/lib/api-client";

const WORKER_URL = "/sw.js";

/** Whether this browser can receive alerts at all (many embedded and older browsers can't). */
export function webPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** The browser wants the server's public key as bytes, but we have it as URL-safe base64. */
export function urlBase64ToBytes(key: string): Uint8Array<ArrayBuffer> {
  const padded = key + "=".repeat((4 - (key.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register(WORKER_URL);
  return navigator.serviceWorker.ready;
}

/** Whether alerts are on for this browser right now: allowed, and subscribed. */
export async function browserAlertsOn(): Promise<boolean> {
  if (!webPushSupported() || Notification.permission !== "granted") return false;
  const existing = await navigator.serviceWorker.getRegistration(WORKER_URL);
  return Boolean(await existing?.pushManager.getSubscription());
}

export type EnableResult = "on" | "blocked";

/**
 * Switch alerts on. The permission prompt only appears for a click, so call this from one. Throws if
 * the server refuses or can't be reached, with the subscription rolled back so nothing is half on.
 */
export async function enableBrowserAlerts(publicKey: string): Promise<EnableResult> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "blocked";

  const worker = await registration();
  const subscription =
    (await worker.pushManager.getSubscription()) ??
    (await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToBytes(publicKey),
    }));
  try {
    await api("/me/web-push/", { method: "POST", body: subscription.toJSON() });
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
  return "on";
}

/** Switch alerts off for this browser, here and on the server. */
export async function disableBrowserAlerts(): Promise<void> {
  const existing = await navigator.serviceWorker.getRegistration(WORKER_URL);
  const subscription = await existing?.pushManager.getSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  await api("/me/web-push/", { method: "DELETE", body: { endpoint } });
}

/**
 * On sign-out: stop this browser getting the signed-out person's alerts. Best effort, because the
 * person is leaving whether it works or not. The next person to switch alerts on takes it over.
 */
export async function forgetBrowserAlerts(): Promise<void> {
  try {
    if (webPushSupported()) await disableBrowserAlerts();
  } catch {
    // Nothing to do: the server drops a dead address on its own.
  }
}
