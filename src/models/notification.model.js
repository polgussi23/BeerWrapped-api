// src/models/beers.model.js
import db from '../config/db.config.js';

const NotificactionModel = {
    addUserDeviceToken: async(userId, token, platform) => {
        await db.query(
            'INSERT INTO device_tokens (user_id, fcm_token, platform) '+
            'VALUES (?, ?, ?) ' + 
            'ON DUPLICATE KEY UPDATE user_id = ?, created_at = NOW() ',
            [userId, token, platform, userId]
        );
    },

    deleteUserDeviceToken: async(userId, token) => {
        const [result] = await db.query(
            'DELETE FROM device_tokens '+
            'WHERE user_id=? AND fcm_token=? ',
            [userId, token]
        );
        if(result.affectedRows === 0){
            throw new Error('User Device Token not found');
        }
    },

    deleteTokenByValue: async (token) => {
        await db.query('DELETE FROM device_tokens WHERE fcm_token = ?', [token]);
    },


    getGroupMemberTokens: async (groupId, excludeUserId) => {
        const [rows] = await db.query(
            `SELECT dt.fcm_token
            FROM device_tokens dt
            JOIN group_members gm ON gm.user_id = dt.user_id
            WHERE gm.group_id = ? AND dt.user_id != ?`,
            [groupId, excludeUserId]
        );
        return rows.map(r => r.fcm_token);
    },

    // Dispositius dels usuaris que van registrar alguna birra entre start i end
    // i que encara no han rebut l'avís d'aquest període ('YYYY-MM')
    getMonthlyWrappedRecipients: async (start, end, period) => {
        const [rows] = await db.query(
            `SELECT dt.user_id, dt.fcm_token AS token
            FROM device_tokens dt
            WHERE EXISTS (
                SELECT 1 FROM users_beers ub
                WHERE ub.user_id = dt.user_id AND ub.date BETWEEN ? AND ?
            )
            AND NOT EXISTS (
                SELECT 1 FROM monthly_wrapped_notifications n
                WHERE n.user_id = dt.user_id AND n.period = ?
            )`,
            [start, end, period]
        );
        return rows;
    },

    // Marca els usuaris com a avisats. Si algun ja ho estava, no passa res.
    markMonthlyNotified: async (userIds, period) => {
        if (userIds.length === 0) return;
        await db.query(
            'INSERT IGNORE INTO monthly_wrapped_notifications (user_id, period) VALUES ?',
            [userIds.map((userId) => [userId, period])]
        );
    },
};

export default NotificactionModel;
