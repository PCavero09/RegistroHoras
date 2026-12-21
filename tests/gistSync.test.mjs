import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergePayloads } from '../src/services/gistSync.js';
import { createDefaultSettings } from '../src/services/storage.js';

function makeBasePayload(deviceId) {
  return {
    schemaVersion: 1,
    deviceId,
    lastSyncedAt: '2026-12-21T10:00:00.000Z',
    settings: createDefaultSettings(),
    entries: {}
  };
}

describe('Merge LWW de sincronización GitHub Gist', () => {
  it('combina registros de distintos días entre PC y móvil sin sobrescribirse', () => {
    const pc = makeBasePayload('pc');
    pc.entries['2026-12-21'] = {
      id: '2026-12-21',
      date: '2026-12-21',
      status: 'workday',
      checkInMin: 480,
      checkOutMin: 1080,
      updatedAt: '2026-12-21T23:00:00.000Z'
    };

    const mobile = makeBasePayload('mobile');
    mobile.entries['2026-12-22'] = {
      id: '2026-12-22',
      date: '2026-12-22',
      status: 'workday',
      checkInMin: 500,
      checkOutMin: null,
      updatedAt: '2026-12-22T13:20:00.000Z'
    };

    const merged = mergePayloads(pc, mobile);
    assert.deepEqual(Object.keys(merged.entries).sort(), ['2026-12-21', '2026-12-22']);
    assert.equal(merged.deviceId, 'pc');
  });

  it('gana la edición más reciente por fecha incluyendo tombstones de borrado', () => {
    const local = makeBasePayload('pc');
    local.entries['2026-12-21'] = {
      id: '2026-12-21',
      date: '2026-12-21',
      status: 'workday',
      checkInMin: 480,
      checkOutMin: 1080,
      updatedAt: '2026-12-21T18:00:00.000Z'
    };

    const remote = makeBasePayload('mobile');
    remote.entries['2026-12-21'] = {
      id: '2026-12-21',
      date: '2026-12-21',
      status: 'workday',
      checkInMin: 480,
      checkOutMin: 1080,
      deleted: true,
      updatedAt: '2026-12-21T19:00:00.000Z'
    };

    const merged = mergePayloads(local, remote);
    assert.equal(merged.entries['2026-12-21']?.deleted, true);
  });

  it('sincroniza el nombre de usuario en settings entre dispositivos', () => {
    const pc = makeBasePayload('pc');
    pc.settings = {
      ...pc.settings,
      userName: 'Paolo',
      updatedAt: '2026-12-21T20:00:00.000Z'
    };

    const mobile = makeBasePayload('mobile');
    mobile.settings = {
      ...mobile.settings,
      userName: '',
      updatedAt: '2026-12-21T10:00:00.000Z'
    };

    const merged = mergePayloads(mobile, pc);
    assert.equal(merged.settings.userName, 'Paolo');
  });
});
