import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'

process.env.DB_PATH = ':memory:'
process.env.TMDB_API_KEY = 'prueba'
// Las pruebas nunca tocan una base de datos real: solo vale el Turso simulado de turso.test.js
if (process.env.TURSO_AUTH_TOKEN !== 'secreto') process.env.TURSO_DATABASE_URL = ''

// TMDB simulado: los tests no salen a internet
const red = globalThis.fetch
let ultima
globalThis.fetch = (url, op) => {
  if (!String(url).startsWith('https://api.themoviedb.org')) return red(url, op)
  ultima = new URL(url)
  const m = ultima.pathname.match(/\/(movie|tv)\/(\d+)$/)
  if (m?.[2] === '404') return Promise.resolve(new Response('{}', { status: 404 }))
  if (m) return Promise.resolve(Response.json({ id: Number(m[2]), title: `Título ${m[2]}`, release_date: '1999-03-31', vote_average: 8 }))
  return Promise.resolve(Response.json({ page: 1, total_pages: 900, total_results: 1, results: [{ id: 1, title: 'Una' }] }))
}

const { servidor } = await import('../server/index.js')
let base
before(() => new Promise((ok) => servidor.listen(0, () => { base = `http://localhost:${servidor.address().port}`; ok() })))
after(() => servidor.close())

async function pedir(metodo, ruta, cuerpo, cookie = '') {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: { cookie, ...(cuerpo && { 'content-type': 'application/json' }) },
    body: cuerpo && JSON.stringify(cuerpo),
  })
  return { estado: r.status, datos: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] }
}
const alta = async (nombre) => (await pedir('POST', '/api/registro', { nombre, clave: 'palomitas1' })).cookie

test('registro, entrada y salida', async () => {
  const cookie = await alta('Mario')
  assert.equal((await pedir('GET', '/api/yo', null, cookie)).datos.usuario.nombre, 'Mario')
  assert.equal((await pedir('POST', '/api/registro', { nombre: 'mario', clave: 'palomitas1' })).estado, 409)
  assert.equal((await pedir('POST', '/api/registro', { nombre: 'Otro', clave: 'corta' })).estado, 400)
  assert.equal((await pedir('POST', '/api/entrar', { nombre: 'Mario', clave: 'incorrecta' })).estado, 401)
  assert.equal((await pedir('POST', '/api/entrar', { nombre: 'mario', clave: 'palomitas1' })).estado, 200)
  await pedir('POST', '/api/salir', {}, cookie)
  assert.equal((await pedir('GET', '/api/yo', null, cookie)).datos.usuario, null)
})

test('las listas se guardan por usuario y sobreviven a otra sesión', async () => {
  const ana = await alta('Ana')
  const luis = await alta('Luis')
  await pedir('PUT', '/api/guardados/movie/603', { lista: 'pendiente', activo: true }, ana)
  await pedir('PUT', '/api/guardados/movie/603', { lista: 'favorito', activo: true }, ana)
  // Verla la saca de pendientes, sin tocar favoritos
  const { datos } = await pedir('PUT', '/api/guardados/movie/603', { lista: 'visto', activo: true }, ana)
  assert.deepEqual([datos.titulo, datos.anio, datos.pendiente, datos.favorito, datos.visto], ['Título 603', '1999', 0, 1, 1])

  const otra = (await pedir('POST', '/api/entrar', { nombre: 'Ana', clave: 'palomitas1' })).datos
  assert.equal(otra.guardados.length, 1)
  assert.equal((await pedir('GET', '/api/yo', null, luis)).datos.guardados.length, 0)

  await pedir('PUT', '/api/guardados/movie/603', { lista: 'visto', activo: false }, ana)
  assert.equal((await pedir('PUT', '/api/guardados/movie/603', { lista: 'favorito', activo: false }, ana)).datos, null)
  assert.equal((await pedir('GET', '/api/yo', null, ana)).datos.guardados.length, 0)
})

test('rechaza lo que no debe entrar', async () => {
  const cookie = await alta('Eva')
  assert.equal((await pedir('PUT', '/api/guardados/movie/1', { lista: 'pendiente', activo: true })).estado, 401)
  assert.equal((await pedir('PUT', '/api/guardados/movie/1', { lista: 'clave', activo: true }, cookie)).estado, 400)
  assert.equal((await pedir('PUT', '/api/guardados/movie/404', { lista: 'visto', activo: true }, cookie)).estado, 404)
  const formulario = await fetch(`${base}/api/salir`, { method: 'POST', headers: { cookie }, body: 'x=1' })
  assert.equal(formulario.status, 415)
  // .env no lleva extensión, así que responde la página de la app, nunca el archivo
  assert.match(await (await fetch(`${base}/..%2f.env`)).text(), /^<!doctype html>/)
  for (const ruta of ['/..%2fpackage.json', '/..%5cpackage.json', '/x/..%2f..%2f..%2fserver/db.js']) {
    assert.equal((await fetch(base + ruta)).status, 404, ruta)
  }
})

test('frena la fuerza bruta', async () => {
  await alta('Blanco')
  for (let i = 0; i < 8; i++) await pedir('POST', '/api/entrar', { nombre: 'Blanco', clave: 'no-es-esta' })
  assert.equal((await pedir('POST', '/api/entrar', { nombre: 'Blanco', clave: 'palomitas1' })).estado, 429)
})

test('los filtros de explorar llegan bien a TMDB', async () => {
  const { datos } = await pedir('GET', '/api/explorar?tipo=tv&genero=18,x,35&plataforma=8,337&desde=1990&hasta=1999&nota=7&orden=valoradas')
  const p = ultima.searchParams
  assert.ok(ultima.pathname.endsWith('/discover/tv'))
  assert.equal(p.get('with_genres'), '18,35')
  assert.equal(p.get('with_watch_providers'), '8|337')
  assert.equal(p.get('first_air_date.gte'), '1990-01-01')
  assert.equal(p.get('first_air_date.lte'), '1999-12-31')
  assert.equal(p.get('vote_average.gte'), '7')
  assert.equal(datos.paginas, 500)
})

test('el service worker lista archivos que existen y no guarda la sesión', async () => {
  const sw = await (await fetch(`${base}/sw.js`)).text()
  const archivos = JSON.parse(sw.match(/const ARCHIVOS = (.*)/)[1])
  assert.match(sw, /VERSION = '[0-9a-f]{12}'/)
  assert.ok(archivos.includes('/') && archivos.includes('/js/app.js') && !archivos.includes('/sw.js'))
  for (const a of archivos) assert.equal((await fetch(base + a)).status, 200, a)
})
