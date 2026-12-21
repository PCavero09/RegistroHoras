import {
  evaluateDay,
  evaluateMonthPayroll,
  getDefaultStatusForDate
} from './domain/calculator.js';
import {
  formatMinToClock,
  formatMinToHHMM,
  getLimaNow,
  getMonthKey
} from './domain/timePeru.js';
import { syncWithGist } from './services/gistSync.js';
import {
  buildMonthCsv,
  buildMonthSummaryText,
  clearLocalPayload,
  isSyncDirty,
  loadPayload,
  loadSyncCreds,
  sanitizePayload,
  savePayload,
  saveSyncCreds,
  setSyncDirty
} from './services/storage.js';
import { openEntrySheet, openLeaveSheet } from './ui/components/entrySheet.js';
import { openOnboardingModal } from './ui/components/onboardingModal.js';
import { icon } from './ui/icons.js';
import { renderBalanceView } from './ui/views/balanceView.js';
import { renderHistoryView } from './ui/views/historyView.js';
import { renderSettingsView } from './ui/views/settingsView.js';
import { renderTodayView } from './ui/views/todayView.js';

const appRoot = document.getElementById('app');
if (!appRoot) throw new Error('Root #app missing');

let payload = loadPayload();
let creds = loadSyncCreds();
let activeTab = 'today';
let selectedMonthKey = getMonthKey(getLimaNow().dateKey);
let historyFilter = 'all';
let syncing = false;
let dirty = isSyncDirty();
let lastSyncError = creds.lastError;
let syncDebounceTimer = null;
let closeSheetFn = null;
let toastTimer = null;

function applyTheme(pref) {
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = pref === 'auto' ? (prefersDark ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePref = pref;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#090a0e' : '#f3f3f7');
}

function showToast(message) {
  document.querySelectorAll('.toast').forEach((el) => el.remove());
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.remove();
  }, 2400);
}

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function scheduleAutoSync() {
  dirty = true;
  setSyncDirty(true);
  if (!payload.settings.autoSync || !creds.token.trim()) return;
  if (syncDebounceTimer) window.clearTimeout(syncDebounceTimer);
  syncDebounceTimer = window.setTimeout(() => {
    void runSync(false);
  }, 2000);
}

async function runSync(manual) {
  if (syncing || !creds.token.trim()) return;
  syncing = true;
  lastSyncError = '';
  render();

  const outcome = await syncWithGist(payload, creds, { hasLocalDirty: dirty });
  syncing = false;

  if (outcome.status === 'synced') {
    payload = outcome.payload;
    creds = outcome.creds;
    savePayload(payload);
    saveSyncCreds(creds);
    dirty = false;
    setSyncDirty(false);
    applyTheme(payload.settings.theme);
    if (manual) showToast('Sincronizado');
  } else if (outcome.status === 'unchanged') {
    creds = outcome.creds;
    saveSyncCreds(creds);
    dirty = false;
    setSyncDirty(false);
    if (manual) showToast('Al día');
  } else if (outcome.status === 'offline') {
    if (manual) showToast('Sin conexión');
  } else if (outcome.status === 'error') {
    lastSyncError = outcome.message;
    creds = { ...creds, lastError: outcome.message };
    saveSyncCreds(creds);
    if (manual) showToast(outcome.message);
  }

  render();
}

function mutateEntry(entry, toastMsg) {
  payload = {
    ...payload,
    entries: {
      ...payload.entries,
      [entry.date]: entry
    }
  };
  savePayload(payload);
  scheduleAutoSync();
  if (toastMsg) showToast(toastMsg);
  render();
}

function deleteEntry(dateKey) {
  const existing = payload.entries[dateKey];
  if (!existing) return;
  mutateEntry(
    {
      ...existing,
      deleted: true,
      updatedAt: new Date().toISOString()
    },
    'Eliminado'
  );
}

