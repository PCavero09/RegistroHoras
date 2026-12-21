import { icon } from '../icons.js';

/**
 * Pantalla/Sheet de bienvenida para crear perfil (nombre) o restaurar cuenta vía GitHub Gist.
 */
export function openOnboardingModal(root, initialName, onComplete) {
  let name = initialName || '';
  let token = '';
  let errorMsg = '';
  let busy = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Crear perfil');

  const render = () => {
    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-handle"></div>
        <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding-top:4px">
          <span class="brand-badge" style="width:44px;height:44px;border-radius:13px">${icon('clock', 22)}</span>
          <span class="eyebrow">RegistroHoras</span>
          <h2 class="section-title" style="font-size:1.35rem;letter-spacing:-0.025em">Crea tu perfil</h2>
          <p class="hero-sub">Personaliza tu saludo y sincroniza tus marcas entre dispositivos.</p>
        </div>

        <form id="onboard-form" class="action-stack" style="gap:12px;margin-top:4px">
          <div class="field-group">
            <label class="field-label" for="onboard-name">Tu nombre</label>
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

          <details>
            <summary class="field-label" style="cursor:pointer">Ya tengo cuenta en GitHub Gist</summary>
            <div class="field-group" style="margin-top:8px">
              <label class="field-label" for="onboard-token">Token GitHub (opcional)</label>
              <input
                id="onboard-token"
                class="input-box"
                type="password"
                placeholder="ghp_... o github_pat_..."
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
            <span>${busy ? 'Conectando...' : 'Continuar'}</span>
          </button>
        </form>
      </div>
    `;

    const nameInput = backdrop.querySelector('#onboard-name');
    const tokenInput = backdrop.querySelector('#onboard-token');

    nameInput?.addEventListener('input', () => {
      name = nameInput.value;
      if (errorMsg) {
        errorMsg = '';
      }
    });

    tokenInput?.addEventListener('input', () => {
      token = tokenInput.value;
    });

    backdrop.querySelector('#onboard-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const cleanName = name.trim().slice(0, 32);
      const cleanToken = token.trim();

      if (!cleanName && !cleanToken) {
        errorMsg = 'Ingresa tu nombre para continuar';
        render();
        backdrop.querySelector('#onboard-name')?.focus();
        return;
      }

      busy = true;
      errorMsg = '';
      render();

      const result = await onComplete({
        userName: cleanName,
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
