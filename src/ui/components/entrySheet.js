import { getPeruHolidayName } from '../../domain/peruHolidays.js';
import {
  formatMinToClock,
  formatShortDateEs,
  getLimaNow,
  parseHHMMToMin
} from '../../domain/timePeru.js';
import { icon } from '../icons.js';

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const STATUS_OPTIONS = [
  { value: 'workday', label: 'Laboral (10h)' },
  { value: 'compensated', label: 'Compensado' },
  { value: 'vacation', label: 'Vacaciones' },
  { value: 'medical_leave', label: 'Desc. Médico' },
  { value: 'holiday', label: 'Feriado' },
  { value: 'weekend', label: 'Fin de semana' }
];

export function openEntrySheet(root, dateKey, existing, defaultStatus, settings, callbacks) {
  const holidayName = getPeruHolidayName(dateKey);
  let status = existing && !existing.deleted ? existing.status : defaultStatus;
  let checkInStr =
    existing && !existing.deleted && existing.checkInMin !== null
      ? formatMinToClock(existing.checkInMin)
      : '08:00';
  let checkOutStr =
    existing && !existing.deleted && existing.checkOutMin !== null
      ? formatMinToClock(existing.checkOutMin)
      : '';
  let lunchMin = existing && !existing.deleted ? existing.lunchMin : settings.defaultLunchMin;
  let note = existing && !existing.deleted ? existing.note ?? '' : '';

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', `Registro ${dateKey}`);

  const needsTimeFields = (s) => s === 'workday' || s === 'holiday' || s === 'weekend';

  const render = () => {
    const showTimes = needsTimeFields(status);
    const hasSaved = Boolean(existing && !existing.deleted);

    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-handle"></div>
        <div class="card-head" style="margin-bottom:4px">
          <div>
            <div class="eyebrow">${escapeAttr(formatShortDateEs(dateKey))}${holidayName ? ` · ${escapeAttr(holidayName)}` : ''}</div>
            <h2 class="section-title" style="font-size:1.08rem">${hasSaved ? 'Editar registro' : 'Registrar jornada'}</h2>
          </div>
          <button type="button" class="btn-chip" id="sheet-close" aria-label="Cerrar">Cerrar</button>
        </div>

        <div class="field-group">
          <span class="field-label">Tipo de día</span>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${STATUS_OPTIONS.map(
              (opt) => `
              <button type="button" class="btn-chip ${status === opt.value ? 'active' : ''}" data-status="${opt.value}">
                ${opt.label}
              </button>`
            ).join('')}
          </div>
        </div>

        ${
          showTimes
            ? `
          <div class="stat-pair">
            <div class="field-group">
              <label class="field-label" for="sheet-in">Entrada</label>
              <input id="sheet-in" class="input-box" type="time" value="${escapeAttr(checkInStr)}" />
            </div>
            <div class="field-group">
              <label class="field-label" for="sheet-out">Salida</label>
              <input id="sheet-out" class="input-box" type="time" value="${escapeAttr(checkOutStr)}" />
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px">
            <button type="button" class="btn-chip" id="quick-now-in">Entrada ahora</button>
            <button type="button" class="btn-chip" id="quick-now-out">Salida ahora</button>
            <button type="button" class="btn-chip" id="quick-exact-10">Meta +10h exactas</button>
            <button type="button" class="btn-chip" id="quick-minus-15">Salida −15m</button>
          </div>

          <div class="field-group">
            <label class="field-label" for="sheet-lunch">Refrigerio incluido (min)</label>
            <div class="segmented" style="margin-bottom:4px">
              ${[0, 45, 60, 90]
                .map(
                  (m) => `
                <button type="button" class="segmented-btn ${lunchMin === m ? 'active' : ''}" data-lunch="${m}">
                  ${m}m
                </button>`
                )
                .join('')}
            </div>
            <input id="sheet-lunch" class="input-box" type="number" min="0" max="240" step="5" value="${lunchMin}" />
          </div>
        `
            : `
          <div class="stat-tile">
            <span class="eyebrow">Regla aplicada</span>
            <span class="ios-row-sub" style="font-size:0.84rem">
              ${
                status === 'compensated'
                  ? 'Descuenta 1 jornada neta de tu saldo mensual acumulado.'
                  : 'No genera deuda horaria; se registra en tu boleta como concepto propio.'
              }
            </span>
          </div>
        `
        }

        <div class="field-group">
          <label class="field-label" for="sheet-note">Nota (opcional)</label>
          <input id="sheet-note" class="input-box" type="text" maxlength="120" placeholder="Ej. Campaña Plaza Norte" value="${escapeAttr(note)}" />
        </div>

        <div class="action-stack" style="margin-top:4px">
          <button type="button" class="btn-primary" id="sheet-save">
            ${icon('check', 18)}
            <span>Guardar registro</span>
          </button>
          ${
            hasSaved
              ? `<button type="button" class="btn-secondary" id="sheet-delete" style="color:var(--accent-red)">
                  ${icon('trash', 16)}
                  <span>Eliminar registro</span>
                 </button>`
              : ''
          }
        </div>
      </div>
    `;

    backdrop.querySelector('#sheet-close')?.addEventListener('click', cleanup);

    backdrop.querySelectorAll('[data-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        status = btn.dataset.status;
        render();
      });
    });

    const inInput = backdrop.querySelector('#sheet-in');
    const outInput = backdrop.querySelector('#sheet-out');
    const lunchInput = backdrop.querySelector('#sheet-lunch');
    const noteInput = backdrop.querySelector('#sheet-note');

    inInput?.addEventListener('input', () => {
      checkInStr = inInput.value;
    });
    outInput?.addEventListener('input', () => {
      checkOutStr = outInput.value;
    });
    lunchInput?.addEventListener('input', () => {
      const val = Number(lunchInput.value);
      if (Number.isFinite(val)) lunchMin = Math.max(0, Math.min(240, Math.round(val)));
    });
    noteInput?.addEventListener('input', () => {
      note = noteInput.value;
    });

    backdrop.querySelectorAll('[data-lunch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lunchMin = Number(btn.dataset.lunch ?? settings.defaultLunchMin);
        render();
      });
    });

    backdrop.querySelector('#quick-now-in')?.addEventListener('click', () => {
      checkInStr = formatMinToClock(getLimaNow().minutes);
      render();
    });

    backdrop.querySelector('#quick-now-out')?.addEventListener('click', () => {
      checkOutStr = formatMinToClock(getLimaNow().minutes);
      render();
    });

    backdrop.querySelector('#quick-exact-10')?.addEventListener('click', () => {
      const inMin = parseHHMMToMin(checkInStr) ?? 8 * 60;
      const extraLunch = Math.max(0, lunchMin - settings.defaultLunchMin);
      checkInStr = formatMinToClock(inMin);
      checkOutStr = formatMinToClock(inMin + settings.dailyPresenceMin + extraLunch);
      render();
    });

    backdrop.querySelector('#quick-minus-15')?.addEventListener('click', () => {
      const base = parseHHMMToMin(checkOutStr) ?? getLimaNow().minutes;
      checkOutStr = formatMinToClock(base - 15);
      render();
    });

    backdrop.querySelector('#sheet-save')?.addEventListener('click', () => {
      const showTimesNow = needsTimeFields(status);
      const parsedIn = showTimesNow ? parseHHMMToMin(checkInStr) : null;
      const parsedOut = showTimesNow && checkOutStr.trim() ? parseHHMMToMin(checkOutStr) : null;

      if (showTimesNow && parsedIn === null && parsedOut !== null) {
        inInput?.focus();
        return;
      }

      const entry = {
        id: dateKey,
        date: dateKey,
        status,
        checkInMin: showTimesNow ? parsedIn : null,
        checkOutMin: showTimesNow ? parsedOut : null,
        lunchMin: showTimesNow ? lunchMin : 0,
        lunchStartMin: null,
        note: note.trim() ? note.trim().slice(0, 120) : undefined,
        updatedAt: new Date().toISOString(),
        deleted: false
      };

      callbacks.onSave(entry);
      cleanup();
    });

    backdrop.querySelector('#sheet-delete')?.addEventListener('click', () => {
      callbacks.onDelete(dateKey);
      cleanup();
    });
  };

  const onBackdropClick = (e) => {
    if (e.target === backdrop) cleanup();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') cleanup();
  };

  function cleanup() {
    backdrop.removeEventListener('click', onBackdropClick);
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    callbacks.onClose();
  }

  backdrop.addEventListener('click', onBackdropClick);
  window.addEventListener('keydown', onKeyDown);
  render();
  root.appendChild(backdrop);

  return cleanup;
}
