import { formatMinToHHMM } from '../../domain/timePeru.js';
import { icon } from '../icons.js';

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderSettingsView(payload, creds, syncState, actions) {
  const wrap = document.createElement('div');
  wrap.className = 'main-stage';

  const s = payload.settings;
  const netMin = Math.max(0, s.dailyPresenceMin - s.defaultLunchMin);
  const hasGist = Boolean(creds.token.trim());
  const syncTone = syncState.lastError
    ? 'red'
    : syncState.dirty
      ? 'orange'
      : hasGist
        ? 'green'
        : '';
  const syncLabel = syncState.syncing
    ? 'Sincronizando...'
    : syncState.lastError
      ? 'Error de sync'
      : syncState.dirty && hasGist
        ? 'Cambios pendientes'
        : hasGist
          ? 'Gist Conectado'
          : 'Solo Local';

  const hero = document.createElement('section');
  hero.className = 'card hero-card';
  hero.innerHTML = `
    <span class="eyebrow">Jornada configurada</span>
    <h1 class="hero-value">${formatMinToHHMM(s.dailyPresenceMin)}</h1>
    <p class="hero-sub">Incluye ${s.defaultLunchMin}m refrigerio · ${formatMinToHHMM(netMin)} netas por día</p>
    <div class="pill-row">
      <span class="pill ${syncTone}">${syncLabel}</span>
      <span class="pill">${s.monthlyReset ? 'Reinicio mensual 240h' : 'Arrastre continuo'}</span>
    </div>
  `;
  wrap.appendChild(hero);

  const grid = document.createElement('div');
  grid.className = 'grid-2';

  const prefsCard = document.createElement('section');
  prefsCard.className = 'card card-compact';
  prefsCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Apariencia y Jornada</h2>
    </div>

    <div class="field-group" style="margin-bottom:14px">
      <span class="field-label">Tema visual</span>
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

    <div class="stat-pair" style="margin-bottom:12px">
      <div class="field-group">
        <label class="field-label" for="set-presence">Presencia diaria (min)</label>
        <input id="set-presence" class="input-box" type="number" min="240" max="960" step="15" value="${s.dailyPresenceMin}" />
      </div>
      <div class="field-group">
        <label class="field-label" for="set-lunch">Refrigerio (min)</label>
        <input id="set-lunch" class="input-box" type="number" min="0" max="180" step="5" value="${s.defaultLunchMin}" />
      </div>
    </div>

    <div class="ios-list">
      <button type="button" class="ios-row" id="set-reset-toggle">
        <div class="ios-row-main">
          <span class="ios-row-title">Reinicio mensual</span>
          <span class="ios-row-sub">Inicia en 00:00 cada mes (meta 240h / 30d)</span>
        </div>
        <div class="ios-row-end">
          <span class="pill ${s.monthlyReset ? 'green' : ''}">${s.monthlyReset ? 'Activo' : 'Inactivo'}</span>
        </div>
      </button>
      <button type="button" class="ios-row" id="set-autosync-toggle">
        <div class="ios-row-main">
          <span class="ios-row-title">Sincronización automática</span>
          <span class="ios-row-sub">Sube cambios a tu Gist al marcar</span>
        </div>
        <div class="ios-row-end">
          <span class="pill ${s.autoSync ? 'green' : ''}">${s.autoSync ? 'Activa' : 'Manual'}</span>
        </div>
      </button>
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
    : 'Nunca';

  syncCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Sync GitHub Gist</h2>
      <span class="eyebrow">${lastSyncStr}</span>
    </div>

    <div class="field-group" style="margin-bottom:10px">
      <label class="field-label" for="sync-token">Token GitHub (scope gist)</label>
      <input id="sync-token" class="input-box" type="password" placeholder="ghp_... o github_pat_..." value="${escapeAttr(creds.token)}" autocomplete="off" />
    </div>

    <div class="field-group" style="margin-bottom:12px">
      <label class="field-label" for="sync-gist-id">Gist ID (opcional, auto-detecta)</label>
      <input id="sync-gist-id" class="input-box" type="text" placeholder="Se crea o detecta automáticamente" value="${escapeAttr(creds.gistId)}" autocomplete="off" />
    </div>

    ${
      syncState.lastError
        ? `<p class="hero-sub" style="color:var(--accent-red);text-align:left;margin-bottom:10px">${escapeAttr(syncState.lastError)}</p>`
        : ''
    }

    <div class="action-stack" style="margin-top:0">
      <button type="button" class="btn-primary" id="btn-sync-save-now">
        ${icon('sync', 18)}
        <span>Guardar y Sincronizar</span>
      </button>
      <div class="btn-row">
        <button type="button" class="btn-secondary" id="btn-export-json">
          ${icon('download', 16)}
          <span>Respaldo JSON</span>
        </button>
        <label class="btn-secondary" for="input-import-json" style="cursor:pointer">
          ${icon('upload', 16)}
          <span>Importar JSON</span>
        </label>
        <input id="input-import-json" type="file" accept="application/json" style="display:none" />
      </div>
      ${
        hasGist
          ? `<button type="button" class="btn-secondary" id="btn-sync-clear" style="color:var(--accent-red)">Desconectar Gist</button>`
          : ''
      }
    </div>

    <details style="margin-top:12px">
      <summary class="field-label" style="cursor:pointer">Cómo crear tu token privado en 30s</summary>
      <p class="hero-sub" style="text-align:left;margin-top:6px">
        En GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic), crea un token marcando únicamente <strong>gist</strong>. Pega el mismo token en PC y celular para sincronizar automáticamente.
      </p>
    </details>
  `;

  grid.appendChild(prefsCard);
  grid.appendChild(syncCard);
  wrap.appendChild(grid);

  prefsCard.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.onUpdateSettings({ theme: btn.dataset.themePick });
    });
  });

  const presenceInput = prefsCard.querySelector('#set-presence');
  presenceInput?.addEventListener('change', () => {
    const val = Number(presenceInput.value);
    if (Number.isFinite(val) && val >= 240 && val <= 960) {
      actions.onUpdateSettings({ dailyPresenceMin: Math.round(val) });
    }
  });

  const lunchInput = prefsCard.querySelector('#set-lunch');
  lunchInput?.addEventListener('change', () => {
    const val = Number(lunchInput.value);
    if (Number.isFinite(val) && val >= 0 && val <= 180) {
      actions.onUpdateSettings({ defaultLunchMin: Math.round(val) });
    }
  });

  prefsCard.querySelector('#set-reset-toggle')?.addEventListener('click', () => {
    actions.onUpdateSettings({ monthlyReset: !s.monthlyReset });
  });

  prefsCard.querySelector('#set-autosync-toggle')?.addEventListener('click', () => {
    actions.onUpdateSettings({ autoSync: !s.autoSync });
  });

  const tokenInput = syncCard.querySelector('#sync-token');
  const gistInput = syncCard.querySelector('#sync-gist-id');

  syncCard.querySelector('#btn-sync-save-now')?.addEventListener('click', () => {
    actions.onSaveSyncCreds(tokenInput?.value ?? '', gistInput?.value ?? '');
    actions.onTriggerSyncNow();
  });

  syncCard.querySelector('#btn-sync-clear')?.addEventListener('click', actions.onClearSyncCreds);
  syncCard.querySelector('#btn-export-json')?.addEventListener('click', actions.onExportJson);

  const importInput = syncCard.querySelector('#input-import-json');
  importInput?.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    actions.onImportJson(text);
    importInput.value = '';
  });

  return wrap;
}
