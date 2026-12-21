import { getPeruHolidayName, isPeruHoliday } from './peruHolidays.js';
import {
  addDays,
  adjustToPreviousBusinessDay,
  formatDateKey,
  formatWeekdayShort,
  getDayOfWeek,
  getDaysInMonth,
  getMonthKey,
  getPayrollDatesForMonth,
  getWeekRangeMondayToSunday,
  parseDateKey
} from './timePeru.js';

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function getDefaultStatusForDate(dateKey, settings) {
  if (isPeruHoliday(dateKey)) return 'holiday';
  const dow = getDayOfWeek(dateKey);
  return settings.workDays.includes(dow) ? 'workday' : 'weekend';
}

export function getExpectedDailyMin(settings) {
  return Math.max(60, settings.dailyPresenceMin);
}

export function evaluateDay(dateKey, entry, settings, nowLima) {
  const activeEntry = entry && !entry.deleted ? entry : undefined;
  const holidayName = getPeruHolidayName(dateKey);
  const status = activeEntry?.status ?? getDefaultStatusForDate(dateKey, settings);
  const expectedStandard = getExpectedDailyMin(settings);

  const isWorkday = status === 'workday';
  const expectedMin = isWorkday || status === 'compensated' ? expectedStandard : 0;

  if (!activeEntry) {
    return {
      date: dateKey,
      status,
      holidayName,
      hasEntry: false,
      isComplete: false,
      isActiveShift: false,
      checkInMin: null,
      checkOutMin: null,
      workedMin: 0,
      expectedMin: isWorkday ? expectedStandard : 0,
      deltaMin: 0,
      targetExitMin: null,
      activeProgressPct: 0
    };
  }

  if (activeEntry.checkInMin === null || activeEntry.checkOutMin === null) {
    const isActiveShift = activeEntry.checkInMin !== null && activeEntry.checkOutMin === null;

    if (isActiveShift && activeEntry.checkInMin !== null) {
      const checkIn = activeEntry.checkInMin;
      const isToday = dateKey === nowLima.dateKey;
      const currentMin = isToday ? Math.max(checkIn, nowLima.minutes) : checkIn;
      const workedNowMin = Math.max(0, currentMin - checkIn);
      const targetExitMin = checkIn + expectedStandard;
      const activeProgressPct =
        expectedStandard > 0 ? Math.round((workedNowMin / expectedStandard) * 1000) / 10 : 0;

      return {
        date: dateKey,
        status,
        holidayName,
        hasEntry: true,
        isComplete: false,
        isActiveShift: true,
        checkInMin: checkIn,
        checkOutMin: null,
        workedMin: workedNowMin,
        expectedMin,
        deltaMin: 0,
        targetExitMin,
        activeProgressPct
      };
    }

    const deltaMin = status === 'compensated' ? -expectedStandard : 0;

    return {
      date: dateKey,
      status,
      holidayName,
      hasEntry: true,
      isComplete: true,
      isActiveShift: false,
      checkInMin: null,
      checkOutMin: null,
      workedMin: 0,
      expectedMin,
      deltaMin,
      targetExitMin: null,
      activeProgressPct: 0
    };
  }

  const rawOut =
    activeEntry.checkOutMin < activeEntry.checkInMin
      ? activeEntry.checkOutMin + 1440
      : activeEntry.checkOutMin;
  const workedMin = Math.max(0, rawOut - activeEntry.checkInMin);

  let deltaMin = 0;
  if (status === 'workday' || status === 'compensated') {
    deltaMin = workedMin - expectedStandard;
  } else if (status === 'holiday' || status === 'weekend') {
    deltaMin = workedMin;
  } else {
    deltaMin = 0;
  }

  const targetExitMin = activeEntry.checkInMin + expectedStandard;

  return {
    date: dateKey,
    status,
    holidayName,
    hasEntry: true,
    isComplete: true,
    isActiveShift: false,
    checkInMin: activeEntry.checkInMin,
    checkOutMin: rawOut,
    workedMin,
    expectedMin,
    deltaMin,
    targetExitMin,
    activeProgressPct:
      expectedStandard > 0 ? Math.round((workedMin / expectedStandard) * 1000) / 10 : 0
  };
}

