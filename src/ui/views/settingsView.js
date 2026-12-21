import { formatMinToHHMM } from '../../domain/timePeru.js';
import { icon } from '../icons.js';

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const WEEKDAY_BUTTONS = [
  { dow: 1, label: 'L' },
  { dow: 2, label: 'M' },
  { dow: 3, label: 'X' },
  { dow: 4, label: 'J' },
  { dow: 5, label: 'V' },
  { dow: 6, label: 'S' },
  { dow: 0, label: 'D' }
];

const HOUR_PRESETS = [
  { min: 480, label: '8h' },
  { min: 540, label: '9h' },
  { min: 576, label: '9.6h' },
  { min: 600, label: '10h' }
];

export function renderSettingsView(payload, creds, syncState, actions) {
  const wrap = document.createElement('div');
  wrap.className = 'main-stage';

  const s = payload.settings;
  const isPeru240 = s.payrollMode !== 'bank';
  const paySchedule = s.paySchedule ?? 'q15_22_7';
  const hasGist = Boolean(creds.token.trim());
  const syncTone = syncState.lastError
    ? 'red'
    : syncState.dirty
      ? 'orange'
      : hasGist
        ? 'green'
        : '';
  const syncLabel = syncState.syncing
    ? 'Sincronizando'
    : syncState.lastError
      ? 'Error'
      : syncState.dirty && hasGist
        ? 'Pendiente'
        : hasGist
          ? 'Gist activo'
          : 'Local';

  const hero = document.createElement('section');
  hero.className = 'card hero-card';
  hero.innerHTML = `
    <span class="eyebrow">Horario</span>
    <h1 class="hero-value">${formatMinToHHMM(s.dailyPresenceMin)}</h1>
    <p class="hero-sub">${s.workDays.length} días · ${formatMinToHHMM(s.dailyPresenceMin * s.workDays.length)} / sem</p>
    <div class="pill-row">
      <span class="pill ${syncTone}">${syncLabel}</span>
      <span class="pill">${isPeru240 ? '240h / 30d' : 'Banco continuo'}</span>
    </div>
  `;
  wrap.appendChild(hero);

  const grid = document.createElement('div');
  grid.className = 'grid-2';

  const isPresetMatch = HOUR_PRESETS.some((p) => p.min === s.dailyPresenceMin);
  const prefsCard = document.createElement('section');
  prefsCard.className = 'card card-compact';
  prefsCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Perfil y horario</h2>
    </div>

    <div class="field-group" style="margin-bottom:14px">
      <label class="field-label" for="set-username">Nombre</label>
      <input id="set-username" class="input-box" type="text" maxlength="32" placeholder="Ej. Paolo" value="${escapeAttr(s.userName || '')}" />
    </div>

    <div class="field-group" style="margin-bottom:14px">
      <span class="field-label">Jornada</span>
      <div class="segmented" style="margin-bottom:6px">
        ${HOUR_PRESETS.map(
          (p) => `
          <button type="button" class="segmented-btn ${s.dailyPresenceMin === p.min ? 'active' : ''}" data-hours-preset="${p.min}">
            ${p.label}
          </button>`
        ).join('')}
      </div>
      ${
        !isPresetMatch
          ? `<input id="set-presence" class="input-box" type="number" min="60" max="960" step="15" value="${s.dailyPresenceMin}" aria-label="Minutos por día" />`
          : `<details>
              <summary class="field-label" style="cursor:pointer">Personalizar (${formatMinToHHMM(s.dailyPresenceMin)} h)</summary>
              <input id="set-presence" class="input-box" type="number" min="60" max="960" step="15" value="${s.dailyPresenceMin}" style="margin-top:6px" aria-label="Minutos por día" />
             </details>`
      }
    </div>

    <div class="field-group" style="margin-bottom:14px">
      <span class="field-label">Días laborales</span>
      <div class="day-pills">
        ${WEEKDAY_BUTTONS.map(
          (d) => `
          <button type="button" class="day-pill-btn ${s.workDays.includes(d.dow) ? 'active' : ''}" data-dow="${d.dow}">
            ${d.label}
          </button>`
        ).join('')}
      </div>
    </div>

    <div class="field-group" style="margin-bottom:14px">
      <span class="field-label">Modo</span>
      <div class="segmented">
        <button type="button" class="segmented-btn ${isPeru240 ? 'active' : ''}" data-mode="peru_240">240h / 30d</button>
        <button type="button" class="segmented-btn ${!isPeru240 ? 'active' : ''}" data-mode="bank">Banco continuo</button>
      </div>
    </div>

    <div class="field-group" style="margin-bottom:14px">
      <span class="field-label">Pagos</span>
      <div class="segmented">
        <button type="button" class="segmented-btn ${paySchedule === 'q15_22_7' ? 'active' : ''}" data-pay="q15_22_7">22 y 7</button>
        <button type="button" class="segmented-btn ${paySchedule === 'monthly_end' ? 'active' : ''}" data-pay="monthly_end">Fin mes</button>
        <button type="button" class="segmented-btn ${paySchedule === 'none' ? 'active' : ''}" data-pay="none">Oculto</button>
      </div>
    </div>

    <div class="field-group">
      <span class="field-label">Tema</span>
      <div class="segmented">
        ${['auto', 'light', 'dark']
          .map(
            (t) => `
          <button type="button" class="segmented-btn ${s.theme === t ? 'active' : ''}" data-theme-pick="${t}">
            ${t === 'auto' ? 'Auto' : t === 'light' ? 'Claro' : 'Oscuro'}
          </button>`
          )
          .join('')}
      </div>
    </div>
  `;

  const syncCard = document.createElement('section');
  syncCard.className = 'card card-compact';
  const lastSyncStr = creds.lastSyncAt
    ? new Date(creds.lastSyncAt).toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: 'short'
      })
    : 'Local';

  let confirmReset = false;

  const renderSyncCard = () => {
    syncCard.innerHTML = `
      <div class="card-head">
        <h2 class="section-title">Datos y respaldo</h2>
        <span class="eyebrow">${lastSyncStr}</span>
      </div>

      <div class="action-stack" style="margin-top:0">
        <button type="button" class="btn-primary" id="btn-share-app">
          ${icon('upload', 18)}
          <span>Compartir app</span>
        </button>
        <div class="btn-row">
          <button type="button" class="btn-secondary" id="btn-export-json">
            ${icon('download', 16)}
            <span>Exportar</span>
          </button>
          <label class="btn-secondary" for="input-import-json" style="cursor:pointer">
            ${icon('upload', 16)}
            <span>Importar</span>
          </label>
          <input id="input-import-json" type="file" accept="application/json" style="display:none" />
        </div>
      </div>

      <details style="margin-top:14px" ${hasGist || syncState.lastError ? 'open' : ''}>
        <summary class="field-label" style="cursor:pointer">Sync avanzado (GitHub Gist)</summary>
        <div class="action-stack" style="margin-top:10px;gap:10px">
          <div class="field-group">
            <label class="field-label" for="sync-token">Token GitHub (scope gist)</label>
            <input id="sync-token" class="input-box" type="password" placeholder="ghp_... o github_pat_..." value="${escapeAttr(creds.token)}" autocomplete="off" />
          </div>

          <div class="field-group">
            <label class="field-label" for="sync-gist-id">Gist ID</label>
            <input id="sync-gist-id" class="input-box" type="text" placeholder="Auto" value="${escapeAttr(creds.gistId)}" autocomplete="off" />
          </div>

          ${
            syncState.lastError
              ? `<p class="hero-sub" style="color:var(--accent-red);text-align:left">${escapeAttr(syncState.lastError)}</p>`
              : ''
          }

          <button type="button" class="btn-secondary" id="btn-sync-save-now">
            ${icon('sync', 16)}
            <span>Sincronizar</span>
          </button>
          ${
            hasGist
              ? `<button type="button" class="btn-secondary" id="btn-sync-clear" style="color:var(--accent-red)">Desconectar</button>`
              : ''
          }
          <details>
            <summary class="field-label" style="cursor:pointer">Guía de token</summary>
            <p class="hero-sub" style="text-align:left;margin-top:6px">
              GitHub → Settings → Developer settings → Personal access tokens → marca solo <strong>gist</strong>.
            </p>
          </details>
        </div>
      </details>

      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-hairline)">
        ${
          confirmReset
            ? `<div class="btn-row">
                <button type="button" class="btn-secondary" id="btn-reset-cancel">Cancelar</button>
                <button type="button" class="btn-secondary" id="btn-reset-confirm" style="color:var(--accent-red)">Confirmar</button>
               </div>`
            : `<button type="button" class="btn-secondary" id="btn-reset-ask" style="width:100%;color:var(--accent-red)">
                <span>Cambiar perfil</span>
               </button>`
        }
      </div>
    `;

    syncCard.querySelector('#btn-share-app')?.addEventListener('click', actions.onShareApp);
    syncCard.querySelector('#btn-export-json')?.addEventListener('click', actions.onExportJson);

    const importInput = syncCard.querySelector('#input-import-json');
    importInput?.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      actions.onImportJson(text);
      importInput.value = '';
    });

    const tokenInput = syncCard.querySelector('#sync-token');
    const gistInput = syncCard.querySelector('#sync-gist-id');

    syncCard.querySelector('#btn-sync-save-now')?.addEventListener('click', () => {
      actions.onSaveSyncCreds(tokenInput?.value ?? '', gistInput?.value ?? '');
      actions.onTriggerSyncNow();
    });

    syncCard.querySelector('#btn-sync-clear')?.addEventListener('click', actions.onClearSyncCreds);

    syncCard.querySelector('#btn-reset-ask')?.addEventListener('click', () => {
      confirmReset = true;
      renderSyncCard();
    });
    syncCard.querySelector('#btn-reset-cancel')?.addEventListener('click', () => {
      confirmReset = false;
      renderSyncCard();
    });
    syncCard.querySelector('#btn-reset-confirm')?.addEventListener('click', actions.onResetProfile);
  };

  renderSyncCard();

  grid.appendChild(prefsCard);
  grid.appendChild(syncCard);
  wrap.appendChild(grid);

  const nameInput = prefsCard.querySelector('#set-username');
  nameInput?.addEventListener('change', () => {
    const clean = nameInput.value.trim().slice(0, 32);
    actions.onUpdateSettings({ userName: clean });
  });

  prefsCard.querySelectorAll('[data-hours-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.onUpdateSettings({ dailyPresenceMin: Number(btn.dataset.hoursPreset ?? 600) });
    });
  });

  const presenceInput = prefsCard.querySelector('#set-presence');
  presenceInput?.addEventListener('change', () => {
    const val = Number(presenceInput.value);
    if (Number.isFinite(val) && val >= 60 && val <= 960) {
      actions.onUpdateSettings({ dailyPresenceMin: Math.round(val) });
    }
  });

  prefsCard.querySelectorAll('[data-dow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dow = Number(btn.dataset.dow);
      const exists = s.workDays.includes(dow);
      const nextDays = exists ? s.workDays.filter((d) => d !== dow) : [...s.workDays, dow];
      if (nextDays.length === 0) return;
      actions.onUpdateSettings({ workDays: nextDays });
    });
  });

  prefsCard.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode === 'bank' ? 'bank' : 'peru_240';
      actions.onUpdateSettings({
        payrollMode: mode,
        monthlyReset: mode === 'peru_240'
      });
    });
  });

  prefsCard.querySelectorAll('[data-pay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.onUpdateSettings({ paySchedule: btn.dataset.pay });
    });
  });

  prefsCard.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.onUpdateSettings({ theme: btn.dataset.themePick });
    });
  });

  return wrap;
}
