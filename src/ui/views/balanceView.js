import {
  buildHeatmap28Days,
  buildPulse14Days,
  evaluateMonthPayroll,
  evaluateWeek,
  getExpectedDailyMin,
  getMonthChartAnchor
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
  const chartAnchor = getMonthChartAnchor(selectedMonthKey, nowLima);
  const week = evaluateWeek(chartAnchor, payload.entries, payload.settings, nowLima);
  const pulse = buildPulse14Days(chartAnchor, payload.entries, payload.settings, nowLima);
  const heatmap = buildHeatmap28Days(chartAnchor, payload.entries, payload.settings, nowLima);

  const isPeru240 = payload.settings.payrollMode !== 'bank';
  const paySchedule = payload.settings.paySchedule ?? 'q15_22_7';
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
          ? 'Al día'
          : `Por compensar · +${proj.recoveryPerDayMin}m/día`
      }
    </p>
    <div class="pill-row">
      ${
        isPeru240
          ? `<span class="pill ${isPositive ? 'green' : 'orange'}" id="bal-ord-pill">${proj.ordinaryHoursDecimal.toFixed(2)} H. Ord.</span>
             <span class="pill" id="bal-days-pill">${proj.workedDaysDecimal.toFixed(2)} D. Lab.</span>`
          : `<span class="pill ${isPositive ? 'green' : 'orange'}">${formatMinToHHMM(proj.workedMin)} total</span>
             <span class="pill">${proj.loggedWorkdays === 1 ? '1 día' : `${proj.loggedWorkdays} días`}</span>`
      }
    </div>
  `;
  wrap.appendChild(hero);

  if (isPeru240) {
    const ordPill = hero.querySelector('#bal-ord-pill');
    animateNumberElement(ordPill, 0, proj.ordinaryHoursDecimal, (v) => `${v.toFixed(2)} H. Ord.`, 360);
  }

  const topGrid = document.createElement('div');
  topGrid.className = 'grid-2';

  const payrollCard = document.createElement('section');
  payrollCard.className = 'card card-compact';
  if (isPeru240) {
    const ordPct = Math.min(100, (proj.ordinaryHoursDecimal / 240) * 100);
    payrollCard.innerHTML = `
      <div class="card-head">
        <h2 class="section-title">Planilla</h2>
        <span class="pill">240h · 30d</span>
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
          <span class="eyebrow">Desc. médico</span>
          <span class="stat-tile-val">${proj.medicalLeaveDays.toFixed(2)} d</span>
        </div>
      </div>
    `;
  } else {
    const avgMin = proj.loggedWorkdays > 0 ? Math.round(proj.workedMin / proj.loggedWorkdays) : 0;
    payrollCard.innerHTML = `
      <div class="card-head">
        <h2 class="section-title">Resumen</h2>
        <span class="pill">Banco continuo</span>
      </div>
      <div class="stat-pair">
        <div class="stat-tile">
          <span class="eyebrow">Total mes</span>
          <span class="stat-tile-val">${formatMinToHHMM(proj.workedMin)}</span>
        </div>
        <div class="stat-tile">
          <span class="eyebrow">Promedio</span>
          <span class="stat-tile-val">${formatMinToHHMM(avgMin)}</span>
        </div>
      </div>
      <div class="stat-pair" style="margin-top:10px">
        <div class="stat-tile">
          <span class="eyebrow">Vacaciones</span>
          <span class="stat-tile-val">${proj.vacationDays.toFixed(0)} d</span>
        </div>
        <div class="stat-tile">
          <span class="eyebrow">Desc. médico</span>
          <span class="stat-tile-val">${proj.medicalLeaveDays.toFixed(0)} d</span>
        </div>
      </div>
    `;
  }
  topGrid.appendChild(payrollCard);

  if (paySchedule !== 'none') {
    const payCard = document.createElement('section');
    payCard.className = 'card card-compact';
    if (paySchedule === 'q15_22_7') {
      payCard.innerHTML = `
        <div class="card-head">
          <h2 class="section-title">Pagos</h2>
          <span class="pill">Quincenal</span>
        </div>
        <div class="ios-list">
          <div class="ios-row">
            <div class="ios-row-main">
              <span class="ios-row-title">1ª Quincena</span>
              <span class="ios-row-sub">Pago ${formatShortDateEs(proj.q1PayDate)}</span>
            </div>
            <div class="ios-row-end">
              <span class="pill ${proj.q1.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(proj.q1.deltaMin, true)}</span>
            </div>
          </div>
          <div class="ios-row">
            <div class="ios-row-main">
              <span class="ios-row-title">2ª Quincena</span>
              <span class="ios-row-sub">Pago ${formatShortDateEs(proj.q2PayDate)}</span>
            </div>
            <div class="ios-row-end">
              <span class="pill ${proj.q2.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(proj.q2.deltaMin, true)}</span>
            </div>
          </div>
        </div>
      `;
    } else {
      payCard.innerHTML = `
        <div class="card-head">
          <h2 class="section-title">Pagos</h2>
          <span class="pill">Mensual</span>
        </div>
        <div class="ios-list">
          <div class="ios-row">
            <div class="ios-row-main">
              <span class="ios-row-title">Cierre de mes</span>
              <span class="ios-row-sub">Pago ${formatShortDateEs(proj.monthEndPayDate)}</span>
            </div>
            <div class="ios-row-end">
              <span class="pill ${isPositive ? 'green' : 'orange'}">${formatMinToHHMM(proj.monthBalanceMin, true)}</span>
            </div>
          </div>
        </div>
      `;
    }
    topGrid.appendChild(payCard);
  }
  wrap.appendChild(topGrid);

  const bulletGrid = document.createElement('div');
  bulletGrid.className = 'grid-2';

  const expectedDayMin = getExpectedDailyMin(payload.settings);
  const weekTarget = payload.settings.workDays.length * expectedDayMin;
  const monthTarget = proj.totalMonthWorkdays * expectedDayMin;

  bulletGrid.innerHTML = `
    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">Semana</h2>
        <span class="pill ${week.deltaMin >= 0 ? 'green' : 'orange'}">${formatMinToHHMM(week.deltaMin, true)}</span>
      </div>
      <div class="bullet-block">
        <div class="bullet-meta">
          <span class="bullet-label">Acumulado</span>
          <span class="bullet-nums">${formatMinToHHMM(week.workedMin)} / ${formatMinToHHMM(weekTarget)}</span>
        </div>
        <div class="bullet-track">
          <div class="bullet-safe-zone" style="width:100%"></div>
          <div class="bullet-fill ${week.deltaMin >= 0 ? 'green' : 'orange'}" style="width:${Math.min(100, (week.workedMin / Math.max(1, weekTarget)) * 100)}%"></div>
          <div class="bullet-target" style="left:99%"></div>
        </div>
      </div>
    </section>

    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">Mes</h2>
        <span class="pill">${proj.loggedWorkdays}/${proj.totalMonthWorkdays} d</span>
      </div>
      <div class="bullet-block">
        <div class="bullet-meta">
          <span class="bullet-label">Acumulado</span>
          <span class="bullet-nums">${formatMinToHHMM(proj.workedMin)} / ${formatMinToHHMM(monthTarget)}</span>
        </div>
        <div class="bullet-track">
          <div class="bullet-safe-zone" style="width:100%"></div>
          <div class="bullet-fill blue" style="width:${Math.min(100, (proj.workedMin / Math.max(1, monthTarget)) * 100)}%"></div>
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
      return `<div class="heat-cell ${cls}" title="${c.date}: ${c.hasEntry ? formatMinToHHMM(c.deltaMin, true) : 'Sin marca'}">${c.dayNumber}</div>`;
    })
    .join('');

  const legendHtml = `
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-green)"></span>Extra</span>
      <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-blue)"></span>Meta</span>
      <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-orange)"></span>Déficit</span>
    </div>
  `;

  chartsGrid.innerHTML = `
    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">14 días</h2>
        <span class="eyebrow">Balance</span>
      </div>
      <div class="pulse-grid">${pulseHtml}</div>
      ${legendHtml}
    </section>

    <section class="card card-compact">
      <div class="card-head">
        <h2 class="section-title">28 días</h2>
        <span class="eyebrow">Registro</span>
      </div>
      <div class="heatmap-grid">${heatmapHtml}</div>
      ${legendHtml}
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
