// Guarda SÓ os arquivos do app (página, código, estilos, ícones) para ele abrir sem internet e poder ser instalado.
// NUNCA guarda dados: tudo que vem do servidor (outro endereço) passa direto, sem cópia.
// Versão nova: o app nota que há um arquivo novo esperando e mostra "Versão nova · Atualizar".
const CAIXA = 'agendamento-arquivos-mx7n8diu';

self.addEventListener('install', (e) => {
  // a página principal já fica guardada na instalação
  e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icone.svg', './icone-192.png', './icone-512.png', './icone-mascara-512.png', './termos.html', './privacidade.html'])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// o app pede para trocar pela versão nova quando a pessoa toca em "Atualizar"
self.addEventListener('message', (e) => {
  if (e.data === 'atualizar') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return; // servidor, WhatsApp etc.: direto
  if (r.mode === 'navigate') {
    // página: tenta a internet primeiro (pega versão nova); sem internet, a guardada
    const principal = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
    e.respondWith(
      fetch(r)
        .then((resp) => {
          if (resp.ok) {
            const copia = resp.clone();
            caches.open(CAIXA).then((c) => c.put(principal ? './index.html' : r, copia));
          }
          return resp;
        })
        .catch(() => (principal ? caches.match('./index.html') : caches.match(r, { ignoreSearch: true })).then((x) => x || (principal || /\.html$/.test(url.pathname) === false ? caches.match('./') : Response.error()))),
    );
    return;
  }
  // arquivos com nome que muda a cada versão (assets/...): guardado primeiro; os outros: internet primeiro
  const fixo = url.pathname.includes('/assets/');
  e.respondWith(
    fixo
      ? caches.match(r).then(
          (x) =>
            x ||
            fetch(r).then((resp) => {
              if (resp.ok) {
                const copia = resp.clone();
                caches.open(CAIXA).then((c) => c.put(r, copia));
              }
              return resp;
            }),
        )
      : fetch(r)
          .then((resp) => {
            if (resp.ok) {
              const copia = resp.clone();
              caches.open(CAIXA).then((c) => c.put(r, copia));
            }
            return resp;
          })
          .catch(() => caches.match(r).then((x) => x || Response.error())),
  );
});
