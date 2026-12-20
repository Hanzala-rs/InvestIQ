// Web push only (P5.4): show the alert text the server sends.
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "InvestIQ", {
      body: data.body || "",
    }),
  );
});
