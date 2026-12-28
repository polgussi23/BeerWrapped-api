// src/models/user.model.js
import db from '../config/db.config.js';

const UserModel = {
  findByUsername: async (username) => {
    const [rows] = await db.query('SELECT * FROM users WHERE BINARY username = ?', [username]);
    return rows[0];
  },
  findByEmail: async (email) => {
    const [rows] = await db.query('SELECT * FROM users WHERE BINARY email = ?', [email]);
    return rows[0];
  },
  createUser: async (username, password, email, birthdate) => {
    const [result] = await db.query(
      'INSERT INTO users (username, password, email, birthdate) VALUES (?, ?, ?, ?)',
      [username, password, email, birthdate]
    );
    return result.insertId; // Retorna l'ID de l'usuari inserit
  },
  /**
   * Guarda un nou refresh token per a un usuari.
   * @param {number} userId - L'ID de l'usuari.
   * @param {string} token - El refresh token a guardar.
   * @param {number} expiresInDays - Dies des d'ara en què expirarà el token.
   */
  saveRefreshToken: async (userId, token, expiresInDays) => {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiresInDays);

    const [result] = await db.query(
      'INSERT INTO user_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
      [userId, token, expiresAt]
    );
    return result.insertId; // Retorna l'ID del token_id inserit
  },

  /**
   * Troba un refresh token vàlid per a un usuari.
   * @param {number} userId - L'ID de l'usuari.
   * @param {string} token - El refresh token a cercar.
   */
  findRefreshToken: async (userId, token) => {
    const [rows] = await db.query(
      'SELECT * FROM user_tokens WHERE user_id = ? AND token = ? AND expires_at > NOW()',
      [userId, token]
    );
    return rows[0]; // Retorna el token si el troba i no ha expirat
  },

  /**
   * Elimina un refresh token específic de la BD (per exemple, en un logout de dispositiu).
   * @param {string} token - El refresh token a eliminar.
   */
  deleteRefreshToken: async (token) => {
    await db.query('DELETE FROM user_tokens WHERE token = ?', [token]);
  },

  /**
   * Elimina tots els refresh tokens d'un usuari (per exemple, en canviar contrasenya o logout de tots els dispositius).
   * @param {number} userId - L'ID de l'usuari.
   */
  deleteAllRefreshTokensForUser: async (userId) => {
    await db.query('DELETE FROM user_tokens WHERE user_id = ?', [userId]);
  },

  /**
   * Neteja periòdica de tokens expirats de la BD.
   * Ideal per a ser cridada per un cron job o tasca programada.
   */
  cleanExpiredRefreshTokens: async () => {
    const [result] = await db.query('DELETE FROM user_tokens WHERE expires_at <= NOW()');
    console.log(`Netejats ${result.affectedRows} refresh tokens expirats de la BD.`);
    return result.affectedRows;
  },

  getStartDay: async (userId) => {
    const [rows] = await db.query(
      'SELECT DATE_FORMAT(startDay, "%Y-%m-%d") as startDay FROM users WHERE id = ?',
      [userId]
    );
    return rows[0] ? rows[0].startDay : null;
  },

  setStartDay: async (userId, startDay) => {
    await db.query('UPDATE users SET startDay = ? WHERE id = ?', [startDay, userId]);
    return startDay;
  },

  getUserData: async (id) => {
    const [rows] = await db.query(
      'SELECT id, username, email, DATE_FORMAT(startDay, "%Y-%m-%d") as startDay, profile_image FROM users WHERE id = ?',
      [id]
    );
    return rows[0] ?? null;
  },

  updateUsername: async (id, username) => {
    const [existing] = await db.query(
      'SELECT id FROM users WHERE username = ? AND id != ?',
      [username, id]
    );
    if (existing.length > 0) throw new Error('USERNAME_TAKEN');

    await db.query('UPDATE users SET username = ? WHERE id = ?', [username, id]);
  },

  updateEmail: async (id, email) => {
    const [existing] = await db.query(
      'SELECT id FROM users WHERE email = ? AND id != ?',
      [email, id]
    );
    if (existing.length > 0) throw new Error('EMAIL_TAKEN');

    await db.query('UPDATE users SET email = ? WHERE id = ?', [email, id]);
  },

  getUserPassword: async (id) => {
    const [rows] = await db.query(
      'SELECT password FROM users WHERE id = ?',
      [id]
    );
    return rows[0]?.password ?? null;
  },

  updatePassword: async (id, hashedPassword) => {
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, id]);
  },

  updateProfileImage: async (id, imagePath) => {
    await db.query('UPDATE users SET profile_image = ? WHERE id = ?', [imagePath, id]);
  },

  emailVerified: async (email) => {
    await db.query(
      'UPDATE users SET email_validated="YES" where email= ? ',
      [email]
    );
  },

  updatePasswordByEmail: async (email, hashedPassword) => {
    await db.query(
      'UPDATE users SET password = ? WHERE email = ?',
      [hashedPassword, email]
    );
  },
};

export default UserModel;