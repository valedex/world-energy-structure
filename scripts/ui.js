import { fetchJson } from './api.js';
import { storage } from './storage.js';

const PAGE_MAP = {
  'index.html': './home.js',
  'sources.html': './sources.js',
  'countries.html': './countries.js',
  'regions.html': './regions.js',
  'calculator.html': './calculator.js',
  'methodology.html': './methodology.js',
  'about.html': './about.js',
};

const htmlCache = new Map();
let uiInitialized = false;
let activeThemeHandler = null;
let activeCleanup = null;
let isNavigating = false;

export function onThemeChange(handler) {
  activeThemeHandler = handler;
}

export function setPageCleanup(fn) {
  activeCleanup = fn;
}

function resolvePageFile(urlObj) {
  const path = urlObj.pathname;
  const last = path.split('/').pop();
  if (!last || last === '') return 'index.html';
  return PAGE_MAP[last] ? last : null;
}

function updateActiveNav(pageFile) {
  document.querySelectorAll('.header__link').forEach((link) => {
    const hrefFile = link.getAttribute('href')?.split('/').pop() || 'index.html';
    const isActive = hrefFile === pageFile;
    link.classList.toggle('header__link_active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

async function fetchHtmlCached(urlHref) {
  if (htmlCache.has(urlHref)) return htmlCache.get(urlHref);
  const res = await fetch(urlHref, { headers: { Accept: 'text/html' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  htmlCache.set(urlHref, text);
  return text;
}

function prefetchAllResources() {
  const run = () => {
    // Предзагружаем все 4 JSON-файла в кэш api.js
    ['./data/global-trends.json', './data/countries.json', './data/regions.json', './data/sources.json'].forEach((p) => {
      fetchJson(p).catch(() => {});
    });
    // Предзагружаем HTML и ES-модули всех 7 страниц в память для мгновенных переходов
    Object.entries(PAGE_MAP).forEach(([file, modPath]) => {
      const targetUrl = new URL(`./${file}`, window.location.href).href;
      if (!htmlCache.has(targetUrl)) {
        fetchHtmlCached(targetUrl).catch(() => {});
      }
      import(modPath).catch(() => {});
    });
  };
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: 1200 });
  } else {
    setTimeout(run, 300);
  }
}

async function softNavigate(targetHref, pushHistory = true) {
  if (isNavigating) return;
  const targetUrl = new URL(targetHref, window.location.href);
  if (targetUrl.origin !== window.location.origin) {
    window.location.href = targetHref;
    return;
  }
  const pageFile = resolvePageFile(targetUrl);
  if (!pageFile) {
    window.location.href = targetHref;
    return;
  }

  isNavigating = true;
  try {
    const htmlText = await fetchHtmlCached(targetUrl.href);
    const parsed = new DOMParser().parseFromString(htmlText, 'text/html');
    const newMain = parsed.querySelector('#main-content');
    const currentMain = document.querySelector('#main-content');
    if (!newMain || !currentMain) {
      window.location.href = targetHref;
      return;
    }

    // Очистка ресурсов и графиков предыдущей страницы
    if (typeof activeCleanup === 'function') {
      try {
        activeCleanup();
      } catch {
        // noop
      }
    }
    activeCleanup = null;
    activeThemeHandler = null;

    // Закрываем мобильное меню, если открыто
    const navEl = document.getElementById('primary-nav');
    const burgerBtn = document.getElementById('nav-toggle');
    if (navEl && navEl.classList.contains('header__nav_open')) {
      navEl.classList.remove('header__nav_open');
      if (burgerBtn) {
        burgerBtn.setAttribute('aria-expanded', 'false');
        burgerBtn.textContent = '☰';
      }
    }

    // Мгновенная подмена содержимого без перезагрузки документа и стилей
    currentMain.innerHTML = newMain.innerHTML;
    document.title = parsed.title;
    updateActiveNav(pageFile);

    if (pushHistory && targetUrl.href !== window.location.href) {
      window.history.pushState({ pageFile }, parsed.title, targetUrl.href);
    }

    window.scrollTo({ top: 0, behavior: 'instant' });

    // Монтирование контроллера новой страницы
    const mod = await import(PAGE_MAP[pageFile]);
    if (typeof mod.mount === 'function') {
      await mod.mount();
    }
  } catch (err) {
    console.error('Soft navigation fallback:', err);
    window.location.href = targetHref;
  } finally {
    isNavigating = false;
  }
}

/**
 * Общая инициализация интерфейса: тема, мобильное меню и бесшовная клиентская навигация.
 */
export function initCommonUI(mountFn = null) {
  if (!uiInitialized) {
    uiInitialized = true;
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
        if (typeof activeThemeHandler === 'function') {
          activeThemeHandler(nextTheme);
        }
      });
    }

    const burgerBtn = document.getElementById('nav-toggle');
    const navEl = document.getElementById('primary-nav');
    if (burgerBtn && navEl) {
      burgerBtn.addEventListener('click', () => {
        const isOpen = navEl.classList.toggle('header__nav_open');
        burgerBtn.setAttribute('aria-expanded', String(isOpen));
        burgerBtn.textContent = isOpen ? '✕' : '☰';
      });
    }

    // Сохраняем текущую страницу в кэше
    htmlCache.set(window.location.href, document.documentElement.outerHTML);

    // Перехват кликов по внутренним ссылкам сайта (0 мс переход без перезагрузки)
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target.closest('a[href]');
      if (!anchor) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('http://') || rawHref.startsWith('https://')) return;
      if (!rawHref.endsWith('.html')) return;

      const resolved = new URL(rawHref, window.location.href);
      if (resolved.href === window.location.href) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      e.preventDefault();
      softNavigate(resolved.href, true);
    });

    // Поддержка кнопок «Назад» и «Вперёд» браузера
    window.addEventListener('popstate', () => {
      softNavigate(window.location.href, false);
    });

    prefetchAllResources();
  }

  if (typeof mountFn === 'function') {
    mountFn();
  }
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
