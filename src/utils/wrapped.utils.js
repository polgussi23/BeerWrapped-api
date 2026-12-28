// src/utils/wrapped.utils.js
// Lògica pura (sense BD): fàcil de provar i de reutilitzar.

/**
 * Ratxa màxima de dies consecutius a partir d'un array de dates 'YYYY-MM-DD' ordenades.
 */
export const calculateMaxStreak = (dates) => {
  if (dates.length === 0) return 0;

  let max = 1;
  let current = 1;
  for (let i = 1; i < dates.length; i++) {
    const diffDays = (new Date(dates[i]) - new Date(dates[i - 1])) / (1000 * 60 * 60 * 24);
    current = diffDays === 1 ? current + 1 : 1;
    max = Math.max(max, current);
  }
  return max;
};

/**
 * Data 6 mesos després de startDate, en format 'YYYY-MM-DD'.
 */
export const getMidDate = (startDate) => {
  const midDate = new Date(startDate);
  midDate.setMonth(midDate.getMonth() + 6);
  return midDate.toISOString().split('T')[0];
};

/**
 * Frases narratives del wrapped.
 */
export const buildHighlights = ({
  totals,
  favBeer,
  bestDayOfWeek,
  maxStreak,
  beersBySeason,
  firstHalf,
  secondHalf,
}) => {
  const highlights = [];

  if (favBeer) {
    const pct = parseFloat(((favBeer.count / totals.totalBeers) * 100).toFixed(0));
    if (pct >= 50) {
      highlights.push(`Clarament lleial: el ${pct}% de les teves birres han estat ${favBeer.name}.`);
    } else {
      highlights.push(`La teva birra de capçalera? ${favBeer.name}. ${favBeer.count} vegades no menteix.`);
    }
  }

  if (bestDayOfWeek) {
    const dayNames = {
      'Dilluns': 'dilluns', 'Dimarts': 'dimarts', 'Dimecres': 'dimecres',
      'Dijous': 'dijous', 'Divendres': 'divendres', 'Dissabte': 'dissabte', 'Diumenge': 'diumenge',
    };
    const dayCA = dayNames[bestDayOfWeek.day_of_week] ?? bestDayOfWeek.day_of_week;
    highlights.push(`Els teus ${dayCA}s han estat... productius. ${bestDayOfWeek.count} birres en un sol dia de la setmana.`);
  }

  if (maxStreak >= 3) {
    highlights.push(`Ratxa de ${maxStreak} dies consecutius. Respecte.`);
  } else if (maxStreak > 0) {
    highlights.push(`La teva millor ratxa: ${maxStreak} dia${maxStreak > 1 ? 's' : ''} seguits. Sempre es pot millorar.`);
  }

  if (beersBySeason.length > 0) {
    const topSeason = beersBySeason[0];
    highlights.push(`El teu millor estació? ${topSeason.season}, amb ${topSeason.count} birres. S'entén.`);
  }

  const trend = firstHalf > secondHalf ? 'baixant' : 'pujant';
  const diff = Math.abs(firstHalf - secondHalf);
  if (diff > 0) {
    highlights.push(`La teva tendència va ${trend}: ${diff} birre${diff > 1 ? 's' : ''} ${trend === 'pujant' ? 'més' : 'menys'} al segon semestre.`);
  }

  return highlights;
};

// ───────────────────────────── Wrapped mensual ─────────────────────────────

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Ordre fix per al gràfic. Han de coincidir amb els valors de users_beers.day_of_week
export const WEEK_DAYS = ['Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte', 'Diumenge'];

const MONTHS_CA = [
  'gener', 'febrer', 'març', 'abril', 'maig', 'juny',
  'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre',
];

/**
 * Nom del mes en català (month va d'1 a 12).
 */
export const getMonthNameCa = (month) => MONTHS_CA[month - 1];

/**
 * Mes anterior a `today` (el que es mostra els dies 1-3). month va d'1 a 12.
 */
export const getPreviousMonth = (today = new Date()) => {
  const d = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

/**
 * Rang d'un mes (month d'1 a 12). Normalitza month 0 o 13,
 * així getMonthRange(2026, 0) és el desembre de 2025.
 */
export const getMonthRange = (year, month) => {
  const first = new Date(year, month - 1, 1);
  const last = new Date(year, month, 0);
  return {
    year: first.getFullYear(),
    month: first.getMonth() + 1,
    start: fmt(first),
    end: fmt(last),
    daysInMonth: last.getDate(),
  };
};

/**
 * Tots els dies entre start i end (inclosos), en format 'YYYY-MM-DD'.
 */
export const listDates = (start, end) => {
  const [ys, ms, ds] = start.split('-').map(Number);
  const [ye, me, de] = end.split('-').map(Number);
  const cursor = new Date(ys, ms - 1, ds);
  const last = new Date(ye, me - 1, de);

  const dates = [];
  while (cursor <= last) {
    dates.push(fmt(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
};

/**
 * Omple amb 0 els dies sense birres: [{ date, count }] amb tots els dies del mes.
 */
export const fillDailySeries = (rows, dates) => {
  const byDate = new Map(rows.map((r) => [r.date, r.count]));
  return dates.map((date) => ({ date, count: byDate.get(date) ?? 0 }));
};

/**
 * Els 7 dies de la setmana, en ordre, amb 0 si no n'hi ha cap.
 */
export const fillDayOfWeek = (rows) => {
  const byDay = new Map(rows.map((r) => [r.day_of_week, r.count]));
  return WEEK_DAYS.map((day) => ({ day, count: byDay.get(day) ?? 0 }));
};

/**
 * Les 24 hores del dia, amb 0 si no n'hi ha cap.
 */
export const fillHours = (rows) => {
  const byHour = new Map(rows.map((r) => [r.hour, r.count]));
  return Array.from({ length: 24 }, (_, hour) => ({ hour, count: byHour.get(hour) ?? 0 }));
};

/**
 * Evolució dels tipus més consumits, en format fàcil per a un gràfic de línies:
 * labels (un per dia) + una sèrie per tipus, amb valors diaris i acumulats.
 */
export const buildTypeEvolution = (topTypes, rows, dates) => {
  const byKey = new Map(rows.map((r) => [`${r.beer_id}|${r.date}`, r.count]));

  const series = topTypes.map((type) => {
    const data = dates.map((date) => byKey.get(`${type.id}|${date}`) ?? 0);
    let running = 0;
    const cumulative = data.map((n) => (running += n));
    return { id: type.id, name: type.name, total: type.count, data, cumulative };
  });

  return { labels: dates, series };
};

const toLiters = (ml) => Number((ml / 1000).toFixed(1));

const compare = (current, previous) => ({
  current,
  previous,
  diff: Number((current - previous).toFixed(1)),
  // null si el mes anterior és 0 (no es pot calcular un percentatge)
  percentage: previous > 0
    ? Number((((current - previous) / previous) * 100).toFixed(1))
    : null,
});

/**
 * Comparació entre dos mesos. Cada paràmetre: { beers, ml, activeDays }.
 */
export const buildComparison = (current, previous) => ({
  beers: compare(current.beers, previous.beers),
  liters: compare(toLiters(current.ml), toLiters(previous.ml)),
  activeDays: compare(current.activeDays, previous.activeDays),
});