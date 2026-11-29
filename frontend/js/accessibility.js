/**
 * @fileoverview OfferVault — Accessibility & Theme Module
 * Dark/light/system theme, font size scaling, motion reduction,
 * high contrast mode, keyboard navigation enhancements.
 * Mirrors the display/accessibility tab from chatsafevercel.vercel.app.
 * @module accessibility
 */

'use strict';

const { get: a11yGet, set: a11ySet, patch: a11yPatch, subscribe: a11ySubscribe } = window.OfferVaultState;

/* =========================================================
   THEME MANAGEMENT
   ========================================================= */

/**
 * Applies a theme to the document root.
 * @param {'light'|'dark'|'system'} theme
 */
function applyTheme(theme) {
  const root = document.documentElement;
  let resolved = theme;

  if (theme === 'system') {
    resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  root.setAttribute('data-theme', resolved);

  // Update theme-color meta for browser chrome
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#070D1A' : '#F0F4F8');
  }

  // Update toggle buttons active state
  document.querySelectorAll('.theme-btn').forEach(btn => {
    const isActive = btn.dataset.theme === theme;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

/**
 * Sets and persists the theme.
 * @param {'light'|'dark'|'system'} theme
 */
function setTheme(theme) {
  a11ySet('theme', theme);
  applyTheme(theme);
}

/* =========================================================
   FONT SIZE SCALING
   ========================================================= */

/**
 * Applies a font size scale to the document root.
 * @param {'default'|'large'|'larger'} size
 */
function applyFontSize(size) {
  document.documentElement.setAttribute('data-font-size', size);

  document.querySelectorAll('.font-size-btn').forEach(btn => {
    const isActive = btn.dataset.size === size;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

/**
 * Sets and persists the font size preference.
 * @param {'default'|'large'|'larger'} size
 */
function setFontSize(size) {
  a11ySet('fontSize', size);
  applyFontSize(size);
}

/* =========================================================
   MOTION REDUCTION
   ========================================================= */

/**
 * Applies reduced-motion preference.
 * @param {boolean} reduce
 */
function applyReduceMotion(reduce) {
  document.documentElement.setAttribute('data-reduce-motion', String(reduce));

  const toggle = document.getElementById('motion-toggle');
  if (toggle) {
    toggle.checked = reduce;
    toggle.setAttribute('aria-checked', String(reduce));
  }
}

/**
 * Sets and persists the reduce-motion preference.
 * @param {boolean} reduce
 */
function setReduceMotion(reduce) {
  a11ySet('reduceMotion', reduce);
  applyReduceMotion(reduce);
}

/* =========================================================
   HIGH CONTRAST MODE
   ========================================================= */

/**
 * Applies high contrast mode.
 * @param {boolean} highContrast
 */
function applyHighContrast(highContrast) {
  document.documentElement.setAttribute('data-high-contrast', String(highContrast));

  const toggle = document.getElementById('contrast-toggle');
  if (toggle) {
    toggle.checked = highContrast;
    toggle.setAttribute('aria-checked', String(highContrast));
  }
}

/**
 * Sets and persists the high contrast preference.
 * @param {boolean} highContrast
 */
function setHighContrast(highContrast) {
  a11ySet('highContrast', highContrast);
  applyHighContrast(highContrast);
}

/* =========================================================
   SETTINGS PANEL WIRING
   ========================================================= */

/**
 * Wires up all accessibility/display controls in the settings panel.
 * Safe to call multiple times — uses event delegation.
 */
let _settingsWired = false;
let _resetWired = false;

function wireSettingsPanel() {
  if (_settingsWired) return;
  _settingsWired = true;
  // Theme buttons
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => setTheme(btn.dataset.theme));
  });

  // Font size buttons
  document.querySelectorAll('.font-size-btn').forEach(btn => {
    btn.addEventListener('click', () => setFontSize(btn.dataset.size));
  });

  // Motion toggle
  document.getElementById('motion-toggle')?.addEventListener('change', (e) => {
    setReduceMotion(e.target.checked);
  });

  // High contrast toggle
  document.getElementById('contrast-toggle')?.addEventListener('change', (e) => {
    setHighContrast(e.target.checked);
  });

  // Settings panel tab switching
  document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const panelId = tab.dataset.panel;
      document.querySelectorAll('.settings-tab').forEach(t => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', String(t === tab));
      });
      document.querySelectorAll('.settings-panel').forEach(p => {
        const show = p.id === panelId;
        p.classList.toggle('show', show);
        p.setAttribute('aria-hidden', String(!show));
      });
    });
  });
}

/* =========================================================
   KEYBOARD NAVIGATION ENHANCEMENTS
   ========================================================= */

/**
 * Adds keyboard navigation to tab lists.
 * Arrow keys move between tabs, Space/Enter activates.
 */
