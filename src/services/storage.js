import { evaluateDay, evaluateMonthPayroll } from '../domain/calculator.js';
import {
  formatMinToClock,
  formatMinToHHMM,
  formatMonthLabel,
  formatShortDateEs,
  getMonthKey
} from '../domain/timePeru.js';

const STORAGE_KEY = 'registrohoras:v1';
const THEME_KEY = 'registrohoras:theme';
const CREDS_KEY = 'registrohoras:sync_creds';
const DIRTY_KEY = 'registrohoras:sync_dirty';

export function createDefaultSettings() {
  return {
    userName: '',
    dailyPresenceMin: 600, // 10:00 h diarias
    workDays: [1, 2, 3, 4, 5],
    payrollMode: 'peru_240', // 'peru_240' | 'bank'
    paySchedule: 'q15_22_7', // 'q15_22_7' | 'monthly_end' | 'none'
    monthlyReset: true,
    theme: 'auto',
    autoSync: true,
    updatedAt: new Date(0).toISOString()
  };
}

function generateDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dev-${Math.random().toString(36).slice(2, 11)}`;
}

export function createEmptyPayload() {
  return {
    schemaVersion: 1,
    deviceId: generateDeviceId(),
    lastSyncedAt: '',
    settings: createDefaultSettings(),
    entries: {}
  };
}

const VALID_STATUSES = new Set([
  'workday',
  'holiday',
  'compensated',
  'vacation',
  'medical_leave',
  'weekend'
]);

function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) return null;
  const status = VALID_STATUSES.has(raw.status) ? raw.status : 'workday';
  const checkInMin =
    typeof raw.checkInMin === 'number' && Number.isFinite(raw.checkInMin)
      ? Math.max(0, Math.min(1439, Math.round(raw.checkInMin)))
      : null;
  const checkOutMin =
    typeof raw.checkOutMin === 'number' && Number.isFinite(raw.checkOutMin)
      ? Math.max(0, Math.min(2879, Math.round(raw.checkOutMin)))
      : null;

  return {
    id: raw.date,
    date: raw.date,
    status,
    checkInMin,
    checkOutMin,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    deleted: Boolean(raw.deleted)
  };
}

export function sanitizePayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.schemaVersion !== 1) return null;

  const defaults = createDefaultSettings();
  const s = raw.settings ?? {};
  const theme = s.theme === 'light' || s.theme === 'dark' || s.theme === 'auto' ? s.theme : 'auto';
  const workDays = Array.isArray(s.workDays)
    ? s.workDays.filter((n) => typeof n === 'number' && n >= 0 && n <= 6)
    : defaults.workDays;
  const userName = typeof s.userName === 'string' ? s.userName.trim().slice(0, 32) : '';
  const payrollMode =
    s.payrollMode === 'peru_240' || s.payrollMode === 'bank' ? s.payrollMode : defaults.payrollMode;
  const paySchedule =
    s.paySchedule === 'q15_22_7' || s.paySchedule === 'monthly_end' || s.paySchedule === 'none'
      ? s.paySchedule
      : defaults.paySchedule;

  const settings = {
    userName,
    dailyPresenceMin:
      typeof s.dailyPresenceMin === 'number' && s.dailyPresenceMin >= 60 && s.dailyPresenceMin <= 960
        ? Math.round(s.dailyPresenceMin)
        : defaults.dailyPresenceMin,
    workDays: workDays.length > 0 ? workDays : defaults.workDays,
    payrollMode,
    paySchedule,
    monthlyReset:
      typeof s.monthlyReset === 'boolean' ? s.monthlyReset : payrollMode === 'peru_240',
    theme,
    autoSync: typeof s.autoSync === 'boolean' ? s.autoSync : true,
    updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : defaults.updatedAt
  };

  const entries = {};
  if (raw.entries && typeof raw.entries === 'object') {
    for (const val of Object.values(raw.entries)) {
      const clean = sanitizeEntry(val);
      if (clean) entries[clean.date] = clean;
    }
  }

  return {
    schemaVersion: 1,
    deviceId: typeof raw.deviceId === 'string' && raw.deviceId ? raw.deviceId : generateDeviceId(),
    lastSyncedAt: typeof raw.lastSyncedAt === 'string' ? raw.lastSyncedAt : '',
    settings,
    entries
  };
}

export function loadPayload() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyPayload();
    const parsed = sanitizePayload(JSON.parse(raw));
    return parsed ?? createEmptyPayload();
  } catch {
    return createEmptyPayload();
  }
}

export function savePayload(payload) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    localStorage.setItem(THEME_KEY, payload.settings.theme);
  } catch {
    // noop
  }
}

export function clearLocalPayload() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CREDS_KEY);
    localStorage.removeItem(DIRTY_KEY);
  } catch {
    // noop
  }
}

export function loadSyncCreds() {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return { token: '', gistId: '', etag: '', lastSyncAt: '', lastError: '' };
    const obj = JSON.parse(raw);
    return {
      token: typeof obj.token === 'string' ? obj.token : '',
      gistId: typeof obj.gistId === 'string' ? obj.gistId : '',
      etag: typeof obj.etag === 'string' ? obj.etag : '',
      lastSyncAt: typeof obj.lastSyncAt === 'string' ? obj.lastSyncAt : '',
      lastError: typeof obj.lastError === 'string' ? obj.lastError : ''
    };
  } catch {
    return { token: '', gistId: '', etag: '', lastSyncAt: '', lastError: '' };
  }
}

export function saveSyncCreds(creds) {
  try {
    localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
  } catch {
    // noop
  }
}

export function isSyncDirty() {
  try {
    return localStorage.getItem(DIRTY_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSyncDirty(dirty) {
  try {
    if (dirty) localStorage.setItem(DIRTY_KEY, '1');
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    // noop
  }
}

const STATUS_LABELS = {
  workday: 'Laboral',
  holiday: 'Feriado',
  compensated: 'Compensado',
  vacation: 'Vacaciones',
  medical_leave: 'Descanso Médico',
  weekend: 'Fin de semana'
};

export function buildMonthCsv(monthKey, entries, settings, nowLima) {
  const rows = [['Fecha', 'Estado', 'Entrada', 'Salida', 'Trabajado', 'Balance'].join(',')];

  const monthEntries = Object.values(entries)
    .filter((e) => !e.deleted && getMonthKey(e.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const entry of monthEntries) {
    const ev = evaluateDay(entry.date, entry, settings, nowLima);
    const checkIn = ev.checkInMin !== null ? formatMinToClock(ev.checkInMin) : '';
    const checkOut = ev.checkOutMin !== null ? formatMinToClock(ev.checkOutMin) : '';
    rows.push(
      [
        entry.date,
        STATUS_LABELS[ev.status],
        checkIn,
        checkOut,
        formatMinToHHMM(ev.workedMin),
        formatMinToHHMM(ev.deltaMin, true)
      ].join(',')
    );
  }

  return rows.join('\n');
}

export function buildMonthSummaryText(monthKey, entries, settings, nowLima) {
  const proj = evaluateMonthPayroll(monthKey, entries, settings, nowLima);
  const title = settings.userName
    ? `${formatMonthLabel(monthKey)} · ${settings.userName}`
    : formatMonthLabel(monthKey);
  const lines = [
    title,
    `Horas: ${formatMinToHHMM(proj.workedMin)} (${proj.loggedWorkdays} días)`,
    `Saldo: ${formatMinToHHMM(proj.monthBalanceMin, true)}`
  ];

  if (settings.payrollMode === 'peru_240') {
    lines.push(
      `Planilla: ${proj.ordinaryHoursDecimal.toFixed(2)} H. Ord. · ${proj.workedDaysDecimal.toFixed(2)} D. Lab.`
    );
  }

  const monthEntries = Object.values(entries)
    .filter((e) => !e.deleted && getMonthKey(e.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (monthEntries.length > 0) {
    lines.push('');
    for (const entry of monthEntries) {
      const ev = evaluateDay(entry.date, entry, settings, nowLima);
      if (ev.checkInMin !== null && ev.checkOutMin !== null) {
        lines.push(
          `${formatShortDateEs(entry.date)}: ${formatMinToClock(ev.checkInMin)}–${formatMinToClock(
            ev.checkOutMin
          )} (${formatMinToHHMM(ev.deltaMin, true)})`
        );
      } else if (!ev.isActiveShift) {
        lines.push(`${formatShortDateEs(entry.date)}: ${STATUS_LABELS[ev.status]}`);
      }
    }
  }

  return lines.join('\n');
}
