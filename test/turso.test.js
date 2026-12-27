// Repite todas las pruebas de la API contra un Turso simulado, con su protocolo HTTP
import { DatabaseSync } from 'node:sqlite'

process.env.TURSO_DATABASE_URL = 'libsql://prueba.turso.io'
process.env.TURSO_AUTH_TOKEN = 'secreto'

const db = new DatabaseSync(':memory:')
const red = globalThis.fetch
const valor = (v) =>
  v === null ? { type: 'null' }
    : typeof v === 'string' ? { type: 'text', value: v }
      : Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v }

globalThis.fetch = async (url, op) => {
  if (url !== 'https://prueba.turso.io/v2/pipeline') return red(url, op)
  if (op.headers.Authorization !== 'Bearer secreto') return new Response('', { status: 401 })
  const { sql, args } = JSON.parse(op.body).requests[0].stmt
  const filas = db.prepare(sql).all(...args.map((a) => (a.type === 'null' ? null : a.type === 'integer' ? Number(a.value) : a.value)))
  const cols = Object.keys(filas[0] ?? {})
  return Response.json({
    results: [{ type: 'ok', response: { type: 'execute', result: { cols: cols.map((name) => ({ name })), rows: filas.map((f) => cols.map((c) => valor(f[c]))) } } }],
  })
}

await import('./api.test.js')
