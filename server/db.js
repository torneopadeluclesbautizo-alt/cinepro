import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { ErrorHttp } from './errores.js'

/** Ejecuta una sentencia y devuelve sus filas. En la nube usa Turso; en local, un archivo SQLite. */
export const consultar = process.env.TURSO_DATABASE_URL ? conectarTurso() : abrirArchivo()

function abrirArchivo() {
  const ruta = process.env.DB_PATH || 'datos/cinepro.db'
  if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true })
  const db = new DatabaseSync(ruta)
  db.exec('PRAGMA journal_mode = WAL')
  return async (sql, ...args) => db.prepare(sql).all(...args)
}

function conectarTurso() {
  const url = `${process.env.TURSO_DATABASE_URL.trim().replace(/^(libsql|turso):/, 'https:').replace(/\/$/, '')}/v2/pipeline`
  const headers = { Authorization: `Bearer ${process.env.TURSO_AUTH_TOKEN?.trim()}`, 'Content-Type': 'application/json' }

  return async (sql, ...args) => {
    let resultado
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql, args: args.map(aTurso) } }, { type: 'close' }] }),
        signal: AbortSignal.timeout(10000),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      resultado = (await r.json()).results[0]
      if (resultado.type !== 'ok') throw new Error(resultado.error?.message)
    } catch (e) {
      console.error('Turso:', e.message)
      throw new ErrorHttp(503, 'Las cuentas no responden ahora mismo. Prueba otra vez en unos segundos.')
    }
    const { cols, rows } = resultado.response.result
    return rows.map((fila) => Object.fromEntries(fila.map((v, i) => [cols[i].name, deTurso(v)])))
  }
}

// Turso manda los enteros como texto, para no perder precisión
const aTurso = (v) =>
  v === null ? { type: 'null' }
    : typeof v === 'string' ? { type: 'text', value: v }
      : Number.isInteger(v) ? { type: 'integer', value: String(v) }
        : { type: 'float', value: v }
const deTurso = (v) => (v.type === 'null' ? null : v.type === 'integer' ? Number(v.value) : v.value)

await consultar(`CREATE TABLE IF NOT EXISTS usuarios (
  id      INTEGER PRIMARY KEY,
  nombre  TEXT NOT NULL UNIQUE COLLATE NOCASE,
  clave   TEXT NOT NULL,
  filtros TEXT NOT NULL DEFAULT ''
)`)
await consultar(`CREATE TABLE IF NOT EXISTS sesiones (
  hash       TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  caduca     INTEGER NOT NULL
)`)
await consultar(`CREATE TABLE IF NOT EXISTS guardados (
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo       TEXT NOT NULL CHECK (tipo IN ('movie', 'tv')),
  tmdb_id    INTEGER NOT NULL,
  titulo     TEXT NOT NULL,
  poster     TEXT,
  anio       TEXT,
  nota       REAL,
  pendiente  INTEGER NOT NULL DEFAULT 0,
  favorito   INTEGER NOT NULL DEFAULT 0,
  visto      INTEGER NOT NULL DEFAULT 0,
  cambiado   INTEGER NOT NULL,
  PRIMARY KEY (usuario_id, tipo, tmdb_id)
)`)
