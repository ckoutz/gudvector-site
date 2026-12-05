// Oma Approve's service worker (scope /approve): shows Oma's push and opens
// the app when it's tapped. The push says only what is asked; the numbers
// appear in the app.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title || "Oma needs your OK", {
      body: data.body || "Open Oma Approve to answer.",
      icon: "/approve/icon-192.png",
      tag: "oma-approve",
      renotify: true,
      requireInteraction: true,
      data: { url: "/approve" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const window of windows) {
        if (new URL(window.url).pathname.startsWith("/approve") && "focus" in window) return window.focus();
      }
      return self.clients.openWindow("/approve");
    }),
  );
});