function handleClockInNow() {
  const now = getLimaNow();
  const existing = payload.entries[now.dateKey];
  const defaultStatus = getDefaultStatusForDate(now.dateKey, payload.settings);
  mutateEntry(
    {
      id: now.dateKey,
      date: now.dateKey,
      status: existing && !existing.deleted ? existing.status : defaultStatus,
      checkInMin: now.minutes,
      checkOutMin: null,
      updatedAt: new Date().toISOString(),
      deleted: false
    },
    `Entrada ${formatMinToClock(now.minutes)}`
  );
}

function handleClockOutNow() {
  const now = getLimaNow();
  const existing = payload.entries[now.dateKey];
  if (!existing || existing.deleted || existing.checkInMin === null) return;
  mutateEntry(
    {
      ...existing,
      checkOutMin: now.minutes < existing.checkInMin ? now.minutes + 1440 : now.minutes,
      updatedAt: new Date().toISOString()
    },
    `Salida ${formatMinToClock(now.minutes)}`
  );
}

function handleAdjustClockOutMinus15() {
  const now = getLimaNow();
  const existing = payload.entries[now.dateKey];
  if (!existing || existing.deleted || existing.checkOutMin === null) return;
  const nextOut = Math.max(existing.checkInMin ?? 0, existing.checkOutMin - 15);
  mutateEntry(
    {
      ...existing,
      checkOutMin: nextOut,
      updatedAt: new Date().toISOString()
    },
    `Salida ${formatMinToClock(nextOut)}`
  );
}

function openDateSheet(dateKey) {
  if (closeSheetFn) closeSheetFn();
  closeSheetFn = openEntrySheet(document.body, dateKey, payload.entries, payload.settings, {
    onSave: (entry) => mutateEntry(entry, 'Guardado'),
    onDelete: (d) => deleteEntry(d),
    onClose: () => {
      closeSheetFn = null;
    }
  });
}

function openTodayLeaveSheet() {
  if (closeSheetFn) closeSheetFn();
  const todayKey = getLimaNow().dateKey;
  closeSheetFn = openLeaveSheet(
    document.body,
    todayKey,
    (dateKey, status) => {
      mutateEntry(
        {
          id: dateKey,
          date: dateKey,
          status,
          checkInMin: null,
          checkOutMin: null,
          updatedAt: new Date().toISOString(),
          deleted: false
        },
        'Guardado'
      );
    },
    () => {
      closeSheetFn = null;
    }
  );
}

function handleUpdateSettings(partial) {
  payload = {
    ...payload,
    settings: {
      ...payload.settings,
      ...partial,
      updatedAt: new Date().toISOString()
    }
  };
  savePayload(payload);
  applyTheme(payload.settings.theme);
  scheduleAutoSync();
  render();
}

function handleImportJsonString(raw) {
  try {
    const parsed = sanitizePayload(JSON.parse(raw));
    if (!parsed) {
      showToast('Archivo inválido');
      return false;
    }
    payload = parsed;
    savePayload(payload);
    applyTheme(payload.settings.theme);
    scheduleAutoSync();
    showToast('Respaldo importado');
    render();
    return true;
  } catch {
    showToast('Archivo inválido');
    return false;
  }
}

async function handleShareApp() {
  const shareUrl = `${window.location.origin}${window.location.pathname}`;
  const shareData = {
    title: 'RegistroHoras',
    text: 'Control diario de jornada y horas extras.',
    url: shareUrl
  };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch {
      // fallback to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast('Enlace copiado');
  } catch {
    showToast(shareUrl);
  }
}

async function handleCopySummary(monthKey) {
  const nowLima = getLimaNow();
  const txt = buildMonthSummaryText(monthKey, payload.entries, payload.settings, nowLima);
  try {
    await navigator.clipboard.writeText(txt);
    showToast('Resumen copiado');
  } catch {
    downloadTextFile(`resumen-${monthKey}.txt`, txt, 'text/plain;charset=utf-8');
    showToast('Resumen descargado');
  }
}

