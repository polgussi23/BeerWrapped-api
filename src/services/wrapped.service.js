// src/services/wrapped.service.js
// Combina les consultes del model i la lògica de utils per muntar la resposta.
import WrappedModel from '../models/wrapped.model.js';
import {
  calculateMaxStreak,
  getMidDate,
  buildHighlights,
  getMonthRange,
  listDates,
  fillDailySeries,
  fillDayOfWeek,
  fillHours,
  buildTypeEvolution,
  buildComparison,
} from '../utils/wrapped.utils.js';

export const getYearlyWrapped = async (userId, startDate, endDate) => {
  const midDate = getMidDate(startDate);

  // Totes les consultes en paral·lel
  const [
    totals,
    favBeer,
    bestMonth,
    bestDayOfWeek,
    avgTime,
    dates,
    beersByMonth,
    beersByType,
    beersByMoment,
    bestGroup,
    firstHalf,
    secondHalf,
    beersBySeason,
    peakDay,
    earliestBeer,
    latestBeer,
    bestWeek,
  ] = await Promise.all([
    WrappedModel.getTotals(userId, startDate, endDate),
    WrappedModel.getFavBeer(userId, startDate, endDate),
    WrappedModel.getBestMonth(userId, startDate, endDate),
    WrappedModel.getBestDayOfWeek(userId, startDate, endDate),
    WrappedModel.getAvgTime(userId, startDate, endDate),
    WrappedModel.getDistinctDates(userId, startDate, endDate),
    WrappedModel.getBeersByMonth(userId, startDate, endDate),
    WrappedModel.getBeersByType(userId, startDate, endDate),
    WrappedModel.getBeersByMoment(userId, startDate, endDate),
    WrappedModel.getBestGroup(userId, startDate, endDate),
    WrappedModel.countBetween(userId, startDate, midDate),
    WrappedModel.countBetween(userId, midDate, endDate),
    WrappedModel.getBeersBySeason(userId, startDate, endDate),
    WrappedModel.getPeakDay(userId, startDate, endDate),
    WrappedModel.getEarliestTime(userId, startDate, endDate),
    WrappedModel.getLatestTime(userId, startDate, endDate),
    WrappedModel.getBestWeek(userId, startDate, endDate),
  ]);

  const maxStreak = calculateMaxStreak(dates);

  const highlights = buildHighlights({
    totals,
    favBeer,
    bestDayOfWeek,
    maxStreak,
    beersBySeason,
    firstHalf,
    secondHalf,
  });

  return {
    totals: {
      totalBeers: totals.totalBeers,
      totalMl: totals.totalMl,
      totalLiters: (totals.totalMl / 1000).toFixed(1),
    },
    favBeer: favBeer
      ? {
          name: favBeer.name,
          count: favBeer.count,
          percentage: totals.totalBeers > 0
            ? ((favBeer.count / totals.totalBeers) * 100).toFixed(1)
            : 0,
        }
      : null,
    bestMonth: bestMonth
      ? { month: bestMonth.month, year: bestMonth.year, count: bestMonth.count }
      : null,
    bestDayOfWeek: bestDayOfWeek
      ? { day: bestDayOfWeek.day_of_week, count: bestDayOfWeek.count }
      : null,
    avgTime,
    maxStreak,
    charts: {
      beersByMonth,
      beersByType,
      beersByMoment,
    },
    bestGroup: bestGroup
      ? { name: bestGroup.name, count: bestGroup.count }
      : null,
    records: {
      earliestBeer,
      latestBeer,
      peakDay: peakDay ? { date: peakDay.date, count: peakDay.count } : null,
      bestWeek: bestWeek ? { weekStart: bestWeek.weekStart, count: bestWeek.count } : null,
    },
    evolution: {
      firstHalf,
      secondHalf,
      trend: firstHalf > secondHalf ? 'down' : 'up',
      beersBySeason,
      bestSeason: beersBySeason.length > 0 ? beersBySeason[0] : null,
    },
    highlights,
  };
};

/**
 * Wrapped mensual. `month` va d'1 a 12.
 */
export const getMonthlyWrapped = async (userId, year, month) => {
  const current = getMonthRange(year, month);
  const previous = getMonthRange(year, month - 1);
  const dates = listDates(current.start, current.end);

  const [
    totals,
    prevTotals,
    beersByDayRows,
    prevBeersByDayRows,
    dayOfWeekRows,
    hourRows,
    beersByType,
    topTypes,
  ] = await Promise.all([
    WrappedModel.getTotals(userId, current.start, current.end),
    WrappedModel.getTotals(userId, previous.start, previous.end),
    WrappedModel.getBeersByDay(userId, current.start, current.end),
    WrappedModel.getBeersByDay(userId, previous.start, previous.end),
    WrappedModel.getBeersByDayOfWeek(userId, current.start, current.end),
    WrappedModel.getBeersByHour(userId, current.start, current.end),
    WrappedModel.getBeersByType(userId, current.start, current.end),
    WrappedModel.getTopBeerTypes(userId, current.start, current.end, 3),
  ]);

  // Necessita els ids dels tipus més consumits, per això va en un segon pas
  const evolutionRows = await WrappedModel.getBeerTypeEvolution(
    userId,
    current.start,
    current.end,
    topTypes.map((t) => t.id)
  );

  return {
    period: {
      year: current.year,
      month: current.month,
      start: current.start,
      end: current.end,
      daysInMonth: current.daysInMonth,
    },
    hasData: totals.totalBeers > 0,
    totals: {
      totalBeers: totals.totalBeers,
      totalMl: totals.totalMl,
      totalLiters: (totals.totalMl / 1000).toFixed(1),
    },
    charts: {
      beersByDay: fillDailySeries(beersByDayRows, dates),
      beersByDayOfWeek: fillDayOfWeek(dayOfWeekRows),
      beersByHour: fillHours(hourRows),
      beersByType,
      typeEvolution: buildTypeEvolution(topTypes, evolutionRows, dates),
    },
    comparison: {
      previousPeriod: { year: previous.year, month: previous.month },
      ...buildComparison(
        { beers: totals.totalBeers, ml: Number(totals.totalMl), activeDays: beersByDayRows.length },
        { beers: prevTotals.totalBeers, ml: Number(prevTotals.totalMl), activeDays: prevBeersByDayRows.length }
      ),
    },
  };
};