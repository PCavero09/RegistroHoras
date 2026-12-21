import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateDay,
  evaluateMonthPayroll,
  evaluateWeek
} from '../src/domain/calculator.js';
import { isPeruHoliday } from '../src/domain/peruHolidays.js';
import { getPayrollDatesForMonth } from '../src/domain/timePeru.js';

const DEFAULT_SETTINGS = {
  dailyPresenceMin: 600,
  defaultLunchMin: 60,
  workDays: [1, 2, 3, 4, 5],
  monthlyReset: true,
  theme: 'auto',
  autoSync: true,
  updatedAt: '2026-12-01T00:00:00.000Z'
};

function makeClock(dateKey, minutes = 18 * 60) {
  return {
    dateKey,
    minutes,
    seconds: 0,
    totalSeconds: minutes * 60,
    epochMs: 0
  };
}

function makeEntry(date, checkInMin, checkOutMin, overrides = {}) {
  return {
    id: date,
    date,
    status: 'workday',
    checkInMin,
    checkOutMin,
    lunchMin: 60,
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides
  };
}

describe('Motor de jornada 10h y planilla Perú 240h / 30d', () => {
  it('calcula delta = 0 en turno exacto 08:20 -> 18:20 con 60m de refrigerio', () => {
    const entry = makeEntry('2026-12-21', 8 * 60 + 20, 18 * 60 + 20);
    const ev = evaluateDay('2026-12-21', entry, DEFAULT_SETTINGS, makeClock('2026-12-21'));
    assert.equal(ev.presenceMin, 600);
    assert.equal(ev.netWorkMin, 540);
    assert.equal(ev.deltaMin, 0);
  });

  it('acumula horas extras compensables (+01:15) y permite compensar otro día (-01:15)', () => {
    const entries = {
      '2026-12-21': makeEntry('2026-12-21', 8 * 60, 19 * 60 + 15),
      '2026-12-22': makeEntry('2026-12-22', 8 * 60, 16 * 60 + 45)
    };
    const week = evaluateWeek('2026-12-22', entries, DEFAULT_SETTINGS, makeClock('2026-12-22'));
    assert.equal(week.deltaMin, 0);

    const month = evaluateMonthPayroll('2026-12', entries, DEFAULT_SETTINGS, makeClock('2026-12-22'));
    assert.equal(month.ordinaryHoursDecimal, 240);
    assert.equal(month.workedDaysDecimal, 30);
  });

  it('refleja el caso real de boleta Octubre 2026: 3 días Descanso Médico + 43m déficit -> 26.91d / 215.28h', () => {
    const entries = {
      '2026-10-01': makeEntry('2026-10-01', null, null, { status: 'medical_leave', lunchMin: 0 }),
      '2026-10-02': makeEntry('2026-10-02', null, null, { status: 'medical_leave', lunchMin: 0 }),
      '2026-10-05': makeEntry('2026-10-05', null, null, { status: 'medical_leave', lunchMin: 0 }),
      '2026-10-06': makeEntry('2026-10-06', 8 * 60, 17 * 60 + 17)
    };
    const proj = evaluateMonthPayroll('2026-10', entries, DEFAULT_SETTINGS, makeClock('2026-10-31'));
    assert.equal(proj.medicalLeaveDays, 3);
    assert.equal(proj.ordinaryHoursDecimal, 215.28);
    assert.equal(proj.workedDaysDecimal, 26.91);
  });

  it('refleja el caso real de boleta Noviembre 2026: 2 días Vacaciones + 115m déficit -> 27.76d / 222.08h', () => {
    const entries = {
      '2026-11-02': makeEntry('2026-11-02', null, null, { status: 'vacation', lunchMin: 0 }),
      '2026-11-03': makeEntry('2026-11-03', null, null, { status: 'vacation', lunchMin: 0 }),
      '2026-11-04': makeEntry('2026-11-04', 8 * 60, 16 * 60 + 5)
    };
    const proj = evaluateMonthPayroll('2026-11', entries, DEFAULT_SETTINGS, makeClock('2026-11-30'));
    assert.equal(proj.vacationDays, 2);
    assert.equal(proj.ordinaryHoursDecimal, 222.08);
    assert.equal(proj.workedDaysDecimal, 27.76);
  });

  it('ajusta fechas de pago quincenales (22 y 7) al viernes previo cuando caen en fin de semana', () => {
    const novDates = getPayrollDatesForMonth('2026-11', isPeruHoliday);
    assert.equal(novDates.q1PayDate, '2026-11-20');
    assert.equal(novDates.q2PayDate, '2026-12-07');

    const jan27Dates = getPayrollDatesForMonth('2027-01', isPeruHoliday);
    assert.equal(jan27Dates.q1PayDate, '2027-01-22');
    assert.equal(jan27Dates.q2PayDate, '2027-02-05');
  });

  it('suma 100% del tiempo neto trabajado en feriado Perú', () => {
    const entry = makeEntry('2026-12-25', 9 * 60, 14 * 60, {
      status: 'holiday',
      lunchMin: 0
    });
    const ev = evaluateDay('2026-12-25', entry, DEFAULT_SETTINGS, makeClock('2026-12-25'));
    assert.equal(ev.holidayName, 'Navidad');
    assert.equal(ev.deltaMin, 300);
  });

  it('calcula turno activo en vivo y hora estimada de salida', () => {
    const entry = makeEntry('2026-12-21', 8 * 60 + 30, null);
    const ev = evaluateDay('2026-12-21', entry, DEFAULT_SETTINGS, makeClock('2026-12-21', 13 * 60 + 30));
    assert.equal(ev.isActiveShift, true);
    assert.equal(ev.presenceMin, 300);
    assert.equal(ev.targetExitMin, 18 * 60 + 30);
    assert.equal(ev.activeProgressPct, 50);
  });
});