export function evaluatePeriod(label, startDate, endDate, entries, settings, nowLima) {
  let workedDaysCount = 0;
  let workedMin = 0;
  let expectedMin = 0;
  let deltaMin = 0;

  let cursor = startDate;
  while (cursor <= endDate) {
    const ev = evaluateDay(cursor, entries[cursor], settings, nowLima);
    if (ev.hasEntry && ev.isComplete) {
      if (ev.workedMin > 0) workedDaysCount += 1;
      workedMin += ev.workedMin;
      expectedMin += ev.expectedMin;
      deltaMin += ev.deltaMin;
    }
    cursor = addDays(cursor, 1);
  }

  return {
    label,
    startDate,
    endDate,
    workedDaysCount,
    workedMin,
    expectedMin,
    deltaMin
  };
}

export function evaluateWeek(anchorDate, entries, settings, nowLima) {
  const { start, end } = getWeekRangeMondayToSunday(anchorDate);
  return evaluatePeriod('Semana actual', start, end, entries, settings, nowLima);
}

export function getMonthChartAnchor(monthKey, nowLima) {
  const currentMonthKey = getMonthKey(nowLima.dateKey);
  if (monthKey === currentMonthKey) return nowLima.dateKey;
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  return formatDateKey(year, month, getDaysInMonth(year, month));
}

export function evaluateMonthPayroll(monthKey, entries, settings, nowLima) {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const totalCalendarDays = getDaysInMonth(year, month);
  const monthStart = formatDateKey(year, month, 1);
  const monthEnd = formatDateKey(year, month, totalCalendarDays);
  const q1End = formatDateKey(year, month, 15);
  const q2Start = formatDateKey(year, month, 16);

  let firstLoggedDateInMonth = null;
  for (let d = 1; d <= totalCalendarDays; d++) {
    const dk = formatDateKey(year, month, d);
    const e = entries[dk];
    if (e && !e.deleted) {
      firstLoggedDateInMonth = dk;
      break;
    }
  }

  let totalMonthWorkdays = 0;
  let loggedWorkdays = 0;
  let vacationDays = 0;
  let medicalLeaveDays = 0;
  let compensatedDays = 0;
  let holidayDays = 0;
  let workedMin = 0;
  let monthBalanceMin = 0;
  let remainingWorkdays = 0;
  const unloggedPastWorkdays = [];

  for (let d = 1; d <= totalCalendarDays; d++) {
    const dateKey = formatDateKey(year, month, d);
    const defaultStatus = getDefaultStatusForDate(dateKey, settings);
    if (defaultStatus === 'workday') totalMonthWorkdays += 1;

    const entry = entries[dateKey];
    const activeEntry = entry && !entry.deleted ? entry : undefined;
    const ev = evaluateDay(dateKey, activeEntry, settings, nowLima);

    if (ev.status === 'vacation') vacationDays += 1;
    else if (ev.status === 'medical_leave') medicalLeaveDays += 1;
    else if (ev.status === 'compensated') compensatedDays += 1;
    else if (ev.status === 'holiday') holidayDays += 1;

    if (activeEntry) {
      if (ev.isComplete) {
        if (ev.workedMin > 0) loggedWorkdays += 1;
        workedMin += ev.workedMin;
        monthBalanceMin += ev.deltaMin;
      } else if (ev.isActiveShift && dateKey >= nowLima.dateKey && ev.status === 'workday') {
        remainingWorkdays += 1;
      }
    } else if (defaultStatus === 'workday') {
      if (
        firstLoggedDateInMonth !== null &&
        dateKey > firstLoggedDateInMonth &&
        dateKey < nowLima.dateKey
      ) {
        unloggedPastWorkdays.push(dateKey);
      } else if (dateKey >= nowLima.dateKey) {
        remainingWorkdays += 1;
      }
    }
  }

  const useContinuousBank = settings.payrollMode === 'bank' || !settings.monthlyReset;
  if (useContinuousBank) {
    for (const [key, entry] of Object.entries(entries)) {
      if (!entry || entry.deleted) continue;
      if (getMonthKey(key) < monthKey) {
        const ev = evaluateDay(key, entry, settings, nowLima);
        if (ev.isComplete) monthBalanceMin += ev.deltaMin;
      }
    }
  }

  const leaveDays = Math.min(30, vacationDays + medicalLeaveDays);
  const maxOrdinaryHours = round2((30 - leaveDays) * 8);

  let ordinaryHoursDecimal = maxOrdinaryHours;
  let workedDaysDecimal = round2(30 - leaveDays);

  if (monthBalanceMin < 0) {
    const deficitHours = Math.abs(monthBalanceMin) / 60;
    ordinaryHoursDecimal = Math.max(0, round2(maxOrdinaryHours - deficitHours));
    workedDaysDecimal = round2(ordinaryHoursDecimal / 8);
  }

  const recoveryPerDayMin =
    monthBalanceMin < 0
      ? Math.ceil(Math.abs(monthBalanceMin) / Math.max(1, remainingWorkdays))
      : 0;

  const q1 = evaluatePeriod('1ª Quincena', monthStart, q1End, entries, settings, nowLima);
  const q2 = evaluatePeriod('2ª Quincena', q2Start, monthEnd, entries, settings, nowLima);
  const { q1PayDate, q2PayDate } = getPayrollDatesForMonth(monthKey, isPeruHoliday);
  const monthEndPayDate = adjustToPreviousBusinessDay(monthEnd, isPeruHoliday);

  return {
    monthKey,
    totalCalendarDays,
    totalMonthWorkdays,
    loggedWorkdays,
    unloggedPastWorkdays,
    workedDaysDecimal,
    ordinaryHoursDecimal,
    maxOrdinaryHours,
    vacationDays,
    medicalLeaveDays,
    compensatedDays,
    holidayDays,
    workedMin,
    monthBalanceMin,
    remainingWorkdays,
    recoveryPerDayMin,
    q1,
    q2,
    q1PayDate,
    q2PayDate,
    monthEndPayDate
  };
}

