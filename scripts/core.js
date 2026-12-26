/**
 * Shared client utilities: theme switcher, dialog light-dismiss fallback,
 * accessible tablist keyboard control, post-interaction validation ARIA sync,
 * and polite screen-reader announcer / toast feedback.
 */

export function initThemeToggle(buttonEl) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) return;

  const osDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  const getEffectiveScheme = () => {
    const stored = safeGetStorage('color-scheme');
    if (stored === 'light' || stored === 'dark') return stored;
    return osDarkQuery.matches ? 'dark' : 'light';
  };

  const renderLabel = () => {
    const scheme = getEffectiveScheme();
    const labelEl = buttonEl?.querySelector('[data-theme-label]');
    const iconEl = buttonEl?.querySelector('[data-theme-icon]');
    if (labelEl) {
      labelEl.textContent = scheme === 'dark' ? 'Switch to Light' : 'Switch to Dark';
    }
    if (iconEl) {
      iconEl.textContent = scheme === 'dark' ? '☀' : '☾';
    }
    if (buttonEl) {
      buttonEl.setAttribute('aria-pressed', String(scheme === 'dark'));
    }
  };

  const syncMeta = () => {
    const stored = safeGetStorage('color-scheme');
    meta.content = stored === 'light' || stored === 'dark' ? stored : 'light dark';
    renderLabel();
  };

  syncMeta();

  if (buttonEl) {
    buttonEl.addEventListener('click', () => {
      const currentRendered = getEffectiveScheme();
      const target = currentRendered === 'dark' ? 'light' : 'dark';
      const systemCurrent = osDarkQuery.matches ? 'dark' : 'light';
      if (target === systemCurrent) {
        safeRemoveStorage('color-scheme');
      } else {
        safeSetStorage('color-scheme', target);
      }
      syncMeta();
    });
  }

  osDarkQuery.addEventListener('change', renderLabel);
  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') syncMeta();
  });
}

export function initDialogLightDismiss() {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close('');
      }
    });
  });
}

export function bindDialogHandlers() {
  initDialogLightDismiss();
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  });
}

/**
 * Initializes accessible tablist behavior (arrow navigation, Home/End,
 * aria-selected, hidden="until-found" panel toggling, and find-in-page beforematch).
 */
export function initTabs(container, onSelect) {
  const tablist = container.querySelector('[role="tablist"]');
  if (!tablist) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((tab) => {
    const panelId = tab.dataset.panel;
    return panelId ? container.querySelector(`#${CSS.escape(panelId)}`) : null;
  });

  const activate = (targetTab, { moveFocus = false } = {}) => {
    tabs.forEach((tab, idx) => {
      const selected = tab === targetTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = panels[idx];
      if (panel) {
        if (selected) {
          panel.removeAttribute('hidden');
        } else {
          panel.hidden = 'until-found';
        }
      }
    });
    if (moveFocus) {
      targetTab.focus();
    }
    targetTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (typeof onSelect === 'function') {
      onSelect(targetTab.dataset.panel, targetTab);
    }
  };

  tabs.forEach((tab, idx) => {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (e) => {
      let nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx !== null) {
        e.preventDefault();
        activate(tabs[nextIdx], { moveFocus: true });
      }
    });

    const panel = panels[idx];
    if (panel) {
      panel.addEventListener('beforematch', () => activate(tab));
    }
  });

  return { activateByPanelId: (panelId) => {
    const target = tabs.find((t) => t.dataset.panel === panelId);
    if (target) activate(target);
  }};
}

/**
 * Accessible validation ARIA sync + single polite live region announcer
 * plus fallback classes when :user-invalid is not supported.
 */
export function initAccessibleForms(root = document) {
  let announcer = document.getElementById('global-polite-announcer');
  if (!announcer) {
    announcer = document.createElement('div');
    announcer.id = 'global-polite-announcer';
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);
  }

  let announceTimer;
  const flagged = new WeakSet();
  const announced = new WeakSet();
  const dirtyState = new WeakMap();
  const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('selector(:user-invalid)');

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const announceError = (el) => {
    const error = el.dataset.error ? document.getElementById(el.dataset.error) : null;
    if (!error) return;
    const labelText = el.labels?.[0]?.textContent?.trim() || '';
    const prefix = labelText ? `${labelText}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announceTimer = setTimeout(() => {
      announcer.textContent = prefix + error.textContent.replace(/\s+/g, ' ').trim();
    }, 350);
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;
    const invalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : el.classList.contains('user-invalid-fallback');
    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
    }
  };

  root.querySelectorAll('input, select, textarea').forEach((el) => {
    if (!el.hasAttribute('aria-invalid')) el.setAttribute('aria-invalid', 'false');
  });

  if (!supportsUserInvalid) {
    const updateFallback = (input) => {
      const valid = input.validity.valid;
      input.classList.toggle('user-invalid-fallback', !valid);
      input.classList.toggle('user-valid-fallback', valid);
      syncAria(input, !valid);
    };

    root.addEventListener('blur', (e) => {
      const input = e.target;
      if (!input.checkValidity) return;
      const state = dirtyState.get(input) || { interacted: false, blurred: false };
      state.blurred = true;
      dirtyState.set(input, state);
      if (state.interacted) updateFallback(input);
    }, true);

    root.addEventListener('input', (e) => {
      const input = e.target;
      if (!input.checkValidity) return;
      const state = dirtyState.get(input) || { interacted: false, blurred: false };
      state.interacted = true;
      dirtyState.set(input, state);
      if (state.blurred) updateFallback(input);
    });

    root.addEventListener('invalid', (e) => {
      const input = e.target;
      dirtyState.set(input, { interacted: true, blurred: true });
      announced.add(input);
      updateFallback(input);
    }, true);
  } else {
    root.addEventListener('blur', (e) => syncAria(e.target, true), true);
    root.addEventListener('input', (e) => {
      if (e.target.hasAttribute('aria-invalid')) syncAria(e.target, false);
    });
    root.addEventListener('change', (e) => syncAria(e.target, true), true);
    root.addEventListener('invalid', (e) => {
      announced.add(e.target);
      syncAria(e.target, false);
    }, true);
  }

  root.addEventListener('reset', (e) => {
    setTimeout(() => {
      [...(e.target?.elements || [])].forEach((el) => {
        dirtyState.delete(el);
        el.classList?.remove('user-invalid-fallback', 'user-valid-fallback');
        syncAria(el, false);
      });
    });
  }, true);
}

let toastTimer;
export function showToast(message) {
  let toast = document.getElementById('global-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'global-toast';
    toast.className = 'toast-banner';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3600);
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore storage blocked */
  }
}

export function safeRemoveStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore storage blocked */
  }
}
