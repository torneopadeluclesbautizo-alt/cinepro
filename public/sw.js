// El servidor sustituye estas dos marcas: la versión cambia sola cuando cambia cualquier archivo de public/
const VERSION = '__VERSION__'
const ARCHIVOS = ['__ARCHIVOS__']

const APP = `app-${VERSION}`
const CATALOGO = 'catalogo'
// Un servidor dormido tarda hasta un minuto: pasado este tiempo se enseña lo último que se vio
const PACIENCIA = 1200
const MAX_CATALOGO = 80

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(APP).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== APP && k !== CATALOGO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  // La sesión es personal y nunca se guarda aquí
  if (url.pathname === '/api/yo') return
  if (url.pathname.startsWith('/api/')) e.respondWith(catalogo(e))
  else e.respondWith(app(e.request))
})

async function app(peticion) {
  const c = await caches.open(APP)
  return (await c.match(peticion.mode === 'navigate' ? '/' : peticion)) ?? fetch(peticion)
}

async function catalogo(e) {
  const c = await caches.open(CATALOGO)
  const guardada = await c.match(e.request)
  const red = fetch(e.request).then(async (r) => {
    if (r.ok && r.headers.get('content-type')?.includes('json')) {
      await c.delete(e.request)
      await c.put(e.request, r.clone())
      const claves = await c.keys()
      await Promise.all(claves.slice(0, -MAX_CATALOGO).map((k) => c.delete(k)))
    }
    return r
  })
  if (!guardada) return red
  // La petición sigue aunque ya se haya enseñado la copia, para tenerla al día la próxima vez
  e.waitUntil(red.catch(() => {}))
  const espera = new Promise((ok) => setTimeout(ok, PACIENCIA, guardada))
  return Promise.race([red.then((r) => (r.ok ? r : guardada), () => guardada), espera])
}