function triggerOnboarding() {
  openOnboardingModal(
    document.body,
    '',
    async ({ userName, dailyPresenceMin, workDays, payrollMode, paySchedule, monthlyReset, token }) => {
      if (userName) {
        payload = {
          ...payload,
          settings: {
            ...payload.settings,
            userName,
            dailyPresenceMin,
            workDays,
            payrollMode,
            paySchedule,
            monthlyReset,
            updatedAt: new Date().toISOString()
          }
        };
        savePayload(payload);
      }

      if (token) {
        const nextCreds = { ...creds, token, gistId: '', etag: '', lastError: '' };
        const outcome = await syncWithGist(payload, nextCreds, {
          hasLocalDirty: Boolean(userName)
        });
        if (outcome.status === 'error') {
          return { error: outcome.message };
        }
        if (outcome.status === 'synced') {
          payload = outcome.payload;
          creds = outcome.creds;
          if (userName && !payload.settings.userName) {
            payload.settings.userName = userName;
          }
          savePayload(payload);
          saveSyncCreds(creds);
          dirty = false;
          setSyncDirty(false);
          applyTheme(payload.settings.theme);
        }
        if (!payload.settings.userName) {
          return { error: 'Ingresa tu nombre' };
        }
      } else if (creds.token.trim() && payload.settings.autoSync) {
        scheduleAutoSync();
      }

      render();
      showToast(`Hola, ${payload.settings.userName}`);
      return {};
    },
    (raw) => handleImportJsonString(raw)
  );
}

const NAV_ITEMS = [
  { id: 'today', label: 'Hoy', iconName: 'clock' },
  { id: 'balance', label: 'Balance', iconName: 'chart' },
  { id: 'history', label: 'Historial', iconName: 'list' },
  { id: 'settings', label: 'Ajustes', iconName: 'sliders' }
];

function getSyncPillStatus() {
  if (syncing) return { dotClass: 'syncing', text: 'Sync' };
  if (lastSyncError) return { dotClass: 'error', text: 'Error' };
  if (!creds.token.trim()) return { dotClass: '', text: 'Local' };
  if (dirty) return { dotClass: 'pending', text: 'Pendiente' };
  return { dotClass: 'ok', text: 'Sync' };
}

