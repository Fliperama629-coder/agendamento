// Guarda SÓ os arquivos do app (página, código, estilos, ícones, fotos do exemplo) para ele abrir sem internet e poder ser instalado.
// NUNCA guarda dados: tudo que vem do servidor (outro endereço) passa direto, sem cópia.
// Versão nova: o app nota que há um arquivo novo esperando e mostra "Versão nova · Atualizar".
const CAIXA = 'agendamento-arquivos-mx9cqr42';
const PRAZO_REDE = 3000; // com sinal fraco, depois de 3 s abre a cópia guardada (e atualiza por trás)

const BASICOS = ['./', './index.html', './manifest.webmanifest', './icone.svg', './icone-192.png', './icone-512.png', './icone-mascara-512.png', './termos.html', './privacidade.html'];
const EXEMPLO = ['capa', 'perfil', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'p1', 'p2', 'p3', 's1', 's2', 's3', 's4', 's5'].map((n) => `./exemplo/${n}.jpg`);

self.addEventListener('install', (e) => {
  // guarda um por um: se um arquivo falhar, os outros continuam guardados
  e.waitUntil(
    caches.open(CAIXA).then((c) => Promise.all([...BASICOS, ...EXEMPLO].map((u) => c.add(u).catch(() => {})))),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// o app pede para trocar pela versão nova quando a pessoa toca em "Atualizar" (só aceita janelas do próprio app)
self.addEventListener('message', (e) => {
  const s = e.source;
  if (e.data === 'atualizar' && s && s.type === 'window' && typeof s.url === 'string' && s.url.startsWith(self.registration.scope)) self.skipWaiting();
});

// só guarda a página se for mesmo a do app (uma rede com portal de login pode devolver outra página com status 200)
async function paginaDoApp(resp, principal) {
  if (!resp.ok || resp.type === 'opaque') return false;
  if (!(resp.headers.get('content-type') || '').includes('text/html')) return false;
  try {
    const t = await resp.clone().text();
    return principal ? t.includes('id="root"') : t.includes('Agendamento');
  } catch {
    return false;
  }
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return; // servidor, WhatsApp etc.: direto
  if (r.mode === 'navigate') {
    const principal = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
    const chave = principal ? './index.html' : r;
    const rede = fetch(r);
    // atualiza a cópia guardada por trás, mesmo que a internet demore mais que o prazo
    e.waitUntil(
      rede
        .then(async (resp) => {
          if (await paginaDoApp(resp, principal)) {
            const c = await caches.open(CAIXA);
            await c.put(chave, resp.clone());
          }
        })
        .catch(() => {}),
    );
    e.respondWith(
      (async () => {
        const guardada = await caches.match(chave, { ignoreSearch: true });
        const viva = rede.then((x) => x, () => null);
        let resp;
        if (guardada) {
          const prazo = new Promise((res) => setTimeout(() => res(null), PRAZO_REDE));
          resp = await Promise.race([viva, prazo]);
        } else {
          resp = await viva;
        }
        if (resp) return resp;
        if (guardada) return guardada;
        if (principal || !/\.html$/.test(url.pathname)) return (await caches.match('./')) || Response.error();
        return Response.error();
      })(),
    );
    return;
  }
  // arquivos com nome que muda a cada versão (assets/...) e fotos do exemplo: guardado primeiro; os outros: internet primeiro
  const fixo = url.pathname.includes('/assets/') || url.pathname.includes('/exemplo/');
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
