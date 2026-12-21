export const PERU_TIMEZONE = 'America/Lima';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: PERU_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: PERU_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
];

const SHORT_WEEKDAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function getLimaNow(now = new Date()) {
  const dateKey = dateFormatter.format(now);
  const parts = timeFormatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const second = Number(parts.find((p) => p.type === 'second')?.value ?? '0');
  const minutes = hour * 60 + minute;
  return {
    dateKey,
    minutes,
    seconds: second,
    totalSeconds: minutes * 60 + second,
    epochMs: now.getTime()
  };
}

export function parseDateKey(dateKey) {
  const [yStr, mStr, dStr] = dateKey.split('-');
  return {
    year: Number(yStr),
    month: Number(mStr),
    day: Number(dStr)
  };
}

export function formatDateKey(year, month, day) {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(dateKey, deltaDays) {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function getDayOfWeek(dateKey) {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getMonthKey(dateKey) {
  return dateKey.slice(0, 7);
}

export function shiftMonthKey(monthKey, deltaMonths) {
  const [yStr, mStr] = monthKey.split('-');
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey) {
  const [yStr, mStr] = monthKey.split('-');
  const idx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_NAMES_ES[idx]} ${yStr}`;
}

export function formatShortDateEs(dateKey) {
  const { month, day } = parseDateKey(dateKey);
  const dow = SHORT_WEEKDAYS_ES[getDayOfWeek(dateKey)] ?? '';
  const mShort = (MONTH_NAMES_ES[month - 1] ?? '').slice(0, 3);
  return `${dow} ${day} ${mShort}`;
}

export function formatWeekdayShort(dateKey) {
  return SHORT_WEEKDAYS_ES[getDayOfWeek(dateKey)] ?? '';
}

export function getWeekRangeMondayToSunday(dateKey) {
  const dow = getDayOfWeek(dateKey);
  const offsetFromMonday = dow === 0 ? -6 : 1 - dow;
  const start = addDays(dateKey, offsetFromMonday);
  const end = addDays(start, 6);
  return { start, end };
}

export function formatMinToHHMM(totalMinutes, signed = false) {
  const rounded = Math.round(totalMinutes);
  const sign = signed ? (rounded > 0 ? '+' : rounded < 0 ? '−' : '') : rounded < 0 ? '−' : '';
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatMinToClock(minutesFromMidnight) {
  const normalized = ((Math.round(minutesFromMidnight) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatSecToHHMMSS(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function parseHHMMToMin(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value).trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function adjustToPreviousBusinessDay(dateKey, isHolidayFn) {
  let current = dateKey;
  for (let i = 0; i < 7; i++) {
    const dow = getDayOfWeek(current);
    if (dow >= 1 && dow <= 5 && !isHolidayFn(current)) {
      return current;
    }
    current = addDays(current, -1);
  }
  return current;
}

export function getPayrollDatesForMonth(monthKey, isHolidayFn) {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);

  const q1Nominal = formatDateKey(year, month, 22);
  const nextMonth = shiftMonthKey(monthKey, 1);
  const [nyStr, nmStr] = nextMonth.split('-');
  const q2Nominal = formatDateKey(Number(nyStr), Number(nmStr), 7);

  return {
    q1PayDate: adjustToPreviousBusinessDay(q1Nominal, isHolidayFn),
    q2PayDate: adjustToPreviousBusinessDay(q2Nominal, isHolidayFn)
  };
}
