import mysql from 'mysql2/promise';
import { readdir, readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { connectionConfig } from './db.config.js';

const SQL_DIR = new URL('../../sql/', import.meta.url);
const LOCK_NAME = 'beerwrapped_migrations';
const LOCK_TIMEOUT_S = 30;
const CONNECT_ATTEMPTS = 10;
const CONNECT_RETRY_MS = 3000;

// Si el servidor s'acaba d'engegar, la base de dades pot trigar una mica més
const UNAVAILABLE_ERRORS = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST']);

const connect = async () => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await mysql.createConnection({ ...connectionConfig, multipleStatements: true });
    } catch (error) {
      if (!UNAVAILABLE_ERRORS.has(error.code) || attempt >= CONNECT_ATTEMPTS) throw error;
      console.warn(`Base de dades no disponible (${error.code}). Reintent ${attempt}/${CONNECT_ATTEMPTS - 1}...`);
      await new Promise((resolve) => setTimeout(resolve, CONNECT_RETRY_MS));
    }
  }
};

/**
 * Aplica, per ordre de nom, els fitxers de sql/ que encara no s'han aplicat.
 *
 * MariaDB no pot desfer un CREATE o un ALTER: si un fitxer falla a mitges es
 * torna a executar sencer, així que han de ser repetibles (IF NOT EXISTS).
 * Un fitxer ja aplicat no s'ha de modificar: cal afegir-ne un de nou.
 */
export const runMigrations = async (sqlDir = SQL_DIR) => {
  const files = (await readdir(sqlDir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
  const connection = await connect();

  try {
    // Evita que dues instàncies de l'API apliquin el mateix alhora
    const [[lock]] = await connection.query('SELECT GET_LOCK(?, ?) AS ok', [LOCK_NAME, LOCK_TIMEOUT_S]);
    if (lock.ok !== 1) throw new Error('Una altra instància està actualitzant la base de dades');

    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(255) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
    );
    const [rows] = await connection.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));

    for (const file of files.filter((f) => !applied.has(f))) {
      try {
        await connection.query(await readFile(new URL(file, sqlDir), 'utf-8'));
        await connection.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      } catch (error) {
        throw new Error(`Ha fallat ${fileURLToPath(new URL(file, sqlDir))}: ${error.message}`, { cause: error });
      }
      console.log(`Base de dades actualitzada: ${file}`);
    }
  } finally {
    await connection.end(); // també allibera el lock
  }
};
