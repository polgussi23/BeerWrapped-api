// src/config/db.config.js
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

export const connectionConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  // Sense això, un objecte JSON enviat pel client es converteix en SQL
  // (p. ex. {"email": 1} -> `email` = 1) i pot afectar tots els usuaris.
  stringifyObjects: true,
};

const pool = mysql.createPool({
  ...connectionConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

export default pool;
