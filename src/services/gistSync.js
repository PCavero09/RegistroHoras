import { sanitizePayload } from './storage.js';

export const GIST_FILENAME = 'registro-horas-db.json';
export const GIST_DESCRIPTION = 'RegistroHoras Sync Store (Perú)';

function isNewer(aIso, bIso) {
  const ta = Date.parse(aIso);
  const tb = Date.parse(bIso);
  if (Number.isNaN(ta)) return false;
  if (Number.isNaN(tb)) return true;
  return ta > tb;
}

export function mergePayloads(local, remote) {
  const settings = isNewer(remote.settings.updatedAt, local.settings.updatedAt)
    ? { ...remote.settings }
    : { ...local.settings };

  const allDates = new Set([...Object.keys(local.entries), ...Object.keys(remote.entries)]);
  const entries = {};

  for (const dateKey of allDates) {
    const lEntry = local.entries[dateKey];
    const rEntry = remote.entries[dateKey];
    if (lEntry && !rEntry) {
      entries[dateKey] = lEntry;
    } else if (!lEntry && rEntry) {
      entries[dateKey] = rEntry;
    } else if (lEntry && rEntry) {
      entries[dateKey] = isNewer(rEntry.updatedAt, lEntry.updatedAt) ? rEntry : lEntry;
    }
  }

  return {
    schemaVersion: 1,
    deviceId: local.deviceId,
    lastSyncedAt: new Date().toISOString(),
    settings,
    entries
  };
}

function stableDataSignature(p) {
  const sortedEntries = Object.keys(p.entries)
    .sort()
    .map((k) => p.entries[k]);
  return JSON.stringify({
    settings: p.settings,
    entries: sortedEntries
  });
}

function authHeaders(token, etag) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (etag) headers['If-None-Match'] = etag;
  return headers;
}

async function discoverExistingGistId(token) {
  const res = await fetch('https://api.github.com/gists?per_page=50', {
    headers: authHeaders(token)
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401 ? 'Token de GitHub inválido o expirado' : `GitHub HTTP ${res.status}`
    );
  }
  const gists = await res.json();
  const match = gists.find(
    (g) => Boolean(g.files && GIST_FILENAME in g.files) || g.description === GIST_DESCRIPTION
  );
  return match?.id ?? null;
}

async function createPrivateGist(token, payload) {
  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(payload, null, 2)
        }
      }
    })
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? 'Token sin permisos (scope gist requerido)'
        : `Error creando Gist (${res.status})`
    );
  }
  const data = await res.json();
  return {
    gistId: data.id,
    etag: res.headers.get('ETag') ?? ''
  };
}

async function patchGist(token, gistId, payload) {
  const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(payload, null, 2)
        }
      }
    })
  });
  if (!res.ok) {
    throw new Error(`Error guardando en Gist (${res.status})`);
  }
  return res.headers.get('ETag') ?? '';
}

export async function syncWithGist(localPayload, creds, options = {}) {
  if (!creds.token.trim()) return { status: 'unconfigured' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline' };
  }

  try {
    const token = creds.token.trim();
    let gistId = creds.gistId.trim();

    if (!gistId) {
      gistId = (await discoverExistingGistId(token)) ?? '';
    }

    if (!gistId) {
      const firstPayload = {
        ...localPayload,
        lastSyncedAt: new Date().toISOString()
      };
      const created = await createPrivateGist(token, firstPayload);
      return {
        status: 'synced',
        payload: firstPayload,
        changed: false,
        creds: {
          ...creds,
          gistId: created.gistId,
          etag: created.etag,
          lastSyncAt: firstPayload.lastSyncedAt,
          lastError: ''
        }
      };
    }

    const useEtag = !options.hasLocalDirty && creds.etag ? creds.etag : undefined;
    const getRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      headers: authHeaders(token, useEtag)
    });

    if (getRes.status === 304) {
      return {
        status: 'unchanged',
        creds: {
          ...creds,
          gistId,
          lastSyncAt: new Date().toISOString(),
          lastError: ''
        }
      };
    }

    if (!getRes.ok) {
      if (getRes.status === 404) throw new Error('Gist ID no encontrado o token sin acceso');
      if (getRes.status === 401) throw new Error('Token de GitHub inválido o revocado');
      throw new Error(`GitHub API HTTP ${getRes.status}`);
    }

    const remoteEtag = getRes.headers.get('ETag') ?? '';
    const gistData = await getRes.json();
    const file = gistData.files?.[GIST_FILENAME];
    let rawContent = file?.content ?? '';
    if (file?.truncated && file.raw_url) {
      const rawRes = await fetch(file.raw_url);
      if (rawRes.ok) rawContent = await rawRes.text();
    }

    let remotePayload = null;
    if (rawContent.trim()) {
      try {
        remotePayload = sanitizePayload(JSON.parse(rawContent));
      } catch {
        remotePayload = null;
      }
    }

    if (!remotePayload) {
      const pushed = {
        ...localPayload,
        lastSyncedAt: new Date().toISOString()
      };
      const newEtag = await patchGist(token, gistId, pushed);
      return {
        status: 'synced',
        payload: pushed,
        changed: false,
        creds: {
          ...creds,
          gistId,
          etag: newEtag,
          lastSyncAt: pushed.lastSyncedAt,
          lastError: ''
        }
      };
    }

    const merged = mergePayloads(localPayload, remotePayload);
    const localChanged = stableDataSignature(merged) !== stableDataSignature(localPayload);
    const remoteNeedsUpdate = stableDataSignature(merged) !== stableDataSignature(remotePayload);

    let finalEtag = remoteEtag;
    if (remoteNeedsUpdate) {
      finalEtag = await patchGist(token, gistId, merged);
    }

    return {
      status: 'synced',
      payload: merged,
      changed: localChanged,
      creds: {
        ...creds,
        gistId,
        etag: finalEtag,
        lastSyncAt: merged.lastSyncedAt,
        lastError: ''
      }
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error de sincronización';
    return { status: 'error', message };
  }
}
