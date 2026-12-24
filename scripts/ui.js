import { storage } from './storage.js';

/**
 * Общая инициализация интерфейса: тема оформления, адаптивное меню, мгновенная навигация (Speculation Rules).
 */
export function initCommonUI() {
  const themeBtn = document.getElementById('theme-toggle');

  function syncThemeFromStorage() {
    const saved = storage.getTheme();
    applyTheme(saved);
    if (themeBtn) updateThemeButton(themeBtn, saved);
  }

  syncThemeFromStorage();

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const nextTheme = document.body.classList.contains('page_theme_dark') ? 'light' : 'dark';
      applyTheme(nextTheme);
      storage.setTheme(nextTheme);
      updateThemeButton(themeBtn, nextTheme);
      window.dispatchEvent(new CustomEvent('energyscope:themechange', { detail: { theme: nextTheme } }));
    });
  }

  // Синхронизация темы при активации предзагруженной страницы (prerender / bfcache)
  document.addEventListener('prerenderingchange', () => {
    syncThemeFromStorage();
    window.dispatchEvent(new CustomEvent('energyscope:themechange', { detail: { theme: storage.getTheme() } }));
  });
  window.addEventListener('pageshow', syncThemeFromStorage);

  const burgerBtn = document.getElementById('nav-toggle');
  const navEl = document.getElementById('primary-nav');
  if (burgerBtn && navEl) {
    burgerBtn.addEventListener('click', () => {
      const isOpen = navEl.classList.toggle('header__nav_open');
      burgerBtn.setAttribute('aria-expanded', String(isOpen));
      burgerBtn.textContent = isOpen ? '✕' : '☰';
    });
  }

  enableInstantNav();
}

function enableInstantNav() {
  if (
    typeof HTMLScriptElement === 'undefined' ||
    typeof HTMLScriptElement.supports !== 'function' ||
    !HTMLScriptElement.supports('speculationrules')
  ) {
    return;
  }
  if (document.querySelector('script[type="speculationrules"]')) return;

  const specScript = document.createElement('script');
  specScript.type = 'speculationrules';
  specScript.textContent = JSON.stringify({
    prerender: [
      {
        where: { selector_matches: '.header__link' },
        eagerness: 'moderate',
      },
    ],
    prefetch: [
      {
        where: { selector_matches: '.header__link, .footer__link, .hero__actions a' },
        eagerness: 'eager',
      },
    ],
  });
  document.head.appendChild(specScript);
}

function applyTheme(theme) {
  if (theme === 'dark') {
    document.body.classList.add('page_theme_dark');
    document.documentElement.classList.remove('theme-light');
  } else {
    document.body.classList.remove('page_theme_dark');
    document.documentElement.classList.add('theme-light');
  }
}

function updateThemeButton(btn, theme) {
  const isDark = theme === 'dark';
  btn.textContent = isDark ? '☀ Светлая' : '☾ Тёмная';
  btn.setAttribute('aria-pressed', String(isDark));
}

export function getChartColors() {
  const isDark = document.body.classList.contains('page_theme_dark');
  return {
    text: isDark ? '#cbd5e1' : '#334155',
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
  };
}
