function resolveSameOriginUrl(rawUrl, origin) {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return `${origin}/`;
  }
  if (rawUrl.includes('\\') || /[\x00-\x1f\x7f]/.test(rawUrl)) {
    return `${origin}/`;
  }
  try {
    const resolved = new URL(rawUrl, origin);
    if (resolved.origin !== origin) return `${origin}/`;
    return resolved.href;
  } catch {
    return `${origin}/`;
  }
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Bank & Bend',
    body: 'A favorite fishing spot changed.',
    url: '/',
    tag: 'favorite-update',
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        const safeHref = resolveSameOriginUrl(parsed.url, self.location.origin);
        const safePath = safeHref.startsWith(self.location.origin)
          ? safeHref.slice(self.location.origin.length) || '/'
          : '/';
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body : payload.body,
          url: safePath,
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag : payload.tag,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-512.png',
      badge: '/favicon.svg',
      tag: payload.tag,
      data: {url: payload.url},
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveSameOriginUrl(event.notification?.data?.url, self.location.origin);

  event.waitUntil(
    self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if (typeof client.navigate === 'function') {
            return Promise.resolve(client.navigate(targetUrl))
              .catch(() => {})
              .then(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    }),
  );
});
