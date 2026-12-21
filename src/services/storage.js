import { evaluateDay } from '../domain/calculator.js';
import { formatMinToClock, formatMinToHHMM, getLimaNow, getMonthKey } from '../domain/timePeru.js';

const STORAGE_KEY = 'registrohoras:v1';
const THEME_KEY = 'registrohoras:theme';
const CREDS_KEY = 'registrohoras:sync_creds';
const DIRTY_KEY = 'registrohoras:sync_dirty';

export function createDefaultSettings() {
  return {
    dailyPresenceMin: 600,
    defaultLunchMin: 60,
    workDays: [1, 2, 3, 4, 5],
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
  const lunchMin =
    typeof raw.lunchMin === 'number' && Number.isFinite(raw.lunchMin)
      ? Math.max(0, Math.min(240, Math.round(raw.lunchMin)))
      : 60;
  const lunchStartMin =
    typeof raw.lunchStartMin === 'number' && Number.isFinite(raw.lunchStartMin)
      ? Math.max(0, Math.min(1439, Math.round(raw.lunchStartMin)))
      : null;

  return {
    id: raw.date,
    date: raw.date,
    status,
    checkInMin,
    checkOutMin,
    lunchMin,
    lunchStartMin,
    note: typeof raw.note === 'string' ? raw.note.slice(0, 120) : undefined,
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

  const settings = {
    dailyPresenceMin:
      typeof s.dailyPresenceMin === 'number' && s.dailyPresenceMin >= 60 && s.dailyPresenceMin <= 960
        ? Math.round(s.dailyPresenceMin)
        : defaults.dailyPresenceMin,
    defaultLunchMin:
      typeof s.defaultLunchMin === 'number' && s.defaultLunchMin >= 0 && s.defaultLunchMin <= 240
        ? Math.round(s.defaultLunchMin)
        : defaults.defaultLunchMin,
    workDays: workDays.length > 0 ? workDays : defaults.workDays,
    monthlyReset: typeof s.monthlyReset === 'boolean' ? s.monthlyReset : true,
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

export function buildMonthCsv(monthKey, entries, settings) {
  const nowLima = getLimaNow();
  const rows = [
    [
      'Fecha',
      'Estado',
      'Entrada',
      'Salida',
      'Refrigerio (min)',
      'Presencia',
      'Neto',
      'Balance',
      'Nota'
    ].join(',')
  ];

  const monthEntries = Object.values(entries)
    .filter((e) => !e.deleted && getMonthKey(e.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date));

  const statusLabels = {
    workday: 'Laboral',
    holiday: 'Feriado',
    compensated: 'Compensado',
    vacation: 'Vacaciones',
    medical_leave: 'Descanso Médico',
    weekend: 'Fin de semana'
  };

  for (const entry of monthEntries) {
    const ev = evaluateDay(entry.date, entry, settings, nowLima);
    const checkIn = ev.checkInMin !== null ? formatMinToClock(ev.checkInMin) : '';
    const checkOut = ev.checkOutMin !== null ? formatMinToClock(ev.checkOutMin) : '';
    const noteClean = (entry.note ?? '').replace(/"/g, '""');
    rows.push(
      [
        entry.date,
        statusLabels[ev.status],
        checkIn,
        checkOut,
        String(ev.lunchMin),
        formatMinToHHMM(ev.presenceMin),
        formatMinToHHMM(ev.netWorkMin),
        formatMinToHHMM(ev.deltaMin, true),
        `"${noteClean}"`
      ].join(',')
    );
  }

  return rows.join('\n');
}
