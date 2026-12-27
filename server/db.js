import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const ruta = process.env.DB_PATH || 'datos/cinepro.db'
if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true })

export const db = new DatabaseSync(ruta)

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS usuarios (
    id      INTEGER PRIMARY KEY,
    nombre  TEXT NOT NULL UNIQUE COLLATE NOCASE,
    clave   TEXT NOT NULL,
    filtros TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS sesiones (
    hash       TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    caduca     INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS guardados (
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
  );
`)
