import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { consultar } from './db.js'
import { ErrorHttp } from './errores.js'

const cifrar = promisify(scrypt)
const DURACION = 30 * 24 * 3600 * 1000
const COOKIE = 'cinepro'

const sha = (texto) => createHash('sha256').update(texto).digest('hex')

async function crearClave(clave) {
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${(await cifrar(clave, sal, 64)).toString('hex')}`
}

async function comprobarClave(clave, guardada) {
  const [sal, hash] = guardada.split(':').map((h) => Buffer.from(h, 'hex'))
  return timingSafeEqual(await cifrar(clave, sal, 64), hash)
}

// Se compara también cuando el usuario no existe, para que la respuesta tarde lo mismo
const claveFalsa = await crearClave(randomBytes(16).toString('hex'))

// shortcut: intentos en memoria, por proceso. Pasar a la base de datos si hay varias instancias
const intentos = new Map()
const VENTANA = 15 * 60 * 1000

function frenar(id) {
  const ahora = Date.now()
  for (const [k, v] of intentos) if (v.hasta < ahora) intentos.delete(k)
  const i = intentos.get(id) ?? { fallos: 0, hasta: ahora + VENTANA }
  if (i.fallos >= 8) throw new ErrorHttp(429, 'Demasiados intentos. Espera 15 minutos y prueba otra vez.')
  i.fallos++
  intentos.set(id, i)
}

function leerCredenciales({ nombre, clave }) {
  if (typeof nombre !== 'string' || typeof clave !== 'string') throw new ErrorHttp(400, 'Faltan el usuario o la contraseña.')
  return { nombre: nombre.trim().normalize('NFC'), clave }
}

async function abrirSesion(usuarioId, segura) {
  const token = randomBytes(32).toString('base64url')
  await consultar('DELETE FROM sesiones WHERE caduca < ?', Date.now())
  await consultar('INSERT INTO sesiones VALUES (?, ?, ?)', sha(token), usuarioId, Date.now() + DURACION)
  return cookie(token, DURACION / 1000, segura)
}

const cookie = (valor, segundos, segura) =>
  `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}${segura ? '; Secure' : ''}`

const leerToken = (req) => req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`))?.[1]

export async function registrar(cuerpo, { segura }) {
  const { nombre, clave } = leerCredenciales(cuerpo)
  if (!/^[\p{L}\p{N}_. -]{3,24}$/u.test(nombre)) throw new ErrorHttp(400, 'El usuario debe tener de 3 a 24 letras o números.')
  if (clave.length < 8 || clave.length > 200) throw new ErrorHttp(400, 'La contraseña debe tener al menos 8 caracteres.')
  const hash = await crearClave(clave)
  const [u] = await consultar('INSERT INTO usuarios (nombre, clave) VALUES (?, ?) ON CONFLICT (nombre) DO NOTHING RETURNING id, nombre, filtros', nombre, hash)
  if (!u) throw new ErrorHttp(409, 'Ese usuario ya existe. Elige otro o inicia sesión.')
  return { cookie: await abrirSesion(u.id, segura), usuario: u }
}

export async function entrar(cuerpo, { segura, ip }) {
  const { nombre, clave } = leerCredenciales(cuerpo)
  const id = `${ip}|${nombre.toLowerCase()}`
  frenar(id)
  const [u] = await consultar('SELECT * FROM usuarios WHERE nombre = ?', nombre)
  const vale = await comprobarClave(clave.slice(0, 200), u?.clave ?? claveFalsa)
  if (!u || !vale) throw new ErrorHttp(401, 'Usuario o contraseña incorrectos.')
  intentos.delete(id)
  return { cookie: await abrirSesion(u.id, segura), usuario: u }
}

export async function salir(req, { segura }) {
  const token = leerToken(req)
  if (token) await consultar('DELETE FROM sesiones WHERE hash = ?', sha(token))
  return cookie('', 0, segura)
}

export async function usuarioDe(req) {
  const token = leerToken(req)
  if (!token) return null
  const [u] = await consultar(
    'SELECT u.id, u.nombre, u.filtros FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.hash = ? AND s.caduca > ?',
    sha(token), Date.now())
  return u ?? null
}
