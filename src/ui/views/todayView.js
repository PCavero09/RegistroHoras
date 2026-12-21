import {
  evaluateDay,
  evaluateMonthPayroll,
  evaluateWeek,
  getExpectedDailyMin
} from '../../domain/calculator.js';
import {
  addDays,
  formatMinToClock,
  formatMinToHHMM,
  formatShortDateEs,
  formatWeekdayShort,
  getMonthKey,
  getWeekRangeMondayToSunday,
  parseDateKey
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

export function renderTodayView(payload, nowLima, actions) {
  const wrap = document.createElement('div');
  wrap.className = 'main-stage';

  const todayKey = nowLima.dateKey;
  const todayEval = evaluateDay(todayKey, payload.entries[todayKey], payload.settings, nowLima);
  const weekSummary = evaluateWeek(todayKey, payload.entries, payload.settings, nowLima);
  const monthProj = evaluateMonthPayroll(
    getMonthKey(todayKey),
    payload.entries,
    payload.settings,
    nowLima
  );

  const expectedDayMin = getExpectedDailyMin(payload.settings);
  const isPeru240 = payload.settings.payrollMode !== 'bank';

  let heroTitle = 'Sin marca';
  let heroClass = '';
  let heroSub = `Meta ${formatMinToHHMM(expectedDayMin)}`;

  const checkInText =
    todayEval.checkInMin !== null ? formatMinToClock(todayEval.checkInMin) : '--:--';
  const checkOutText =
    todayEval.checkOutMin !== null ? formatMinToClock(todayEval.checkOutMin) : '--:--';
  const targetExitText =
    todayEval.targetExitMin !== null ? formatMinToClock(todayEval.targetExitMin) : null;

  if (todayEval.isActiveShift) {
    heroTitle = 'En turno';
    heroClass = 'active-shift';
    heroSub = `Meta ${targetExitText ?? '--:--'} · ${formatMinToHHMM(todayEval.workedMin)} h`;
  } else if (todayEval.hasEntry && todayEval.isComplete) {
    if (todayEval.status === 'vacation') {
      heroTitle = 'Vacaciones';
      heroSub = 'Día libre';
    } else if (todayEval.status === 'medical_leave') {
      heroTitle = 'Desc. médico';
      heroSub = 'Licencia';
    } else if (todayEval.status === 'compensated') {
      heroTitle = formatMinToHHMM(todayEval.deltaMin, true);
      heroClass = 'negative';
      heroSub = 'Compensado';
    } else {
      heroTitle = formatMinToHHMM(todayEval.deltaMin, true);
      heroClass = todayEval.deltaMin >= 0 ? 'positive' : 'negative';
      heroSub = `${formatMinToHHMM(todayEval.workedMin)} h`;
    }
  } else if (todayEval.status === 'holiday') {
    heroTitle = 'Feriado';
    heroSub = todayEval.holidayName ?? 'No laboral';
  } else if (todayEval.status === 'weekend') {
    heroTitle = 'Descanso';
    heroSub = 'Fin de semana';
  }

  const monthPillTone =
    monthProj.monthBalanceMin > 0 ? 'green' : monthProj.monthBalanceMin < 0 ? 'orange' : '';
  const monthPillText =
    monthProj.monthBalanceMin >= 0
      ? `Saldo ${formatMinToHHMM(monthProj.monthBalanceMin, true)}`
      : `Déficit ${formatMinToHHMM(Math.abs(monthProj.monthBalanceMin))}`;

  const progressPct = Math.min(115, Math.max(0, todayEval.activeProgressPct));
  const fillPct = Math.min(100, (progressPct / 115) * 100);
  const targetLeftPct = (100 / 115) * 100;
  const fillTone =
    todayEval.isActiveShift && todayEval.workedMin >= expectedDayMin
      ? 'green'
      : todayEval.isActiveShift
        ? 'blue'
        : todayEval.deltaMin >= 0 && todayEval.isComplete && todayEval.workedMin > 0
          ? 'green'
          : todayEval.deltaMin < 0
            ? 'orange'
            : '';

  let primaryActionsHtml = '';
  if (todayEval.isActiveShift) {
    primaryActionsHtml = `
      <div class="action-stack">
        <button type="button" class="btn-primary blue" id="btn-clock-out">
          ${icon('stop', 18)}
          <span>Marcar salida</span>
        </button>
        <div class="btn-row">
          <button type="button" class="btn-secondary" id="btn-manual-today">
            ${icon('edit', 16)}
            <span>Ingresar</span>
          </button>
          <button type="button" class="btn-secondary" id="btn-leave-today">
            ${icon('calendar', 16)}
            <span>Licencia</span>
          </button>
        </div>
      </div>
    `;
  } else if (todayEval.hasEntry && todayEval.isComplete) {
    primaryActionsHtml = `
      <div class="action-stack">
        <button type="button" class="btn-primary" id="btn-manual-today">
          ${icon('edit', 18)}
          <span>Editar</span>
        </button>
        ${
          todayEval.checkOutMin !== null
            ? `<div class="btn-row">
                <button type="button" class="btn-secondary" id="btn-minus-15">
                  ${icon('clock', 16)}
                  <span>Salida −15m</span>
                </button>
                <button type="button" class="btn-secondary" id="btn-leave-today">
                  ${icon('calendar', 16)}
                  <span>Licencia</span>
                </button>
               </div>`
            : ''
        }
      </div>
    `;
  } else {
    primaryActionsHtml = `
      <div class="action-stack">
        <button type="button" class="btn-primary" id="btn-clock-in">
          ${icon('play', 18)}
          <span>Marcar entrada</span>
        </button>
        <div class="btn-row">
          <button type="button" class="btn-secondary" id="btn-manual-today">
            ${icon('edit', 16)}
            <span>Ingresar</span>
          </button>
          <button type="button" class="btn-secondary" id="btn-leave-today">
            ${icon('calendar', 16)}
            <span>Licencia</span>
          </button>
        </div>
      </div>
    `;
  }

  const heroCard = document.createElement('section');
  heroCard.className = 'card hero-card';
  heroCard.innerHTML = `
    <span class="eyebrow">${formatShortDateEs(todayKey)}</span>
    <h1 class="hero-value ${heroClass}" id="hero-today-value">${heroTitle}</h1>
    <p class="hero-sub" id="hero-today-sub">${heroSub}</p>

    <div class="punch-pair">
      <button type="button" class="punch-tile" id="tile-in" aria-label="Entrada">
        <span class="eyebrow">Entrada</span>
        <span class="punch-time ${todayEval.checkInMin === null ? 'muted' : ''}">${checkInText}</span>
      </button>
      <button type="button" class="punch-tile" id="tile-out" aria-label="Salida">
        <span class="eyebrow">${todayEval.isActiveShift && targetExitText ? `Meta ${targetExitText}` : 'Salida'}</span>
        <span class="punch-time ${todayEval.checkOutMin === null ? (todayEval.isActiveShift ? 'blue' : 'muted') : ''}">${checkOutText}</span>
      </button>
    </div>

    <div class="pill-row">
      <span class="pill ${monthPillTone}">${monthPillText}</span>
      ${
        isPeru240
          ? `<span class="pill">${monthProj.ordinaryHoursDecimal.toFixed(2)}h · ${monthProj.workedDaysDecimal.toFixed(2)}d</span>`
          : `<span class="pill">${monthProj.loggedWorkdays === 1 ? '1 día' : `${monthProj.loggedWorkdays} días`}</span>`
      }
    </div>

    <div class="bullet-block" style="margin-top:2px">
      <div class="bullet-meta">
        <span class="bullet-label">Jornada ${formatMinToHHMM(expectedDayMin)}</span>
        <span class="bullet-nums" id="hero-today-progress">${formatMinToHHMM(todayEval.workedMin)} · ${Math.round(todayEval.activeProgressPct)}%</span>
      </div>
      <div class="bullet-track" aria-hidden="true">
        <div class="bullet-safe-zone" style="width:${targetLeftPct}%"></div>
        <div class="bullet-fill ${fillTone}" id="hero-today-fill" style="width:${fillPct}%"></div>
        <div class="bullet-target" style="left:${targetLeftPct}%"></div>
      </div>
    </div>

    ${primaryActionsHtml}
  `;
  wrap.appendChild(heroCard);

  // Tira semanal interactiva (L..D)
  const { start: weekStart } = getWeekRangeMondayToSunday(todayKey);
  const weekStripHtml = Array.from({ length: 7 }, (_, idx) => {
    const dk = addDays(weekStart, idx);
    const ev = evaluateDay(dk, payload.entries[dk], payload.settings, nowLima);
    const { day } = parseDateKey(dk);
    const letter = formatWeekdayShort(dk).slice(0, 1);
    const stateCls = ev.isActiveShift
      ? 'live'
      : ev.hasEntry && ev.isComplete
        ? ev.deltaMin >= 0
          ? 'ok'
          : 'warn'
        : '';
    const isTodayCls = dk === todayKey ? 'today' : '';
    return `
      <button type="button" class="week-day-pill ${stateCls} ${isTodayCls}" data-week-date="${dk}" aria-label="${formatShortDateEs(dk)}">
        <span>${letter}${day}</span>
        ${ev.hasEntry ? '<span class="week-day-dot"></span>' : ''}
      </button>
    `;
  }).join('');

  const deficitAlert = monthProj.monthBalanceMin < 0;
  const weekTarget = payload.settings.workDays.length * expectedDayMin;

  const summaryCard = document.createElement('section');
  summaryCard.className = 'card card-compact';
  summaryCard.innerHTML = `
    <div class="week-strip" style="margin-bottom:12px">${weekStripHtml}</div>
    <div class="stat-pair">
      <div class="stat-tile">
        <span class="eyebrow">${isPeru240 ? 'Planilla' : 'Banco'}</span>
        <span class="stat-tile-val" style="font-size:1.12rem">${
          isPeru240
            ? `${monthProj.ordinaryHoursDecimal.toFixed(2)}h · ${monthProj.workedDaysDecimal.toFixed(2)}d`
            : formatMinToHHMM(monthProj.monthBalanceMin, true)
        }</span>
        <span class="ios-row-sub">${
          deficitAlert
            ? `+${monthProj.recoveryPerDayMin}m/día · ${Math.max(1, monthProj.remainingWorkdays)}d`
            : 'Al día'
        }</span>
      </div>
      <div class="stat-tile">
        <span class="eyebrow">Semana</span>
        <span class="stat-tile-val" style="font-size:1.12rem">${formatMinToHHMM(weekSummary.workedMin)} / ${formatMinToHHMM(weekTarget)}</span>
        <span class="ios-row-sub">${formatMinToHHMM(weekSummary.deltaMin, true)} · ${
          weekSummary.workedDaysCount === 1 ? '1 día' : `${weekSummary.workedDaysCount} días`
        }</span>
      </div>
    </div>
  `;
  wrap.appendChild(summaryCard);

  const recentEntries = Object.values(payload.entries)
    .filter((e) => !e.deleted)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const recentSection = document.createElement('section');
  recentSection.className = 'card card-compact';
  recentSection.innerHTML = `
    <div class="card-head" style="margin-bottom:10px">
      <h2 class="section-title">Recientes</h2>
      <button type="button" class="link-btn" id="btn-go-history">
        <span>Historial</span>
        ${icon('chevronRight', 15)}
      </button>
    </div>
    ${
      recentEntries.length === 0
        ? `
      <div class="stat-tile" style="align-items:center;text-align:center;padding:16px">
        <span class="ios-row-sub">Sin marcas</span>
        <button type="button" class="btn-chip" id="btn-add-past-day" style="margin-top:6px">
          ${icon('plus', 15)}
          <span>Agregar</span>
        </button>
      </div>
    `
        : `
      <div class="ios-list">
        ${recentEntries
          .map((entry) => {
            const ev = evaluateDay(entry.date, entry, payload.settings, nowLima);
            const range =
              ev.checkInMin !== null && ev.checkOutMin !== null
                ? `${formatMinToClock(ev.checkInMin)} → ${formatMinToClock(ev.checkOutMin)} · ${formatMinToHHMM(ev.workedMin)}`
                : ev.isActiveShift
                  ? `Entrada ${formatMinToClock(ev.checkInMin ?? 0)}`
                  : STATUS_NAMES[ev.status];

            const pillCls = ev.isActiveShift
              ? 'blue'
              : ev.deltaMin > 0
                ? 'green'
                : ev.deltaMin < 0
                  ? 'orange'
                  : '';
            const pillTxt = ev.isActiveShift
              ? 'En turno'
              : ev.status === 'vacation' || ev.status === 'medical_leave'
                ? STATUS_NAMES[ev.status]
                : formatMinToHHMM(ev.deltaMin, true);

            return `
              <button type="button" class="ios-row" data-recent-date="${entry.date}">
                <div class="ios-row-main">
                  <span class="ios-row-title">${formatShortDateEs(entry.date)}</span>
                  <span class="ios-row-sub">${range}</span>
                </div>
                <div class="ios-row-end">
                  <span class="pill ${pillCls}">${pillTxt}</span>
                </div>
              </button>
            `;
          })
          .join('')}
      </div>
    `
    }
  `;
  wrap.appendChild(recentSection);

  heroCard.querySelector('#tile-in')?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  heroCard.querySelector('#tile-out')?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  heroCard.querySelector('#btn-clock-in')?.addEventListener('click', actions.onClockInNow);
  heroCard.querySelector('#btn-clock-out')?.addEventListener('click', actions.onClockOutNow);
  heroCard
    .querySelector('#btn-manual-today')
    ?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  heroCard.querySelector('#btn-leave-today')?.addEventListener('click', actions.onOpenLeaveSheet);
  heroCard
    .querySelector('#btn-minus-15')
    ?.addEventListener('click', actions.onAdjustClockOutMinus15);

  summaryCard.querySelectorAll('[data-week-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = btn.dataset.weekDate;
      if (d) actions.onOpenManualSheet(d);
    });
  });

  recentSection.querySelector('#btn-go-history')?.addEventListener('click', actions.onOpenHistoryTab);
  recentSection
    .querySelector('#btn-add-past-day')
    ?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  recentSection.querySelectorAll('[data-recent-date]').forEach((row) => {
    row.addEventListener('click', () => {
      const d = row.dataset.recentDate;
      if (d) actions.onOpenManualSheet(d);
    });
  });

  return wrap;
}