function initTabKeyboard() {
  document.querySelectorAll('[role="tablist"]').forEach(tablist => {
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];

    tablist.addEventListener('keydown', (e) => {
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;

      let next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;

      if (next >= 0) {
        e.preventDefault();
        tabs[next].focus();
        tabs[next].click();
      }
    });
  });
}

/**
 * Adds arrow-key navigation to sidebar links.
 */
function initSidebarKeyboard() {
  const sidebar = document.querySelector('.sidebar__nav');
  if (!sidebar) return;

  const links = [...sidebar.querySelectorAll('.sidebar__link')];
  sidebar.addEventListener('keydown', (e) => {
    const idx = links.indexOf(document.activeElement);
    if (idx === -1) return;

    if (e.key === 'ArrowDown') { e.preventDefault(); links[(idx + 1) % links.length].focus(); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); links[(idx - 1 + links.length) % links.length].focus(); }
  });
}

/* =========================================================
   SYSTEM PREFERENCE LISTENERS
   ========================================================= */

/**
 * Listens for OS-level preference changes and syncs if set to 'system'.
 */
function initSystemListeners() {
  // Dark mode OS preference
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (a11yGet('theme') === 'system') applyTheme('system');
  });

  // Reduced motion OS preference
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
    // Only override if user hasn't set a manual preference
    if (!a11yGet('reduceMotion') && e.matches) applyReduceMotion(true);
  });
}

/* =========================================================
   CONTRAST RATIO DISPLAY (for settings accessibility tab)
   ========================================================= */

/**
 * Color contrast ratio presets for display in settings.
 * @type {Array<{pair: string, ratio: string, level: 'pass-aaa'|'pass-aa'|'fail'}>}
 */
const CONTRAST_PAIRS = [
  { pair: 'Body text on background', ratio: '14.3:1', level: 'pass-aaa' },
  { pair: 'Gold on Navy',            ratio: '7.8:1',  level: 'pass-aaa' },
  { pair: 'Blue on White',           ratio: '5.9:1',  level: 'pass-aa'  },
  { pair: 'Muted text on surface',   ratio: '5.1:1',  level: 'pass-aa'  },
  { pair: 'Gold on White (large)',   ratio: '3.2:1',  level: 'pass-aa'  },
];

/**
 * Renders contrast ratio badges into a container.
 * @param {HTMLElement} container
 */
function renderContrastBadges(container) {
  if (!container) return;
  container.innerHTML = '';

  CONTRAST_PAIRS.forEach(({ pair, ratio, level }) => {
    const row = document.createElement('div');
    row.className = 'contrast-row';

    const label = document.createElement('span');
    label.textContent = pair;  // XSS-safe (static)

    const badge = document.createElement('span');
    badge.className = `contrast-badge ${level}`;
    badge.textContent = `${ratio} ${level.replace('pass-', '').toUpperCase()}`;  // XSS-safe (static)

    row.appendChild(label);
    row.appendChild(badge);
    container.appendChild(row);
  });
}

/* =========================================================
   RESET DEMO DATA BUTTON
   ========================================================= */

/**
 * Wires up the "Reset Demo Data" button.
 */
function wireResetButton() {
  if (_resetWired) return;
  _resetWired = true;
  document.getElementById('reset-demo-btn')?.addEventListener('click', () => {
    if (confirm('Reset all demo data to defaults? This cannot be undone.')) {
      window.OfferVaultState.reset();
      window.OfferVaultUI?.toast('Demo data reset to defaults.', 'success');
      setTimeout(() => window.location.reload(), 1000);
    }
  });
}

/* =========================================================
   INITIALIZATION
   ========================================================= */

/**
 * Applies all stored preferences from state.
 * Call this once on every page load before the first paint.
 */
function applyStoredPreferences() {
  const state = window.OfferVaultState;
  applyTheme(state.get('theme') || 'light');
  applyFontSize(state.get('fontSize') || 'default');
  applyReduceMotion(state.get('reduceMotion') || false);
  applyHighContrast(state.get('highContrast') || false);
}

/**
 * Full initialization — call once per page.
 */
function initAccessibility() {
  applyStoredPreferences();
  wireSettingsPanel();
  initTabKeyboard();
  initSidebarKeyboard();
  initSystemListeners();
  wireResetButton();
  renderContrastBadges(document.getElementById('contrast-pairs'));
}

// Apply preferences immediately to prevent flash of wrong theme
applyStoredPreferences();

// Export public API
window.OfferVaultA11y = {
  setTheme,
  setFontSize,
  setReduceMotion,
  setHighContrast,
  applyStoredPreferences,
  wireSettingsPanel,
  wireResetButton,
  renderContrastBadges,
  initAccessibility,
  CONTRAST_PAIRS,
};
