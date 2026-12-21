import { getDefaultStatusForDate, getExpectedDailyMin } from '../../domain/calculator.js';
import { getPeruHolidayName } from '../../domain/peruHolidays.js';
import {
  addDays,
  formatMinToClock,
  formatMinToHHMM,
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

/**
 * Modal ultra-rápido de marcación: solo Fecha + Entrada + Salida (sin refrigerio, nota ni tipo de día).
 */
export function openEntrySheet(root, initialDateKey, entriesMap, settings, callbacks) {
  const todayKey = getLimaNow().dateKey;
  const yesterdayKey = addDays(todayKey, -1);
  let dateKey = initialDateKey;

  const loadForDate = (d) => {
    const existing = entriesMap[d];
    const hasSaved = Boolean(existing && !existing.deleted);
    return {
      hasSaved,
      checkInStr:
        hasSaved && existing.checkInMin !== null ? formatMinToClock(existing.checkInMin) : '08:00',
      checkOutStr:
        hasSaved && existing.checkOutMin !== null ? formatMinToClock(existing.checkOutMin) : ''
    };
  };

  let state = loadForDate(dateKey);

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Registrar marca');

  const computePreview = () => {
    const inMin = parseHHMMToMin(state.checkInStr);
    const outMin = state.checkOutStr.trim() ? parseHHMMToMin(state.checkOutStr) : null;
    if (inMin === null || outMin === null) return null;
    const rawOut = outMin < inMin ? outMin + 1440 : outMin;
    const worked = rawOut - inMin;
    const status = getDefaultStatusForDate(dateKey, settings);
    const expected = status === 'workday' ? getExpectedDailyMin(settings) : 0;
    const delta = worked - expected;
    return { worked, delta };
  };

  const render = () => {
    const holidayName = getPeruHolidayName(dateKey);
    const preview = computePreview();

    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-handle"></div>
        <div class="card-head" style="margin-bottom:2px">
          <div>
            <div class="eyebrow">${escapeAttr(formatShortDateEs(dateKey))}${holidayName ? ` · ${escapeAttr(holidayName)}` : ''}</div>
            <h2 class="section-title" style="font-size:1.08rem">${state.hasSaved ? 'Editar marca' : 'Registrar marca'}</h2>
          </div>
          <button type="button" class="btn-chip" id="sheet-close" aria-label="Cerrar">Cerrar</button>
        </div>

        <div class="field-group">
          <div style="display:flex;gap:6px;align-items:center">
            <button type="button" class="btn-chip ${dateKey === todayKey ? 'active' : ''}" id="pick-today">Hoy</button>
            <button type="button" class="btn-chip ${dateKey === yesterdayKey ? 'active' : ''}" id="pick-yesterday">Ayer</button>
            <input id="sheet-date" class="input-box" type="date" value="${escapeAttr(dateKey)}" style="flex:1;min-height:40px" aria-label="Fecha" />
          </div>
        </div>

        <div class="stat-pair">
          <div class="field-group">
            <label class="field-label" for="sheet-in">Entrada</label>
            <input id="sheet-in" class="input-box" type="time" value="${escapeAttr(state.checkInStr)}" />
          </div>
          <div class="field-group">
            <label class="field-label" for="sheet-out">Salida</label>
            <input id="sheet-out" class="input-box" type="time" value="${escapeAttr(state.checkOutStr)}" />
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px">
          <button type="button" class="btn-chip" id="quick-now-in">Entrada ahora</button>
          <button type="button" class="btn-chip" id="quick-now-out">Salida ahora</button>
          <button type="button" class="btn-chip" id="quick-exact-10">Meta +10h exactas</button>
          <button type="button" class="btn-chip" id="quick-minus-15">Salida −15m</button>
        </div>

        <div class="pill-row" id="sheet-preview-row" style="justify-content:flex-start">
          ${
            preview
              ? `
            <span class="pill">${formatMinToHHMM(preview.worked)} trabajadas</span>
            <span class="pill ${preview.delta >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(preview.delta, true)}</span>
          `
              : `<span class="pill">Meta ${formatMinToHHMM(getExpectedDailyMin(settings))}h</span>`
          }
        </div>

        <div class="action-stack" style="margin-top:2px">
          <button type="button" class="btn-primary" id="sheet-save">
            ${icon('check', 18)}
            <span>Guardar marca</span>
          </button>
          ${
            state.hasSaved
              ? `<button type="button" class="btn-secondary" id="sheet-delete" style="color:var(--accent-red)">
                  ${icon('trash', 16)}
                  <span>Eliminar marca</span>
                 </button>`
              : ''
          }
        </div>
      </div>
    `;

    backdrop.querySelector('#sheet-close')?.addEventListener('click', cleanup);

    const switchDate = (nextDate) => {
      if (!nextDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
      dateKey = nextDate;
      state = loadForDate(dateKey);
      render();
    };

    backdrop.querySelector('#pick-today')?.addEventListener('click', () => switchDate(todayKey));
    backdrop
      .querySelector('#pick-yesterday')
      ?.addEventListener('click', () => switchDate(yesterdayKey));
    backdrop
      .querySelector('#sheet-date')
      ?.addEventListener('change', (e) => switchDate(e.target.value));

    const inInput = backdrop.querySelector('#sheet-in');
    const outInput = backdrop.querySelector('#sheet-out');

    const updatePreviewDom = () => {
      const p = computePreview();
      const row = backdrop.querySelector('#sheet-preview-row');
      if (!row) return;
      row.innerHTML = p
        ? `<span class="pill">${formatMinToHHMM(p.worked)} trabajadas</span><span class="pill ${
            p.delta >= 0 ? 'green' : 'orange'
          }">${formatMinToHHMM(p.delta, true)}</span>`
        : `<span class="pill">Meta ${formatMinToHHMM(getExpectedDailyMin(settings))}h</span>`;
    };

    inInput?.addEventListener('input', () => {
      state.checkInStr = inInput.value;
      updatePreviewDom();
    });
    outInput?.addEventListener('input', () => {
      state.checkOutStr = outInput.value;
      updatePreviewDom();
    });

    backdrop.querySelector('#quick-now-in')?.addEventListener('click', () => {
      state.checkInStr = formatMinToClock(getLimaNow().minutes);
      render();
    });

    backdrop.querySelector('#quick-now-out')?.addEventListener('click', () => {
      state.checkOutStr = formatMinToClock(getLimaNow().minutes);
      render();
    });

    backdrop.querySelector('#quick-exact-10')?.addEventListener('click', () => {
      const inMin = parseHHMMToMin(state.checkInStr) ?? 8 * 60;
      state.checkInStr = formatMinToClock(inMin);
      state.checkOutStr = formatMinToClock(inMin + getExpectedDailyMin(settings));
      render();
    });

    backdrop.querySelector('#quick-minus-15')?.addEventListener('click', () => {
      const base = parseHHMMToMin(state.checkOutStr) ?? getLimaNow().minutes;
      state.checkOutStr = formatMinToClock(base - 15);
      render();
    });

    backdrop.querySelector('#sheet-save')?.addEventListener('click', () => {
      const parsedIn = parseHHMMToMin(state.checkInStr);
      const parsedOut = state.checkOutStr.trim() ? parseHHMMToMin(state.checkOutStr) : null;
      if (parsedIn === null) {
        inInput?.focus();
        return;
      }

      const existing = entriesMap[dateKey];
      const autoStatus =
        existing && !existing.deleted && (existing.status === 'holiday' || existing.status === 'weekend')
          ? existing.status
          : getDefaultStatusForDate(dateKey, settings);

      callbacks.onSave({
        id: dateKey,
        date: dateKey,
        status: autoStatus,
        checkInMin: parsedIn,
        checkOutMin: parsedOut,
        updatedAt: new Date().toISOString(),
        deleted: false
      });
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

/**
 * Mini-modal separado para marcar en 1 toque días especiales de planilla (Vacaciones, Descanso Médico, Día Compensado).
 */
export function openLeaveSheet(root, initialDateKey, onSelectLeave, onClose) {
  let dateKey = initialDateKey;
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Ausencia o licencia');

  const render = () => {
    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-handle"></div>
        <div class="card-head" style="margin-bottom:2px">
          <div>
            <div class="eyebrow">${escapeAttr(formatShortDateEs(dateKey))}</div>
            <h2 class="section-title" style="font-size:1.08rem">Ausencia o licencia</h2>
          </div>
          <button type="button" class="btn-chip" id="leave-close">Cerrar</button>
        </div>

        <div class="field-group">
          <label class="field-label" for="leave-date">Fecha</label>
          <input id="leave-date" class="input-box" type="date" value="${escapeAttr(dateKey)}" />
        </div>

        <div class="action-stack" style="margin-top:2px">
          <button type="button" class="btn-secondary" data-leave="compensated" style="justify-content:space-between;padding:0 16px">
            <span>Día libre compensado</span>
            <span class="pill orange">−10:00 h</span>
          </button>
          <button type="button" class="btn-secondary" data-leave="vacation" style="justify-content:space-between;padding:0 16px">
            <span>Vacaciones</span>
            <span class="pill">1.00 día</span>
          </button>
          <button type="button" class="btn-secondary" data-leave="medical_leave" style="justify-content:space-between;padding:0 16px">
            <span>Descanso Médico</span>
            <span class="pill">1.00 día</span>
          </button>
        </div>
      </div>
    `;

    backdrop.querySelector('#leave-close')?.addEventListener('click', cleanup);
    backdrop.querySelector('#leave-date')?.addEventListener('change', (e) => {
      if (e.target.value) {
        dateKey = e.target.value;
        render();
      }
    });
    backdrop.querySelectorAll('[data-leave]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onSelectLeave(dateKey, btn.dataset.leave);
        cleanup();
      });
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
    onClose();
  }

  backdrop.addEventListener('click', onBackdropClick);
  window.addEventListener('keydown', onKeyDown);
  render();
  root.appendChild(backdrop);

  return cleanup;
}
