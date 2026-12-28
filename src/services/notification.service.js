import { messaging } from '../config/firebase.js';
import NotificationsModel from '../models/notification.model.js';
import { getPreviousMonth, getMonthRange, getMonthNameCa } from '../utils/wrapped.utils.js';

const BATCH_SIZE = 500; // màxim de tokens per crida multicast de FCM

const DEAD_TOKEN_ERRORS = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

const chunk = (arr, size) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

const notifyGroupMembers = async (groupId, excludeUserId, title, body, type) => {
  const tokens = await NotificationsModel.getGroupMemberTokens(groupId, excludeUserId);

  if (tokens.length === 0) return;

  const response = await messaging.sendEachForMulticast({
    tokens,
    notification: { title, body },
    data: {
        type: type,
        groupId: String(groupId),
    },
  });

  // Neteja tokens invàlids (usuari ha desinstal·lat l'app, etc.)
  response.responses.forEach((res, idx) => {
    if (!res.success && res.error?.code === 'messaging/registration-token-not-registered') {
      NotificationsModel.deleteTokenByValue(tokens[idx]).catch(() => {});
    }
  });
};

/**
 * Avisa els usuaris que ja tenen disponible el resum del mes anterior.
 * Només avisa els que van registrar alguna birra aquell mes, i és idempotent:
 * els que ja l'han rebut es salten, així que es pot executar diverses vegades.
 */
const notifyMonthlyWrapped = async (today = new Date()) => {
  const { year, month } = getPreviousMonth(today);
  const { start, end } = getMonthRange(year, month);
  const period = `${year}-${String(month).padStart(2, '0')}`;

  // [{ user_id, token }, ...] — un usuari pot tenir diversos dispositius
  const recipients = await NotificationsModel.getMonthlyWrappedRecipients(start, end, period);
  if (recipients.length === 0) {
    return { period, recipients: 0, delivered: 0, failed: 0, removedTokens: 0 };
  }

  const userByToken = new Map(recipients.map((r) => [r.token, r.user_id]));
  const tokens = [...userByToken.keys()];
  const monthName = getMonthNameCa(month);

  const deliveredUsers = new Set();
  let failed = 0;
  let removedTokens = 0;

  for (const batch of chunk(tokens, BATCH_SIZE)) {
    const response = await messaging.sendEachForMulticast({
      tokens: batch,
      notification: {
        title: 'El teu resum mensual ja és aquí 🍺',
        body: `Descobreix com ha anat ${monthName}.`,
      },
      data: {
        type: 'monthly_wrapped',
        period,
      },
    });

    response.responses.forEach((res, idx) => {
      const token = batch[idx];
      if (res.success) {
        deliveredUsers.add(userByToken.get(token));
        return;
      }
      failed++;
      if (DEAD_TOKEN_ERRORS.has(res.error?.code)) {
        removedTokens++;
        NotificationsModel.deleteTokenByValue(token).catch(() => {});
      }
    });
  }

  // Només marquem els que s'han entregat: si algú ha fallat per un error
  // temporal, es tornarà a intentar el dia següent (dies 2 i 3).
  await NotificationsModel.markMonthlyNotified([...deliveredUsers], period);

  return {
    period,
    recipients: new Set(userByToken.values()).size,
    delivered: deliveredUsers.size,
    failed,
    removedTokens,
  };
};

export default { notifyGroupMembers, notifyMonthlyWrapped };