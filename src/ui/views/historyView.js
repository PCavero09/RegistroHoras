import { evaluateDay, evaluateMonthPayroll } from '../../domain/calculator.js';
import {
  formatMinToClock,
  formatMinToHHMM,
  formatMonthLabel,
  formatShortDateEs,
  getMonthKey,
  getWeekRangeMondayToSunday,
  shiftMonthKey
} from '../../domain/timePeru.js';
import { icon } from '../icons.js';

const STATUS_NAMES = {
  workday: 'Laboral',
  holiday: 'Feriado',
  compensated: 'Compensado',
  vacation: 'Vacaciones',
  medical_leave: 'Desc. médico',
  weekend: 'Descanso'
};

export function renderHistoryView(payload, selectedMonthKey, filter, nowLima, actions) {
  const wrap = document.createElement('div');
  wrap.className = 'main-stage';

  const proj = evaluateMonthPayroll(selectedMonthKey, payload.entries, payload.settings, nowLima);

  const monthEntries = Object.values(payload.entries)
    .filter((e) => !e.deleted && getMonthKey(e.date) === selectedMonthKey)
    .map((e) => ({ entry: e, evalDay: evaluateDay(e.date, e, payload.settings, nowLima) }))
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));

  const filtered = monthEntries.filter(({ evalDay }) => {
    if (filter === 'extra') return evalDay.isComplete && evalDay.deltaMin > 0;
    if (filter === 'deficit') return evalDay.isComplete && evalDay.deltaMin < 0;
    if (filter === 'leave')
      return (
        evalDay.status === 'vacation' ||
        evalDay.status === 'medical_leave' ||
        evalDay.status === 'compensated' ||
        evalDay.status === 'holiday'
      );
    return true;
  });

  const hero = document.createElement('section');
  hero.className = 'card hero-card';
  hero.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px">
      <button type="button" class="btn-chip" id="hist-prev" aria-label="Mes anterior">${icon('chevronLeft', 16)}</button>
      <span class="eyebrow">${formatMonthLabel(selectedMonthKey)}</span>
      <button type="button" class="btn-chip" id="hist-next" aria-label="Mes siguiente">${icon('chevronRight', 16)}</button>
    </div>
    <h1 class="hero-value">${formatMinToHHMM(proj.workedMin)}</h1>
    <p class="hero-sub">Total mes</p>
    <div class="pill-row">
      <span class="pill">${proj.loggedWorkdays === 1 ? '1 día' : `${proj.loggedWorkdays} días`}</span>
      <span class="pill ${proj.monthBalanceMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(proj.monthBalanceMin, true)}</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%;margin-top:4px">
      <button type="button" class="btn-secondary" id="hist-add">
        ${icon('plus', 15)}
        <span>Agregar</span>
      </button>
      <button type="button" class="btn-secondary" id="hist-copy">
        ${icon('check', 15)}
        <span>Copiar</span>
      </button>
      <button type="button" class="btn-secondary" id="hist-csv">
        ${icon('download', 15)}
        <span>CSV</span>
      </button>
    </div>
  `;
  wrap.appendChild(hero);

  if (proj.unloggedPastWorkdays.length > 0) {
    const firstMissing =
      proj.unloggedPastWorkdays[proj.unloggedPastWorkdays.length - 1] ?? proj.unloggedPastWorkdays[0];
    const gapCount = proj.unloggedPastWorkdays.length;
    const gapCard = document.createElement('section');
    gapCard.className = 'card card-compact';
    gapCard.innerHTML = `
      <div class="card-head" style="margin-bottom:0">
        <div>
          <h2 class="section-title">${gapCount === 1 ? '1 día pendiente' : `${gapCount} días pendientes`}</h2>
          <p class="hero-sub" style="text-align:left">Completa tus marcas</p>
        </div>
        <button type="button" class="btn-chip active" id="hist-fill-gap">Completar</button>
      </div>
    `;
    gapCard
      .querySelector('#hist-fill-gap')
      ?.addEventListener('click', () => actions.onEditDate(firstMissing));
    wrap.appendChild(gapCard);
  }

  const filterRow = document.createElement('div');
  filterRow.style.display = 'flex';
  filterRow.style.flexWrap = 'wrap';
  filterRow.style.gap = '8px';
  const filters = [
    { id: 'all', label: 'Todos' },
    { id: 'extra', label: 'Extra +' },
    { id: 'deficit', label: 'Déficit −' },
    { id: 'leave', label: 'Licencias' }
  ];
  filterRow.innerHTML = filters
    .map(
      (f) =>
        `<button type="button" class="btn-chip ${filter === f.id ? 'active' : ''}" data-filter="${f.id}">${f.label}</button>`
    )
    .join('');
  filterRow.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => actions.onChangeFilter(btn.dataset.filter));
  });
  wrap.appendChild(filterRow);

  if (filtered.length === 0) {
    const empty = document.createElement('section');
    empty.className = 'card hero-card';
    empty.innerHTML = `
      <span class="eyebrow">Sin marcas</span>
      <p class="hero-sub">No hay registros en este mes.</p>
      <button type="button" class="btn-secondary" id="hist-empty-add" style="width:auto;padding:0 18px">
        ${icon('plus', 16)}
        <span>Agregar</span>
      </button>
    `;
    empty
      .querySelector('#hist-empty-add')
      ?.addEventListener('click', () => actions.onEditDate(nowLima.dateKey));
    wrap.appendChild(empty);
  } else {
    // Agrupar registros por semana (Lunes a Domingo)
    const weekGroups = [];
    const groupMap = new Map();
    for (const item of filtered) {
      const range = getWeekRangeMondayToSunday(item.entry.date);
      let grp = groupMap.get(range.start);
      if (!grp) {
        grp = { start: range.start, end: range.end, items: [], deltaSum: 0 };
        groupMap.set(range.start, grp);
        weekGroups.push(grp);
      }
      grp.items.push(item);
      if (item.evalDay.isComplete) grp.deltaSum += item.evalDay.deltaMin;
    }

    for (const grp of weekGroups) {
      const header = document.createElement('div');
      header.className = 'group-header';
      header.innerHTML = `
        <span class="eyebrow">${formatShortDateEs(grp.start)} – ${formatShortDateEs(grp.end)}</span>
        <span class="pill ${grp.deltaSum > 0 ? 'green' : grp.deltaSum < 0 ? 'orange' : ''}">${formatMinToHHMM(grp.deltaSum, true)}</span>
      `;
      wrap.appendChild(header);

      const list = document.createElement('div');
      list.className = 'ios-list';
      list.innerHTML = grp.items
        .map(({ entry, evalDay }) => {
          const timeRange =
            evalDay.checkInMin !== null && evalDay.checkOutMin !== null
              ? `${formatMinToClock(evalDay.checkInMin)} → ${formatMinToClock(evalDay.checkOutMin)} · ${formatMinToHHMM(evalDay.workedMin)}`
              : evalDay.isActiveShift
                ? `Entrada ${formatMinToClock(evalDay.checkInMin ?? 0)}`
                : STATUS_NAMES[evalDay.status];

          const badgeClass = evalDay.isActiveShift
            ? 'blue'
            : evalDay.deltaMin > 0
              ? 'green'
              : evalDay.deltaMin < 0
                ? 'orange'
                : '';

          const badgeText = evalDay.isActiveShift
            ? 'En turno'
            : evStatusLabel(evalDay);

          return `
            <button type="button" class="ios-row" data-edit-date="${entry.date}">
              <div class="ios-row-main">
                <span class="ios-row-title">${formatShortDateEs(entry.date)}</span>
                <span class="ios-row-sub">${timeRange}</span>
              </div>
              <div class="ios-row-end">
                <span class="pill ${badgeClass}">${badgeText}</span>
              </div>
            </button>
          `;
        })
        .join('');

      list.querySelectorAll('[data-edit-date]').forEach((row) => {
        row.addEventListener('click', () => {
          const d = row.dataset.editDate;
          if (d) actions.onEditDate(d);
        });
      });
      wrap.appendChild(list);
    }
  }

  hero.querySelector('#hist-prev')?.addEventListener('click', () =>
    actions.onChangeMonth(shiftMonthKey(selectedMonthKey, -1))
  );
  hero.querySelector('#hist-next')?.addEventListener('click', () =>
    actions.onChangeMonth(shiftMonthKey(selectedMonthKey, 1))
  );
  hero.querySelector('#hist-add')?.addEventListener('click', () =>
    actions.onEditDate(nowLima.dateKey)
  );
  hero.querySelector('#hist-copy')?.addEventListener('click', () =>
    actions.onCopySummary(selectedMonthKey)
  );
  hero.querySelector('#hist-csv')?.addEventListener('click', () =>
    actions.onExportCsv(selectedMonthKey)
  );

  return wrap;
}

function evStatusLabel(evalDay) {
  if (evalDay.status === 'vacation' || evalDay.status === 'medical_leave') {
    return STATUS_NAMES[evalDay.status];
  }
  return formatMinToHHMM(evalDay.deltaMin, true);
}