function escapeHtml(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render() {
  const nowLima = getLimaNow();
  const monthProj = evaluateMonthPayroll(
    getMonthKey(nowLima.dateKey),
    payload.entries,
    payload.settings,
    nowLima
  );
  const syncInfo = getSyncPillStatus();
  const brandLabel = payload.settings.userName
    ? `Hola, ${escapeHtml(payload.settings.userName)}`
    : 'RegistroHoras';

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';
  sidebar.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 4px">
      <div class="brand-mark">
        <span class="brand-badge">${icon('clock', 16)}</span>
        <span>${brandLabel}</span>
      </div>
      <button type="button" class="sync-pill" id="desk-sync-btn" aria-label="Sincronizar">
        <span class="sync-dot ${syncInfo.dotClass}"></span>
        <span>${syncInfo.text}</span>
      </button>
    </div>

    <nav class="sidebar-nav" aria-label="Navegación principal">
      ${NAV_ITEMS.map((item) => {
        const badge =
          item.id === 'balance'
            ? formatMinToHHMM(monthProj.monthBalanceMin, true)
            : item.id === 'history'
              ? `${monthProj.loggedWorkdays}d`
              : '';
        return `
          <button type="button" class="sidebar-btn ${activeTab === item.id ? 'active' : ''}" data-tab="${item.id}">
            <span class="sidebar-btn-left">
              ${icon(item.iconName, 17)}
              <span>${item.label}</span>
            </span>
            ${badge ? `<span class="sidebar-count">${badge}</span>` : ''}
          </button>
        `;
      }).join('')}
    </nav>

    <div class="stat-tile" style="margin-top:auto">
      <span class="eyebrow">${payload.settings.payrollMode === 'bank' ? 'Saldo mes' : 'Planilla'}</span>
      <span class="stat-tile-val" style="font-size:1.05rem">${
        payload.settings.payrollMode === 'bank'
          ? formatMinToHHMM(monthProj.monthBalanceMin, true)
          : `${monthProj.ordinaryHoursDecimal.toFixed(2)}h · ${monthProj.workedDaysDecimal.toFixed(2)}d`
      }</span>
    </div>
  `;

  const mainCol = document.createElement('main');

  const mobileHeader = document.createElement('header');
  mobileHeader.className = 'mobile-header';
  mobileHeader.innerHTML = `
    <div class="brand-mark">
      <span class="brand-badge">${icon('clock', 16)}</span>
      <span>${brandLabel}</span>
    </div>
    <button type="button" class="sync-pill" id="mob-sync-btn" aria-label="Sincronizar">
      <span class="sync-dot ${syncInfo.dotClass}"></span>
      <span>${syncInfo.text}</span>
    </button>
  `;
  mainCol.appendChild(mobileHeader);

  let viewEl;
  if (activeTab === 'today') {
    viewEl = renderTodayView(payload, nowLima, {
      onClockInNow: handleClockInNow,
      onClockOutNow: handleClockOutNow,
      onOpenManualSheet: (d) => openDateSheet(d),
      onOpenLeaveSheet: openTodayLeaveSheet,
      onAdjustClockOutMinus15: handleAdjustClockOutMinus15,
      onOpenHistoryTab: () => {
        activeTab = 'history';
        render();
      }
    });
  } else if (activeTab === 'balance') {
    viewEl = renderBalanceView(payload, selectedMonthKey, nowLima, (m) => {
      selectedMonthKey = m;
      render();
    });
  } else if (activeTab === 'history') {
    viewEl = renderHistoryView(payload, selectedMonthKey, historyFilter, nowLima, {
      onChangeMonth: (m) => {
        selectedMonthKey = m;
        render();
      },
      onChangeFilter: (f) => {
        historyFilter = f;
        render();
      },
      onEditDate: (d) => openDateSheet(d),
      onCopySummary: (m) => void handleCopySummary(m),
      onExportCsv: (m) => {
        const csv = buildMonthCsv(m, payload.entries, payload.settings, nowLima);
        downloadTextFile(`registro-horas-${m}.csv`, csv, 'text/csv;charset=utf-8');
        showToast('CSV exportado');
      }
    });
  } else {
    viewEl = renderSettingsView(
      payload,
      creds,
      { syncing, dirty, lastError: lastSyncError },
      {
        onUpdateSettings: handleUpdateSettings,
        onShareApp: () => void handleShareApp(),
        onSaveSyncCreds: (token, gistId) => {
          creds = {
            ...creds,
            token: token.trim(),
            gistId: gistId.trim(),
            lastError: ''
          };
          lastSyncError = '';
          saveSyncCreds(creds);
        },
        onTriggerSyncNow: () => {
          if (!creds.token.trim()) {
            showToast('Ingresa tu token');
            return;
          }
          void runSync(true);
        },
        onClearSyncCreds: () => {
          creds = { token: '', gistId: '', etag: '', lastSyncAt: '', lastError: '' };
          lastSyncError = '';
          saveSyncCreds(creds);
          showToast('Desconectado');
          render();
        },
        onExportJson: () => {
          downloadTextFile(
            `registro-horas-${nowLima.dateKey}.json`,
            JSON.stringify(payload, null, 2),
            'application/json'
          );
          showToast('Exportado');
        },
        onImportJson: (raw) => {
          handleImportJsonString(raw);
        },
        onResetProfile: () => {
          clearLocalPayload();
          payload = loadPayload();
          creds = loadSyncCreds();
          dirty = false;
          lastSyncError = '';
          activeTab = 'today';
          applyTheme(payload.settings.theme);
          render();
          triggerOnboarding();
        }
      }
    );
  }

  mainCol.appendChild(viewEl);

  const mobileNav = document.createElement('nav');
  mobileNav.className = 'mobile-nav';
  mobileNav.setAttribute('aria-label', 'Navegación móvil');
  mobileNav.innerHTML = NAV_ITEMS.map(
    (item) => `
    <button type="button" class="mobile-nav-btn ${activeTab === item.id ? 'active' : ''}" data-tab="${item.id}" aria-label="${item.label}">
      ${icon(item.iconName, 19)}
      <span class="nav-label">${item.label}</span>
    </button>
  `
  ).join('');

  shell.appendChild(sidebar);
  shell.appendChild(mainCol);
  shell.appendChild(mobileNav);

  shell.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tab;
      if (next && next !== activeTab) {
        activeTab = next;
        render();
      }
    });
  });

  const handleSyncPillClick = () => {
    if (!creds.token.trim()) {
      activeTab = 'settings';
      render();
      return;
    }
    void runSync(true);
  };

  shell.querySelector('#desk-sync-btn')?.addEventListener('click', handleSyncPillClick);
  shell.querySelector('#mob-sync-btn')?.addEventListener('click', handleSyncPillClick);

  appRoot.replaceChildren(shell);
}

window.setInterval(() => {
  if (activeTab !== 'today') return;
  const nowLima = getLimaNow();
  const todayEval = evaluateDay(
    nowLima.dateKey,
    payload.entries[nowLima.dateKey],
    payload.settings,
    nowLima
  );
  if (!todayEval.isActiveShift) return;

  const heroSub = document.getElementById('hero-today-sub');
  const progTxt = document.getElementById('hero-today-progress');
  const progFill = document.getElementById('hero-today-fill');

  if (heroSub) {
    const exitClock =
      todayEval.targetExitMin !== null ? formatMinToClock(todayEval.targetExitMin) : '--:--';
    heroSub.textContent = `Meta ${exitClock} · ${formatMinToHHMM(todayEval.workedMin)} h`;
  }
  if (progTxt) {
    progTxt.textContent = `${formatMinToHHMM(todayEval.workedMin)} · ${Math.round(todayEval.activeProgressPct)}%`;
  }
  if (progFill) {
    const fillPct = Math.min(
      100,
      (Math.min(115, Math.max(0, todayEval.activeProgressPct)) / 115) * 100
    );
    progFill.style.width = `${fillPct}%`;
  }
}, 60000);

let lastRenderedDateKey = getLimaNow().dateKey;
let lastResumeCheckMs = Date.now();
let swRegistration = null;
let swReloading = false;

function refreshOnResume() {
  const nowMs = Date.now();
  if (nowMs - lastResumeCheckMs < 3000) return;
  lastResumeCheckMs = nowMs;

  if (document.activeElement && document.activeElement.closest('.sheet-backdrop')) {
    return;
  }

  const nowLima = getLimaNow();
  const currentMonth = getMonthKey(nowLima.dateKey);
  if (nowLima.dateKey !== lastRenderedDateKey) {
    if (selectedMonthKey === getMonthKey(lastRenderedDateKey)) {
      selectedMonthKey = currentMonth;
    }
    lastRenderedDateKey = nowLima.dateKey;
  }
  applyTheme(payload.settings.theme);
  render();

  if (swRegistration) {
    swRegistration.update().catch(() => {});
  }
  if (payload.settings.autoSync && creds.token.trim()) {
    void runSync(false);
  }
}

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (payload.settings.theme === 'auto') applyTheme('auto');
  });
}

window.addEventListener('online', () => {
  if (payload.settings.autoSync && creds.token.trim() && dirty) {
    void runSync(false);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshOnResume();
  }
});

window.addEventListener('pageshow', () => {
  refreshOnResume();
});

window.addEventListener('focus', () => {
  refreshOnResume();
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloading) return;
    swReloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

applyTheme(payload.settings.theme);
render();

if (!payload.settings.userName) {
  triggerOnboarding();
} else if (payload.settings.autoSync && creds.token.trim()) {
  void runSync(false);
}
