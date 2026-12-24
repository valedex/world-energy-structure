import { fetchJson, formatNumber } from './api.js';
import { initCommonUI } from './ui.js';

async function init() {
  initCommonUI();
  const previewEl = document.getElementById('json-preview');
  const selectEl = document.getElementById('dataset-selector');

  async function loadSample(file) {
    try {
      const data = await fetchJson(`./data/${file}`);
      const sample = Array.isArray(data.countries)
        ? { year: data.year, total_records: data.countries.length, sample: data.countries.slice(0, 2) }
        : Array.isArray(data.years)
          ? { meta: data.meta, total_years: data.years.length, sample: [data.years[0], data.years[data.years.length - 1]] }
          : Array.isArray(data.regions)
            ? { total_regions: data.regions.length, sample: data.regions.slice(0, 2) }
            : { total_sources: data.sources.length, sample: data.sources.slice(0, 2) };

      previewEl.textContent = JSON.stringify(sample, null, 2);
    } catch (err) {
      previewEl.textContent = `Ошибка загрузки JSON: ${err.message}`;
    }
  }

  selectEl.addEventListener('change', (e) => loadSample(e.target.value));
  loadSample(selectEl.value);

  try {
    const [trends, countries] = await Promise.all([
      fetchJson('./data/global-trends.json'),
      fetchJson('./data/countries.json'),
    ]);
    document.getElementById('meta-years').textContent = String(trends.years.length);
    document.getElementById('meta-countries').textContent = String(countries.countries.length);
    const total35 = countries.countries.reduce((acc, c) => acc + c.totalTwh, 0);
    const world2023 = trends.years[trends.years.length - 1].total;
    document.getElementById('meta-coverage').textContent = `${formatNumber((total35 / world2023) * 100, 1)}%`;
  } catch (err) {
    console.error(err);
  }
}

init();
