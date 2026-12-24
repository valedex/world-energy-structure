/**
 * Модуль асинхронной загрузки данных датасета через Fetch API с кэшированием в памяти.
 */
const dataCache = new Map();

export async function fetchJson(relativePath) {
  if (dataCache.has(relativePath)) {
    return dataCache.get(relativePath);
  }
  const response = await fetch(relativePath, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Ошибка загрузки ${relativePath}: HTTP ${response.status}`);
  }
  const data = await response.json();
  dataCache.set(relativePath, data);
  return data;
}

export function formatNumber(value, decimals = 0) {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
