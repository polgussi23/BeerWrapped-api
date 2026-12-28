import cron from 'node-cron';
import NotificationService from '../services/notification.service.js';

// Dies 1, 2 i 3 de cada mes a les 11:00: els mateixos dies que l'app mostra el
// banner. Els dies 2 i 3 només s'avisa qui encara no ho ha rebut.
const SCHEDULE = '0 11 1-3 * *';
const TIMEZONE = 'Europe/Madrid';

const runMonthlyWrappedJob = async () => {
  try {
    const result = await NotificationService.notifyMonthlyWrapped();
    console.log('Avís del wrapped mensual enviat:', result);
  } catch (error) {
    console.error('Error enviant l\'avís del wrapped mensual:', error);
  }
};

export const startMonthlyWrappedJob = () =>
  cron.schedule(SCHEDULE, runMonthlyWrappedJob, {
    name: 'monthly-wrapped',
    timezone: TIMEZONE,
    noOverlap: true,
  });
