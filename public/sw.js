// Service worker minimal: e bën panelin të instalueshëm si aplikacion (kur hapet me HTTPS/localhost).
// Nuk ruan asgjë në cache, sepse paneli tregon gjithmonë gjendjen live të TV-ve.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
