// The website's service worker. It has one job: show an alert when the server pushes one, even
// when no tab of the website is open, and open the right page when it is clicked. It does no
// caching, so it can never show an old version of the site.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data ? event.data.text() : "" };
  }

  const data = message.data || {};
  event.waitUntil(
    self.registration.showNotification(message.title || "IndianLocalStore", {
      body: message.body || "",
      icon: "/favicon.svg",
      // One alert per notification: a repeat of the same one replaces it instead of stacking.
      tag: data.notification_id || undefined,
      data: { route: data.route || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  // Only ever go to a page of this website, whatever the message says.
  let target = new URL("/", self.location.origin);
  try {
    const wanted = new URL(event.notification.data?.route || "/", self.location.origin);
    if (wanted.origin === self.location.origin) target = wanted;
  } catch {
    // Keep the home page.
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target.href);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    }),
  );
});
