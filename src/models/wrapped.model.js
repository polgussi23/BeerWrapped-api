// src/models/wrapped.model.js
// Només SQL: una consulta per funció, totes parametritzades per usuari + rang de dates.
import db from '../config/db.config.js';

const WrappedModel = {
  // ───────────────────────── Estat del banner/popup ─────────────────────────
  getStatus: async (userId) => {
    const [rows] = await db.query(
      `SELECT DATE_FORMAT(startDay, "%Y-%m-%d") as startDay,
              wrapped_seen_at,
              DATE_FORMAT(wrapped_season_start, "%Y-%m-%d") as wrapped_season_start,
              wrapped_status
       FROM users WHERE id = ?`,
      [userId]
    );
    return rows[0] ?? null;
  },

  setStatus: async (userId, status) => {
    await db.query('UPDATE users SET wrapped_status = ? WHERE id = ?', [status, userId]);
  },

  // Marca el wrapped com a vist: passa a 'banner' i guarda la data
  setSeenAt: async (userId) => {
    await db.query(
      'UPDATE users SET wrapped_seen_at = NOW(), wrapped_status = ? WHERE id = ?',
      ['banner', userId]
    );
  },

  // Comença la temporada del wrapped: passa a 'popup'
  setSeasonStart: async (userId, seasonStart) => {
    await db.query(
      'UPDATE users SET wrapped_season_start = ?, wrapped_status = ? WHERE id = ?',
      [seasonStart, 'popup', userId]
    );
  },

  // ───────────────────────────── Dades del wrapped ──────────────────────────
  // 1. Total birres i litres
  getTotals: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT
        COUNT(*) as totalBeers,
        COALESCE(SUM(b.ml), 0) as totalMl
      FROM users_beers ub
      JOIN beers b ON ub.beer_id = b.id
      WHERE ub.user_id = ? AND ub.date BETWEEN ? AND ?
    `, [userId, start, end]);
    return row;
  },

  // 2. Birra favorita
  getFavBeer: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT b.name, COUNT(*) as count
      FROM users_beers ub
      JOIN beers b ON ub.beer_id = b.id
      WHERE ub.user_id = ? AND ub.date BETWEEN ? AND ?
      GROUP BY b.id
      ORDER BY count DESC
      LIMIT 1
    `, [userId, start, end]);
    return row ?? null;
  },

  // 3. Mes més actiu
  getBestMonth: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT
        MONTH(date) as month,
        YEAR(date) as year,
        COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY YEAR(date), MONTH(date)
      ORDER BY count DESC
      LIMIT 1
    `, [userId, start, end]);
    return row ?? null;
  },

  // 4. Dia de la setmana més actiu
  getBestDayOfWeek: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT day_of_week, COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY day_of_week
      ORDER BY count DESC
      LIMIT 1
    `, [userId, start, end]);
    return row ?? null;
  },

  // 5. Hora mitjana
  getAvgTime: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT TIME_FORMAT(SEC_TO_TIME(AVG(TIME_TO_SEC(time))), '%H:%i') as avgTime
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
    `, [userId, start, end]);
    return row?.avgTime ?? null;
  },

  // 6. Dates distintes (per calcular la ratxa al servei)
  getDistinctDates: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT DISTINCT DATE_FORMAT(date, '%Y-%m-%d') as date
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      ORDER BY date ASC
    `, [userId, start, end]);
    return rows.map((r) => r.date);
  },

  // 7. Birres per mes (gràfic)
  getBeersByMonth: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT
        MONTH(date) as month,
        YEAR(date) as year,
        COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY YEAR(date), MONTH(date)
      ORDER BY year ASC, month ASC
    `, [userId, start, end]);
    return rows;
  },

  // 8. Birres per tipus (gràfic de pastís)
  getBeersByType: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT b.name, COUNT(*) as count
      FROM users_beers ub
      JOIN beers b ON ub.beer_id = b.id
      WHERE ub.user_id = ? AND ub.date BETWEEN ? AND ?
      GROUP BY b.id
      ORDER BY count DESC
    `, [userId, start, end]);
    return rows;
  },

  // 9. Birres per moment del dia
  getBeersByMoment: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT
        CASE
          WHEN TIME(time) >= '07:00:00' AND TIME(time) < '12:00:00' THEN 'Matí'
          WHEN TIME(time) >= '12:00:00' AND TIME(time) < '15:00:00' THEN 'Migdia'
          WHEN TIME(time) >= '15:00:00' AND TIME(time) < '20:00:00' THEN 'Tarda'
          WHEN TIME(time) >= '20:00:00' AND TIME(time) < '22:00:00' THEN 'Vespre'
          WHEN TIME(time) >= '22:00:00' OR TIME(time) < '01:00:00' THEN 'Nit'
          ELSE 'Matinada'
        END as moment,
        COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY moment
      ORDER BY count DESC
    `, [userId, start, end]);
    return rows;
  },

  // 10. Grup més actiu
  getBestGroup: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT g.name, COUNT(*) as count
      FROM users_beers ub
      JOIN group_members gm ON ub.user_id = gm.user_id
      JOIN groups g ON gm.group_id = g.id
      WHERE ub.user_id = ? AND ub.date BETWEEN ? AND ?
      GROUP BY g.id
      ORDER BY count DESC
      LIMIT 1
    `, [userId, start, end]);
    return row ?? null;
  },

  // 11. Recompte de birres en un rang (per a l'evolució semestral)
  countBetween: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
    `, [userId, start, end]);
    return row.count;
  },

  // 12. Birres per estació
  getBeersBySeason: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT
        CASE
          WHEN MONTH(date) IN (3,4,5)   THEN 'Primavera'
          WHEN MONTH(date) IN (6,7,8)   THEN 'Estiu'
          WHEN MONTH(date) IN (9,10,11) THEN 'Tardor'
          ELSE 'Hivern'
        END as season,
        COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY season
      ORDER BY count DESC
    `, [userId, start, end]);
    return rows;
  },

  // 13. Dia amb més birres
  getPeakDay: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT DATE_FORMAT(date, '%Y-%m-%d') as date, COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY date
      ORDER BY count DESC
      LIMIT 1
    `, [userId, start, end]);
    return row ?? null;
  },

  // 14. Birra més matinera
  getEarliestTime: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT TIME_FORMAT(MIN(time), '%H:%i') as time
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
    `, [userId, start, end]);
    return row?.time ?? null;
  },

  // 14. Birra més tardana
  getLatestTime: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT TIME_FORMAT(MAX(time), '%H:%i') as time
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
    `, [userId, start, end]);
    return row?.time ?? null;
  },

  // 15. Setmana més intensa
  getBestWeek: async (userId, start, end) => {
    const [[row]] = await db.query(`
      SELECT
        YEARWEEK(date, 1) as week,
        COUNT(*) as count,
        DATE_FORMAT(MIN(date), '%Y-%m-%d') as weekStart
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY YEARWEEK(date, 1)
      ORDER BY count DESC
      LIMIT 1
    `, [userId, start, end]);
    return row ?? null;
  },

  // ───────────────────────── Dades del wrapped mensual ─────────────────────────
  // Birres per dia (només els dies que tenen birres; el servei omple els buits amb 0)
  getBeersByDay: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT DATE_FORMAT(date, '%Y-%m-%d') as date, COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY date
      ORDER BY date ASC
    `, [userId, start, end]);
    return rows;
  },

  // Birres per dia de la setmana
  getBeersByDayOfWeek: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT day_of_week, COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY day_of_week
    `, [userId, start, end]);
    return rows;
  },

  // Birres per hora del dia (0-23)
  getBeersByHour: async (userId, start, end) => {
    const [rows] = await db.query(`
      SELECT HOUR(time) as hour, COUNT(*) as count
      FROM users_beers
      WHERE user_id = ? AND date BETWEEN ? AND ?
      GROUP BY HOUR(time)
      ORDER BY hour ASC
    `, [userId, start, end]);
    return rows;
  },

  // Els N tipus de birra més consumits (amb id, per poder-ne demanar l'evolució)
  getTopBeerTypes: async (userId, start, end, limit = 3) => {
    const [rows] = await db.query(`
      SELECT b.id, b.name, COUNT(*) as count
      FROM users_beers ub
      JOIN beers b ON ub.beer_id = b.id
      WHERE ub.user_id = ? AND ub.date BETWEEN ? AND ?
      GROUP BY b.id
      ORDER BY count DESC
      LIMIT ?
    `, [userId, start, end, Number(limit)]);
    return rows;
  },

  // Birres per dia i per tipus, només dels tipus indicats
  getBeerTypeEvolution: async (userId, start, end, beerIds) => {
    if (!beerIds || beerIds.length === 0) return [];
    const [rows] = await db.query(`
      SELECT ub.beer_id, DATE_FORMAT(ub.date, '%Y-%m-%d') as date, COUNT(*) as count
      FROM users_beers ub
      WHERE ub.user_id = ? AND ub.date BETWEEN ? AND ?
        AND ub.beer_id IN (?)
      GROUP BY ub.beer_id, ub.date
      ORDER BY ub.date ASC
    `, [userId, start, end, beerIds]);
    return rows;
  },
};

export default WrappedModel;