import { evaluateDay, evaluateMonthPayroll, evaluateWeek } from '../../domain/calculator.js';
import {
  formatMinToClock,
  formatMinToHHMM,
  formatSecToHHMMSS,
  formatShortDateEs,
  getMonthKey
} from '../../domain/timePeru.js';
import { icon } from '../icons.js';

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

  let heroTitle = '00:00:00';
  let heroClass = '';
  let heroSub = `${formatShortDateEs(todayKey)} · Meta ${formatMinToHHMM(payload.settings.dailyPresenceMin)} h`;

  if (todayEval.isActiveShift) {
    heroTitle = formatSecToHHMMSS(todayEval.activeElapsedSec);
    heroClass = todayEval.isOnLunch ? '' : 'active-shift';
    const exitClock =
      todayEval.targetExitMin !== null ? formatMinToClock(todayEval.targetExitMin) : '--:--';
    heroSub = todayEval.isOnLunch
      ? `En refrigerio (${todayEval.lunchMin + todayEval.liveLunchMin}m) · Meta salida ${exitClock}`
      : `Entrada ${formatMinToClock(todayEval.checkInMin ?? 0)} · Meta salida ${exitClock}`;
  } else if (todayEval.hasEntry && todayEval.isComplete) {
    if (todayEval.status === 'vacation') {
      heroTitle = 'Vacaciones';
      heroSub = `${formatShortDateEs(todayKey)} · Sin deuda horaria`;
    } else if (todayEval.status === 'medical_leave') {
      heroTitle = 'Desc. Médico';
      heroSub = `${formatShortDateEs(todayKey)} · Sin deuda horaria`;
    } else if (todayEval.status === 'compensated') {
      heroTitle = formatMinToHHMM(todayEval.deltaMin, true);
      heroClass = 'negative';
      heroSub = `${formatShortDateEs(todayKey)} · Compensación tomada`;
    } else {
      heroTitle = formatMinToHHMM(todayEval.deltaMin, true);
      heroClass = todayEval.deltaMin >= 0 ? 'positive' : 'negative';
      heroSub = `Hoy ${formatMinToClock(todayEval.checkInMin ?? 0)} → ${formatMinToClock(
        todayEval.checkOutMin ?? 0
      )} · ${formatMinToHHMM(todayEval.netWorkMin)} netas`;
    }
  } else if (todayEval.status === 'holiday') {
    heroTitle = 'Feriado';
    heroSub = `${formatShortDateEs(todayKey)} · ${todayEval.holidayName ?? 'Día no laborable'}`;
  } else if (todayEval.status === 'weekend') {
    heroTitle = 'Descanso';
    heroSub = `${formatShortDateEs(todayKey)} · Fin de semana`;
  }

  const monthPillTone =
    monthProj.monthBalanceMin > 0 ? 'green' : monthProj.monthBalanceMin < 0 ? 'orange' : '';

  const monthPillText =
    monthProj.monthBalanceMin >= 0
      ? `Mes ${formatMinToHHMM(monthProj.monthBalanceMin, true)}`
      : `Faltan ${formatMinToHHMM(Math.abs(monthProj.monthBalanceMin))}`;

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
          <button type="button" class="btn-secondary" id="btn-lunch-toggle">
            ${icon(todayEval.isOnLunch ? 'play' : 'pause', 16)}
            <span>${todayEval.isOnLunch ? 'Reanudar turno' : 'Pausar ref.'}</span>
          </button>
          <button type="button" class="btn-secondary" id="btn-manual-today">
            ${icon('edit', 16)}
            <span>Digitar hora</span>
          </button>
        </div>
      </div>
    `;
  } else if (todayEval.hasEntry && todayEval.isComplete) {
    primaryActionsHtml = `
      <div class="action-stack">
        <button type="button" class="btn-primary" id="btn-manual-today">
          ${icon('edit', 18)}
          <span>Editar marcación</span>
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
            <span>Digitar hora</span>
          </button>
          <button type="button" class="btn-secondary" id="btn-compensate-today">
            ${icon('calendar', 16)}
            <span>Compensar / Lic.</span>
          </button>
        </div>
      </div>
    `;
  }

  const heroCard = document.createElement('section');
  heroCard.className = 'card hero-card';
  heroCard.innerHTML = `
    <span class="eyebrow">Turno de hoy</span>
    <h1 class="hero-value ${heroClass}" id="hero-today-value">${heroTitle}</h1>
    <p class="hero-sub" id="hero-today-sub">${heroSub}</p>
    <div class="pill-row">
      <span class="pill ${monthPillTone}">${monthPillText}</span>
      <span class="pill">${monthProj.ordinaryHoursDecimal.toFixed(2)}h / ${monthProj.workedDaysDecimal.toFixed(2)}d</span>
    </div>

    <div class="bullet-block" style="margin-top:6px">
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

  const lowerGrid = document.createElement('div');
  lowerGrid.className = 'grid-2';

  const payrollCard = document.createElement('section');
  payrollCard.className = 'card card-compact';
  const deficitAlert = monthProj.monthBalanceMin < 0;
  payrollCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Meta 240h / 30d</h2>
      <span class="pill ${deficitAlert ? 'orange' : 'green'}">${deficitAlert ? 'Por recuperar' : 'Asegurada'}</span>
    </div>
    <div class="stat-pair">
      <div class="stat-tile">
        <span class="eyebrow">H. Ordinarias</span>
        <span class="stat-tile-val">${monthProj.ordinaryHoursDecimal.toFixed(2)}</span>
      </div>
      <div class="stat-tile">
        <span class="eyebrow">D. Laborados</span>
        <span class="stat-tile-val">${monthProj.workedDaysDecimal.toFixed(2)}</span>
      </div>
    </div>
    <p class="hero-sub" style="margin-top:10px;text-align:left">
      ${
        deficitAlert
          ? `Recupera ${formatMinToHHMM(Math.abs(monthProj.monthBalanceMin))}: +${monthProj.recoveryPerDayMin}m/día en ${Math.max(1, monthProj.remainingWorkdays)} días hábiles.`
          : `Colchón disponible de ${formatMinToHHMM(monthProj.monthBalanceMin)} para compensar este mes.`
      }
    </p>
  `;

  const weekCard = document.createElement('section');
  weekCard.className = 'card card-compact';
  const weekTargetNet =
    payload.settings.workDays.length *
    (payload.settings.dailyPresenceMin - payload.settings.defaultLunchMin);
  const weekPct = weekTargetNet > 0 ? Math.min(100, (weekSummary.netWorkMin / weekTargetNet) * 100) : 0;
  weekCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Semana actual</h2>
      <span class="pill ${weekSummary.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(weekSummary.deltaMin, true)}</span>
    </div>
    <div class="bullet-block">
      <div class="bullet-meta">
        <span class="bullet-label">Neto semanal</span>
        <span class="bullet-nums">${formatMinToHHMM(weekSummary.netWorkMin)} / ${formatMinToHHMM(weekTargetNet)}</span>
      </div>
      <div class="bullet-track">
        <div class="bullet-safe-zone" style="width:100%"></div>
        <div class="bullet-fill ${weekSummary.deltaMin >= 0 ? 'green' : 'orange'}" style="width:${weekPct}%"></div>
        <div class="bullet-target" style="left:99%"></div>
      </div>
    </div>
    <p class="hero-sub" style="margin-top:10px;text-align:left">
      ${weekSummary.workedDaysCount === 1 ? '1 día marcado' : `${weekSummary.workedDaysCount} días marcados`} · Presencia ${formatMinToHHMM(weekSummary.presenceMin)}
    </p>
  `;

  lowerGrid.appendChild(payrollCard);
  lowerGrid.appendChild(weekCard);
  wrap.appendChild(lowerGrid);

  wrap.querySelector('#btn-clock-in')?.addEventListener('click', actions.onClockInNow);
  wrap.querySelector('#btn-clock-out')?.addEventListener('click', actions.onClockOutNow);
  wrap.querySelector('#btn-lunch-toggle')?.addEventListener('click', actions.onToggleLunchPause);
  wrap
    .querySelector('#btn-manual-today')
    ?.addEventListener('click', () => actions.onOpenManualSheet(todayKey));
  wrap
    .querySelector('#btn-compensate-today')
    ?.addEventListener('click', actions.onQuickCompensateToday);
  wrap
    .querySelector('#btn-minus-15')
    ?.addEventListener('click', actions.onAdjustClockOutMinus15);

  return wrap;
}
