/**
 * Модуль управления состоянием пользователя в localStorage.
 */
const STORAGE_KEYS = {
  THEME: 'energyscope_theme',
  BOOKMARKS: 'energyscope_bookmarks',
  COUNTRY_FILTERS: 'energyscope_country_filters',
  CALC_HISTORY: 'energyscope_calc_history',
  FEEDBACK_DRAFT: 'energyscope_feedback_draft',
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Игнорируем переполнение или приватный режим браузера
  }
}

export const storage = {
  getTheme() {
    try {
      return localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
    } catch {
      return 'light';
    }
  },
  setTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // noop
    }
  },
  getBookmarks() {
    return readJson(STORAGE_KEYS.BOOKMARKS, ['CHN', 'USA', 'RUS', 'DEU', 'MDA']);
  },
  setBookmarks(list) {
    writeJson(STORAGE_KEYS.BOOKMARKS, list);
  },
  getCountryFilters() {
    return readJson(STORAGE_KEYS.COUNTRY_FILTERS, {
      search: '',
      region: 'all',
      source: 'all',
      minRenewables: 0,
      onlyBookmarked: false,
      onlyPrimary: false,
      sortBy: 'totalTwh',
      sortDir: 'desc',
      pageSize: 10,
    });
  },
  setCountryFilters(filters) {
    writeJson(STORAGE_KEYS.COUNTRY_FILTERS, filters);
  },
  getCalcHistory() {
    return readJson(STORAGE_KEYS.CALC_HISTORY, []);
  },
  setCalcHistory(history) {
    writeJson(STORAGE_KEYS.CALC_HISTORY, history.slice(0, 8));
  },
  getFeedbackDraft() {
    return readJson(STORAGE_KEYS.FEEDBACK_DRAFT, null);
  },
  setFeedbackDraft(draft) {
    writeJson(STORAGE_KEYS.FEEDBACK_DRAFT, draft);
  },
  clearFeedbackDraft() {
    try {
      localStorage.removeItem(STORAGE_KEYS.FEEDBACK_DRAFT);
    } catch {
      // noop
    }
  },
};