export function buildPulse14Days(endDateKey, entries, settings, nowLima) {
  const points = [];
  for (let i = 13; i >= 0; i--) {
    const date = addDays(endDateKey, -i);
    const ev = evaluateDay(date, entries[date], settings, nowLima);
    const { day } = parseDateKey(date);
    points.push({
      date,
      shortLabel: `${formatWeekdayShort(date).slice(0, 1)}${day}`,
      deltaMin: ev.isComplete ? ev.deltaMin : 0,
      workedMin: ev.workedMin,
      hasEntry: ev.hasEntry && ev.isComplete,
      status: ev.status
    });
  }
  return points;
}

export function buildHeatmap28Days(endDateKey, entries, settings, nowLima) {
  const cells = [];
  for (let i = 27; i >= 0; i--) {
    const date = addDays(endDateKey, -i);
    const ev = evaluateDay(date, entries[date], settings, nowLima);
    const { day } = parseDateKey(date);

    let intensity = 0;
    if (ev.hasEntry && ev.isComplete) {
      if (ev.deltaMin >= 60) intensity = 3;
      else if (ev.deltaMin >= 15) intensity = 2;
      else if (ev.deltaMin >= 0 && ev.workedMin > 0) intensity = 1;
      else if (ev.deltaMin <= -60) intensity = -2;
      else if (ev.deltaMin < 0) intensity = -1;
    }

    cells.push({
      date,
      dayNumber: day,
      deltaMin: ev.isComplete ? ev.deltaMin : 0,
      workedMin: ev.workedMin,
      hasEntry: ev.hasEntry && ev.isComplete,
      status: ev.status,
      intensity
    });
  }
  return cells;
}
