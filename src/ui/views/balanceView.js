import {
  buildHeatmap28Days,
  buildPulse14Days,
  evaluateMonthPayroll,
  evaluateWeek
} from '../../domain/calculator.js';
import {
  formatMinToHHMM,
  formatMonthLabel,
  formatShortDateEs,
  shiftMonthKey
} from '../../domain/timePeru.js';
import { animateNumberElement } from '../animateNumber.js';
import { icon } from '../icons.js';

export function renderBalanceView(payload, selectedMonthKey, nowLima, onChangeMonth) {
  const wrap = document.createElement('div');
  wrap.className = 'main-stage';

  const proj = evaluateMonthPayroll(selectedMonthKey, payload.entries, payload.settings, nowLima);
  const week = evaluateWeek(nowLima.dateKey, payload.entries, payload.settings, nowLima);
  const pulse = buildPulse14Days(nowLima.dateKey, payload.entries, payload.settings, nowLima);
  const heatmap = buildHeatmap28Days(nowLima.dateKey, payload.entries, payload.settings, nowLima);

  const isPositive = proj.monthBalanceMin >= 0;
  const heroTone = proj.monthBalanceMin > 0 ? 'positive' : proj.monthBalanceMin < 0 ? 'negative' : '';

  const hero = document.createElement('section');
  hero.className = 'card hero-card';
  hero.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px">
      <button type="button" class="btn-chip" id="bal-prev" aria-label="Mes anterior">${icon('chevronLeft', 16)}</button>
      <span class="eyebrow">${formatMonthLabel(selectedMonthKey)}</span>
      <button type="button" class="btn-chip" id="bal-next" aria-label="Mes siguiente">${icon('chevronRight', 16)}</button>
    </div>
    <h1 class="hero-value ${heroTone}" id="bal-hero-num">${formatMinToHHMM(proj.monthBalanceMin, true)}</h1>
    <p class="hero-sub">
      ${
        isPositive
          ? 'Saldo mensual al día · Listo para compensar o cerrar en 240h'
          : `Déficit mensual · +${proj.recoveryPerDayMin}m/día sugeridos para cerrar en 00:00`
      }
    </p>
    <div class="pill-row">
      <span class="pill ${isPositive ? 'green' : 'orange'}" id="bal-ord-pill">${proj.ordinaryHoursDecimal.toFixed(2)} H. Ord.</span>
      <span class="pill" id="bal-days-pill">${proj.workedDaysDecimal.toFixed(2)} D. Lab.</span>
    </div>
  `;
  wrap.appendChild(hero);

  const ordPill = hero.querySelector('#bal-ord-pill');
  animateNumberElement(ordPill, 0, proj.ordinaryHoursDecimal, (v) => `${v.toFixed(2)} H. Ord.`, 360);

  const topGrid = document.createElement('div');
  topGrid.className = 'grid-2';

  const payrollCard = document.createElement('section');
  payrollCard.className = 'card card-compact';
  const ordPct = Math.min(100, (proj.ordinaryHoursDecimal / 240) * 100);
  payrollCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Proyección Planilla</h2>
      <span class="pill">Meta 240h · 30d</span>
    </div>
    <div class="bullet-block">
      <div class="bullet-meta">
        <span class="bullet-label">H. Ordinarias</span>
        <span class="bullet-nums">${proj.ordinaryHoursDecimal.toFixed(2)} / 240.00</span>
      </div>
      <div class="bullet-track">
        <div class="bullet-safe-zone" style="width:100%"></div>
        <div class="bullet-fill ${isPositive ? 'green' : 'orange'}" style="width:${ordPct}%"></div>
        <div class="bullet-target" style="left:99%"></div>
      </div>
    </div>
    <div class="stat-pair" style="margin-top:12px">
      <div class="stat-tile">
        <span class="eyebrow">Vacaciones</span>
        <span class="stat-tile-val">${proj.vacationDays.toFixed(2)} d</span>
      </div>
      <div class="stat-tile">
        <span class="eyebrow">Desc. Médico</span>
        <span class="stat-tile-val">${proj.medicalLeaveDays.toFixed(2)} d</span>
      </div>
    </div>
  `;

  const quincenaCard = document.createElement('section');
  quincenaCard.className = 'card card-compact';
  quincenaCard.innerHTML = `
    <div class="card-head">
      <h2 class="section-title">Quincenas y Pagos</h2>
      <span class="pill">Día hábil L–V</span>
    </div>
    <div class="ios-list">
      <div class="ios-row">
        <div class="ios-row-main">
          <span class="ios-row-title">1ª Quincena (1–15)</span>
          <span class="ios-row-sub">Pago: ${formatShortDateEs(proj.q1PayDate)}</span>
        </div>
        <div class="ios-row-end">
          <span class="pill ${proj.q1.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(proj.q1.deltaMin, true)}</span>
        </div>
      </div>
      <div class="ios-row">
        <div class="ios-row-main">
          <span class="ios-row-title">2ª Quincena (16–fin)</span>
          <span class="ios-row-sub">Pago: ${formatShortDateEs(proj.q2PayDate)}</span>
        </div>
        <div class="ios-row-end">
          <span class="pill ${proj.q2.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(proj.q2.deltaMin, true)}</span>
        </div>
      </div>
    </div>
  `;

  topGrid.appendChild(payrollCard);
  topGrid.appendChild(quincenaCard);
  wrap.appendChild(topGrid);

  const bulletGrid = document.createElement('div');
  bulletGrid.className = 'grid-2';

  const expectedNetDay = Math.max(1, payload.settings.dailyPresenceMin - payload.settings.defaultLunchMin);
  const weekTarget = payload.settings.workDays.length * expectedNetDay;
  const monthTarget = proj.totalMonthWorkdays * expectedNetDay;

  bulletGrid.innerHTML = `
    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">Semana en curso</h2>
        <span class="pill ${week.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(week.deltaMin, true)}</span>
      </div>
      <div class="bullet-block">
        <div class="bullet-meta">
          <span class="bullet-label">Horas netas</span>
          <span class="bullet-nums">${formatMinToHHMM(week.netWorkMin)} / ${formatMinToHHMM(weekTarget)}</span>
        </div>
        <div class="bullet-track">
          <div class="bullet-safe-zone" style="width:100%"></div>
          <div class="bullet-fill ${week.deltaMin >= 0 ? 'green' : 'orange'}" style="width:${Math.min(100, (week.netWorkMin / Math.max(1, weekTarget)) * 100)}%"></div>
          <div class="bullet-target" style="left:99%"></div>
        </div>
      </div>
    </section>

    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">Avance del mes</h2>
        <span class="pill">${proj.loggedWorkdays}/${proj.totalMonthWorkdays} d</span>
      </div>
      <div class="bullet-block">
        <div class="bullet-meta">
          <span class="bullet-label">Horas netas</span>
          <span class="bullet-nums">${formatMinToHHMM(proj.netWorkMin)} / ${formatMinToHHMM(monthTarget)}</span>
        </div>
        <div class="bullet-track">
          <div class="bullet-safe-zone" style="width:100%"></div>
          <div class="bullet-fill blue" style="width:${Math.min(100, (proj.netWorkMin / Math.max(1, monthTarget)) * 100)}%"></div>
          <div class="bullet-target" style="left:99%"></div>
        </div>
      </div>
    </section>
  `;
  wrap.appendChild(bulletGrid);

  const chartsGrid = document.createElement('div');
  chartsGrid.className = 'grid-2';

  const maxAbsDelta = Math.max(60, ...pulse.map((p) => Math.abs(p.deltaMin)));
  const pulseHtml = pulse
    .map((p) => {
      const hPct = p.hasEntry ? Math.max(8, Math.round((Math.abs(p.deltaMin) / maxAbsDelta) * 46)) : 0;
      const cls = !p.hasEntry ? '' : p.deltaMin > 0 ? 'pos' : p.deltaMin < 0 ? 'neg' : 'neutral';
      const style = p.hasEntry && p.deltaMin !== 0 ? `height:${hPct}%` : '';
      return `
        <div class="pulse-col" title="${p.date}: ${formatMinToHHMM(p.deltaMin, true)}">
          <div class="pulse-bar-area">
            <div class="pulse-zero"></div>
            ${p.hasEntry ? `<div class="pulse-bar ${cls}" style="${style}"></div>` : ''}
          </div>
          <span class="pulse-lbl">${p.shortLabel}</span>
        </div>
      `;
    })
    .join('');

  const heatmapHtml = heatmap
    .map((c) => {
      const cls =
        c.intensity === 3
          ? 'i3'
          : c.intensity === 2
            ? 'i2'
            : c.intensity === 1
              ? 'i1'
              : c.intensity === -1
                ? 'i-1'
                : c.intensity === -2
                  ? 'i-2'
                  : '';
      return `<div class="heat-cell ${cls}" title="${c.date}: ${c.hasEntry ? formatMinToHHMM(c.deltaMin, true) : 'Sin registro'}">${c.dayNumber}</div>`;
    })
    .join('');

  chartsGrid.innerHTML = `
    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">Pulso 14 días</h2>
        <span class="eyebrow">Balance diario</span>
      </div>
      <div class="pulse-grid">${pulseHtml}</div>
    </section>

    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">Mapa 28 días</h2>
        <span class="eyebrow">Constancia</span>
      </div>
      <div class="heatmap-grid">${heatmapHtml}</div>
    </section>
  `;
  wrap.appendChild(chartsGrid);

  hero.querySelector('#bal-prev')?.addEventListener('click', () =>
    onChangeMonth(shiftMonthKey(selectedMonthKey, -1))
  );
  hero.querySelector('#bal-next')?.addEventListener('click', () =>
    onChangeMonth(shiftMonthKey(selectedMonthKey, 1))
  );

  return wrap;
}
