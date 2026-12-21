import { evaluateDay, evaluateMonthPayroll, evaluateWeek } from '../../domain/calculator.js';
import {
  formatMinToClock,
  formatMinToHHMM,
  formatShortDateEs,
  getMonthKey
} from '../../domain/timePeru.js';
import { icon } from '../icons.js';

const STATUS_NAMES = {
  workday: 'Laboral',
  holiday: 'Feriado',
  compensated: 'Compensado',
  vacation: 'Vacaciones',
  medical_leave: 'Desc. Médico',
  weekend: 'Fin de sem.'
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

  // Hero status (sin contador de segundos; enfocado en Entrada / Salida y balance)
  let heroTitle = 'Sin marca';
  let heroClass = '';
  let heroSub = `Jornada ${formatMinToHHMM(payload.settings.dailyPresenceMin)}h · Refrigerio ${payload.settings.defaultLunchMin}m`;

  const checkInText =
    todayEval.checkInMin !== null ? formatMinToClock(todayEval.checkInMin) : '--:--';
  const checkOutText =
    todayEval.checkOutMin !== null ? formatMinToClock(todayEval.checkOutMin) : '--:--';
  const targetExitText =
    todayEval.targetExitMin !== null ? formatMinToClock(todayEval.targetExitMin) : null;

  if (todayEval.isActiveShift) {
    heroTitle = 'En turno';
    heroClass = 'active-shift';
    heroSub = todayEval.isOnLunch
      ? `Refrigerio en curso · Salida meta ${targetExitText ?? '--:--'}`
      : `Salida meta ${targetExitText ?? '--:--'} (${formatMinToHHMM(todayEval.presenceMin)} transcurridas)`;
  } else if (todayEval.hasEntry && todayEval.isComplete) {
    if (todayEval.status === 'vacation') {
      heroTitle = 'Vacaciones';
      heroSub = 'Día libre sin deuda horaria';
    } else if (todayEval.status === 'medical_leave') {
      heroTitle = 'Desc. Médico';
      heroSub = 'Licencia sin deuda horaria';
    } else if (todayEval.status === 'compensated') {
      heroTitle = formatMinToHHMM(todayEval.deltaMin, true);
      heroClass = 'negative';
      heroSub = 'Día tomado por compensación';
    } else {
      heroTitle = formatMinToHHMM(todayEval.deltaMin, true);
      heroClass = todayEval.deltaMin >= 0 ? 'positive' : 'negative';
      heroSub = `${formatMinToHHMM(todayEval.netWorkMin)} netas · Ref. ${todayEval.lunchMin}m`;
    }
  } else if (todayEval.status === 'holiday') {
    heroTitle = 'Feriado';
    heroSub = todayEval.holidayName ?? 'Día no laborable';
  } else if (todayEval.status === 'weekend') {
    heroTitle = 'Descanso';
    heroSub = 'Fin de semana';
  }

  const monthPillTone =
    monthProj.monthBalanceMin > 0 ? 'green' : monthProj.monthBalanceMin < 0 ? 'orange' : '';
  const monthPillText =
    monthProj.monthBalanceMin >= 0
      ? `Mes ${formatMinToHHMM(monthProj.monthBalanceMin, true)}`
      : `Debes ${formatMinToHHMM(Math.abs(monthProj.monthBalanceMin))}`;

  const progressPct = Math.min(115, Math.max(0, todayEval.activeProgressPct));
  const fillPct = Math.min(100, (progressPct / 115) * 100);
  const targetLeftPct = (100 / 115) * 100;
  const fillTone =
    todayEval.isActiveShift && todayEval.presenceMin >= payload.settings.dailyPresenceMin
      ? 'green'
      : todayEval.isActiveShift
        ? 'blue'
        : todayEval.deltaMin >= 0 && todayEval.isComplete && todayEval.presenceMin > 0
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
          <span>Marcar Salida</span>
        </button>
        <div class="btn-row">
          <button type="button" class="btn-secondary" id="btn-manual-today">
            ${icon('edit', 16)}
            <span>Digitar hora</span>
          </button>
          <button type="button" class="btn-secondary" id="btn-lunch-toggle">
            ${icon(todayEval.isOnLunch ? 'play' : 'pause', 16)}
            <span>${todayEval.isOnLunch ? 'Reanudar' : 'Pausar ref.'}</span>
          </button>
        </div>
      </div>
    `;
  } else if (todayEval.hasEntry && todayEval.isComplete) {
    primaryActionsHtml = `
      <div class="action-stack">
        <button type="button" class="btn-primary" id="btn-manual-today">
          ${icon('edit', 18)}
          <span>Editar marcas de hoy</span>
        </button>
        ${
          todayEval.checkOutMin !== null
            ? `<div class="btn-row">
                <button type="button" class="btn-secondary" id="btn-minus-15">
                  ${icon('clock', 16)}
                  <span>Salida −15m</span>
                </button>
                <button type="button" class="btn-secondary" id="btn-compensate-today">
                  ${icon('calendar', 16)}
                  <span>Ausencia / Lic.</span>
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
          <span>Marcar Entrada</span>
        </button>
        <div class="btn-row">
          <button type="button" class="btn-secondary" id="btn-manual-today">
            ${icon('edit', 16)}
            <span>Digitar horas</span>
          </button>
          <button type="button" class="btn-secondary" id="btn-compensate-today">
            ${icon('calendar', 16)}
            <span>Ausencia / Lic.</span>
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
      <button type="button" class="punch-tile" id="tile-in" aria-label="Editar hora de entrada">
        <span class="eyebrow">Entrada</span>
        <span class="punch-time ${todayEval.checkInMin === null ? 'muted' : ''}">${checkInText}</span>
      </button>
      <button type="button" class="punch-tile" id="tile-out" aria-label="Editar hora de salida">
        <span class="eyebrow">${todayEval.isActiveShift && targetExitText ? `Meta ${targetExitText}` : 'Salida'}</span>
        <span class="punch-time ${todayEval.checkOutMin === null ? (todayEval.isActiveShift ? 'blue' : 'muted') : ''}">${checkOutText}</span>
      </button>
    </div>

    <div class="pill-row">
      <span class="pill ${monthPillTone}">${monthPillText}</span>
      <span class="pill">${monthProj.ordinaryHoursDecimal.toFixed(2)}h · ${monthProj.workedDaysDecimal.toFixed(2)}d</span>
    </div>

    <div class="bullet-block" style="margin-top:2px">
      <div class="bullet-meta">
        <span class="bullet-label">Jornada ${formatMinToHHMM(payload.settings.dailyPresenceMin)}h</span>
        <span class="bullet-nums" id="hero-today-progress">${formatMinToHHMM(todayEval.presenceMin)} · ${Math.round(todayEval.activeProgressPct)}%</span>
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

  // Compact Status Strip (240h/30d + Semana)
  const deficitAlert = monthProj.monthBalanceMin < 0;
  const weekTargetNet =
    payload.settings.workDays.length *
    (payload.settings.dailyPresenceMin - payload.settings.defaultLunchMin);

  const summaryCard = document.createElement('section');
  summaryCard.className = 'card card-compact';
  summaryCard.innerHTML = `
    <div class="stat-pair">
      <div class="stat-tile">
        <span class="eyebrow">Planilla mes</span>
        <span class="stat-tile-val" style="font-size:1.12rem">${monthProj.ordinaryHoursDecimal.toFixed(2)}h · ${monthProj.workedDaysDecimal.toFixed(2)}d</span>
        <span class="ios-row-sub">${
          deficitAlert
            ? `+${monthProj.recoveryPerDayMin}m/día (${Math.max(1, monthProj.remainingWorkdays)}d)`
            : 'Meta 240h asegurada'
        }</span>
      </div>
      <div class="stat-tile">
        <span class="eyebrow">Semana actual</span>
        <span class="stat-tile-val" style="font-size:1.12rem">${formatMinToHHMM(weekSummary.netWorkMin)} / ${formatMinToHHMM(weekTargetNet)}</span>
        <span class="ios-row-sub">${formatMinToHHMM(weekSummary.deltaMin, true)} · ${
          weekSummary.workedDaysCount === 1 ? '1 día' : `${weekSummary.workedDaysCount} días`
        }</span>
      </div>
    </div>
  `;
  wrap.appendChild(summaryCard);

  // Marcas Recientes (Historial visible directamente en Hoy)
  const recentEntries = Object.values(payload.entries)
    .filter((e) => !e.deleted)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const recentSection = document.createElement('section');
  recentSection.className = 'card card-compact';
  recentSection.innerHTML = `
    <div class="card-head" style="margin-bottom:10px">
      <h2 class="section-title">Marcas recientes</h2>
      <button type="button" class="link-btn" id="btn-go-history">
        <span>Ver historial</span>
        ${icon('chevronRight', 15)}
      </button>
    </div>
    ${
      recentEntries.length === 0
        ? `
      <div class="stat-tile" style="align-items:center;text-align:center;padding:16px">
        <span class="ios-row-sub">Aún no tienes marcas registradas</span>
        <button type="button" class="btn-chip" id="btn-add-past-day" style="margin-top:6px">
          ${icon('plus', 15)}
          <span>Registrar día pasado</span>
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
                ? `${formatMinToClock(ev.checkInMin)} → ${formatMinToClock(ev.checkOutMin)} · ${formatMinToHHMM(ev.netWorkMin)} netas`
                : ev.isActiveShift
                  ? `Entrada ${formatMinToClock(ev.checkInMin ?? 0)} · Salida pendiente`
                  : STATUS_NAMES[ev.status];

            const pillCls = ev.isActiveShift
              ? 'blue'
              : ev.deltaMin > 0
                ? 'green'
                : ev.deltaMin < 0
                  ? 'orange'
                  : '';
            const pillTxt = ev.isActiveShift
              ? 'Activo'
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

  // Event wiring
  heroCard.querySelector('#tile-in')?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  heroCard.querySelector('#tile-out')?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  heroCard.querySelector('#btn-clock-in')?.addEventListener('click', actions.onClockInNow);
  heroCard.querySelector('#btn-clock-out')?.addEventListener('click', actions.onClockOutNow);
  heroCard.querySelector('#btn-lunch-toggle')?.addEventListener('click', actions.onToggleLunchPause);
  heroCard
    .querySelector('#btn-manual-today')
    ?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  heroCard
    .querySelector('#btn-compensate-today')
    ?.addEventListener('click', actions.onQuickCompensateToday);
  heroCard
    .querySelector('#btn-minus-15')
    ?.addEventListener('click', actions.onAdjustClockOutMinus15);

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
