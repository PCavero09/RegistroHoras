import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateDay,
  evaluateMonthPayroll,
  evaluateWeek,
  getMonthChartAnchor
} from '../src/domain/calculator.js';
import { isPeruHoliday } from '../src/domain/peruHolidays.js';
import { getPayrollDatesForMonth } from '../src/domain/timePeru.js';

const DEFAULT_SETTINGS = {
  userName: 'Paolo',
  dailyPresenceMin: 600, // 10:00 h directas (Salida - Entrada)
  workDays: [1, 2, 3, 4, 5],
  payrollMode: 'peru_240',
  paySchedule: 'q15_22_7',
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
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides
  };
}

describe('Motor multi-empresa (8h..10h) y planilla Perú 240h / 30d', () => {
  it('calcula delta = 0 en turno exacto 08:20 -> 18:20 (10h directas)', () => {
    const entry = makeEntry('2026-12-21', 8 * 60 + 20, 18 * 60 + 20);
    const ev = evaluateDay('2026-12-21', entry, DEFAULT_SETTINGS, makeClock('2026-12-21'));
    assert.equal(ev.workedMin, 600);
    assert.equal(ev.deltaMin, 0);
  });

  it('soporta jornada de otra empresa: 8h diarias L-S con banco continuo', () => {
    const otherCompany = {
      ...DEFAULT_SETTINGS,
      dailyPresenceMin: 480, // 8h
      workDays: [1, 2, 3, 4, 5, 6], // L-S
      payrollMode: 'bank',
      monthlyReset: false
    };
    const entries = {
      '2026-11-28': makeEntry('2026-11-28', 9 * 60, 18 * 60), // Sábado +1h
      '2026-12-21': makeEntry('2026-12-21', 9 * 60, 18 * 60) // Lunes +1h
    };
    const proj = evaluateMonthPayroll('2026-12', entries, otherCompany, makeClock('2026-12-21'));
    assert.equal(proj.monthBalanceMin, 120); // Arrastra +1h de Nov + +1h de Dic = +2h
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
      '2026-10-01': makeEntry('2026-10-01', null, null, { status: 'medical_leave' }),
      '2026-10-02': makeEntry('2026-10-02', null, null, { status: 'medical_leave' }),
      '2026-10-05': makeEntry('2026-10-05', null, null, { status: 'medical_leave' }),
      '2026-10-06': makeEntry('2026-10-06', 8 * 60, 17 * 60 + 17)
    };
    const proj = evaluateMonthPayroll('2026-10', entries, DEFAULT_SETTINGS, makeClock('2026-10-31'));
    assert.equal(proj.medicalLeaveDays, 3);
    assert.equal(proj.ordinaryHoursDecimal, 215.28);
    assert.equal(proj.workedDaysDecimal, 26.91);
  });

  it('refleja el caso real de boleta Noviembre 2026: 2 días Vacaciones + 115m déficit -> 27.76d / 222.08h', () => {
    const entries = {
      '2026-11-02': makeEntry('2026-11-02', null, null, { status: 'vacation' }),
      '2026-11-03': makeEntry('2026-11-03', null, null, { status: 'vacation' }),
      '2026-11-04': makeEntry('2026-11-04', 8 * 60, 16 * 60 + 5)
    };
    const proj = evaluateMonthPayroll('2026-11', entries, DEFAULT_SETTINGS, makeClock('2026-11-30'));
    assert.equal(proj.vacationDays, 2);
    assert.equal(proj.ordinaryHoursDecimal, 222.08);
    assert.equal(proj.workedDaysDecimal, 27.76);
  });

  it('detecta días hábiles pendientes solo después de la primera marca del mes', () => {
    const entries = {
      '2026-12-16': makeEntry('2026-12-16', 8 * 60, 18 * 60),
      '2026-12-21': makeEntry('2026-12-21', 8 * 60, 18 * 60)
    };
    // Días hábiles entre 16 y 21 Dic 2026: 17 (Jue), 18 (Vie) — no debe contar 1..15
    const proj = evaluateMonthPayroll('2026-12', entries, DEFAULT_SETTINGS, makeClock('2026-12-21'));
    assert.deepEqual(proj.unloggedPastWorkdays, ['2026-12-17', '2026-12-18']);
  });

  it('ancla gráficos de Balance al mes seleccionado cuando navegas a meses pasados', () => {
    const now = makeClock('2026-12-21');
    assert.equal(getMonthChartAnchor('2026-12', now), '2026-12-21');
    assert.equal(getMonthChartAnchor('2026-11', now), '2026-11-30');
  });

  it('ajusta fechas de pago quincenales (22 y 7) al viernes previo cuando caen en fin de semana', () => {
    const novDates = getPayrollDatesForMonth('2026-11', isPeruHoliday);
    assert.equal(novDates.q1PayDate, '2026-11-20');
    assert.equal(novDates.q2PayDate, '2026-12-07');

    const jan27Dates = getPayrollDatesForMonth('2027-01', isPeruHoliday);
    assert.equal(jan27Dates.q1PayDate, '2027-01-22');
    assert.equal(jan27Dates.q2PayDate, '2027-02-05');
  });

  it('suma 100% del tiempo trabajado en feriado Perú', () => {
    const entry = makeEntry('2026-12-25', 9 * 60, 14 * 60, {
      status: 'holiday'
    });
    const ev = evaluateDay('2026-12-25', entry, DEFAULT_SETTINGS, makeClock('2026-12-25'));
    assert.equal(ev.holidayName, 'Navidad');
    assert.equal(ev.deltaMin, 300);
  });

  it('calcula turno activo y hora estimada de salida', () => {
    const entry = makeEntry('2026-12-21', 8 * 60 + 30, null);
    const ev = evaluateDay('2026-12-21', entry, DEFAULT_SETTINGS, makeClock('2026-12-21', 13 * 60 + 30));
    assert.equal(ev.isActiveShift, true);
    assert.equal(ev.workedMin, 300);
    assert.equal(ev.targetExitMin, 18 * 60 + 30);
    assert.equal(ev.activeProgressPct, 50);
  });
});
