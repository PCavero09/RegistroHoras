import { icon } from '../icons.js';

/**
 * Alta inicial minimalista multi-empresa (Apple Nativo):
 * Nombre + Jornada diaria (8h / 9h / 10h) + Días + Regla de cierre + Restaurar respaldo.
 */
export function openOnboardingModal(root, initialName, onComplete, onImportJsonFile) {
  let name = initialName || '';
  let hoursPreset = 600; // 10h default
  let workDaysPreset = 'lv'; // 'lv' | 'ls'
  let payrollMode = 'peru_240'; // 'peru_240' | 'bank'
  let token = '';
  let errorMsg = '';
  let busy = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Configuración inicial');

  const render = () => {
    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-handle"></div>
        <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding-top:4px">
          <span class="brand-badge" style="width:42px;height:42px;border-radius:12px">${icon('clock', 20)}</span>
          <h2 class="section-title" style="font-size:1.28rem;letter-spacing:-0.025em">Tu horario</h2>
          <p class="hero-sub">Configura tu jornada.</p>
        </div>

        <form id="onboard-form" class="action-stack" style="gap:12px;margin-top:4px">
          <div class="field-group">
            <label class="field-label" for="onboard-name">Nombre</label>
            <input
              id="onboard-name"
              class="input-box"
              type="text"
              maxlength="32"
              placeholder="Ej. Paolo"
              value="${name.replace(/"/g, '&quot;')}"
              autocomplete="given-name"
            />
          </div>

          <div class="field-group">
            <span class="field-label">Jornada diaria</span>
            <div class="segmented">
              ${[
                { min: 480, label: '8h' },
                { min: 540, label: '9h' },
                { min: 576, label: '9.6h' },
                { min: 600, label: '10h' }
              ]
                .map(
                  (opt) => `
                <button type="button" class="segmented-btn ${hoursPreset === opt.min ? 'active' : ''}" data-hours="${opt.min}">
                  ${opt.label}
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="stat-pair">
            <div class="field-group">
              <span class="field-label">Días</span>
              <div class="segmented">
                <button type="button" class="segmented-btn ${workDaysPreset === 'lv' ? 'active' : ''}" data-days="lv">L–V</button>
                <button type="button" class="segmented-btn ${workDaysPreset === 'ls' ? 'active' : ''}" data-days="ls">L–S</button>
              </div>
            </div>
            <div class="field-group">
              <span class="field-label">Cierre</span>
              <div class="segmented">
                <button type="button" class="segmented-btn ${payrollMode === 'peru_240' ? 'active' : ''}" data-mode="peru_240">Mensual</button>
                <button type="button" class="segmented-btn ${payrollMode === 'bank' ? 'active' : ''}" data-mode="bank">Continuo</button>
              </div>
            </div>
          </div>

          <details>
            <summary class="field-label" style="cursor:pointer">Restaurar cuenta</summary>
            <div class="action-stack" style="gap:8px;margin-top:8px">
              <label class="btn-secondary" for="onboard-import" style="cursor:pointer">
                ${icon('upload', 16)}
                <span>Importar respaldo (.json)</span>
              </label>
              <input id="onboard-import" type="file" accept="application/json" style="display:none" />
              <input
                id="onboard-token"
                class="input-box"
                type="password"
                placeholder="Token GitHub Gist (opcional)"
                value="${token.replace(/"/g, '&quot;')}"
                autocomplete="off"
              />
            </div>
          </details>

          ${
            errorMsg
              ? `<p class="hero-sub" style="color:var(--accent-red);text-align:left">${errorMsg}</p>`
              : ''
          }

          <button type="submit" class="btn-primary" id="onboard-submit" ${busy ? 'disabled' : ''}>
            ${icon('check', 18)}
            <span>${busy ? 'Conectando...' : 'Empezar'}</span>
          </button>
        </form>
      </div>
    `;

    const nameInput = backdrop.querySelector('#onboard-name');
    const tokenInput = backdrop.querySelector('#onboard-token');

    nameInput?.addEventListener('input', () => {
      name = nameInput.value;
      if (errorMsg) errorMsg = '';
    });

    tokenInput?.addEventListener('input', () => {
      token = tokenInput.value;
    });

    backdrop.querySelectorAll('[data-hours]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hoursPreset = Number(btn.dataset.hours ?? 600);
        render();
      });
    });

    backdrop.querySelectorAll('[data-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        workDaysPreset = btn.dataset.days === 'ls' ? 'ls' : 'lv';
        render();
      });
    });

    backdrop.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        payrollMode = btn.dataset.mode === 'bank' ? 'bank' : 'peru_240';
        render();
      });
    });

    const importInput = backdrop.querySelector('#onboard-import');
    importInput?.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file || !onImportJsonFile) return;
      const text = await file.text();
      const ok = onImportJsonFile(text);
      if (ok) cleanup();
      else {
        errorMsg = 'Archivo inválido';
        render();
      }
    });

    backdrop.querySelector('#onboard-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const cleanName = name.trim().slice(0, 32);
      const cleanToken = token.trim();

      if (!cleanName && !cleanToken) {
        errorMsg = 'Ingresa tu nombre';
        render();
        backdrop.querySelector('#onboard-name')?.focus();
        return;
      }

      busy = true;
      errorMsg = '';
      render();

      const result = await onComplete({
        userName: cleanName,
        dailyPresenceMin: hoursPreset,
        workDays: workDaysPreset === 'ls' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5],
        payrollMode,
        paySchedule: payrollMode === 'peru_240' ? 'q15_22_7' : 'monthly_end',
        monthlyReset: payrollMode === 'peru_240',
        token: cleanToken
      });

      if (result && result.error) {
        busy = false;
        errorMsg = result.error;
        render();
        return;
      }

      cleanup();
    });
  };

  function cleanup() {
    backdrop.remove();
  }

  render();
  root.appendChild(backdrop);
  return cleanup;
}
