import { fetchJson, formatNumber } from './api.js';
import { initCommonUI, getChartColors, onThemeChange, setPageCleanup } from './ui.js';

let regionsList = [];
let growthChart = null;
let structureChart = null;
let structureMode = 'twh';

function renderRegionCards() {
  const container = document.getElementById('regions-cards');
  container.innerHTML = regionsList
    .map(
      (r) => `
      <article class="card">
        <div class="card__top">
          <h3 class="card__title">${r.name}</h3>
          <span class="badge ${r.renewablesShare >= 20 ? 'badge_type_renewable' : 'badge_type_fossil'}">${formatNumber(r.globalShare, 1)}% мира</span>
        </div>
        <p class="card__text">${r.insight}</p>
        <p class="card__text"><strong>Ведущие экономики:</strong> ${r.topCountries.join(', ')}</p>
        <div class="card__metrics">
          <div><span class="card__metric-label">Объём (2023)</span><span class="card__metric-value">${formatNumber(r.twh2023)} ТВт·ч</span></div>
          <div><span class="card__metric-label">На душу населения</span><span class="card__metric-value">${formatNumber(r.perCapitaKwh)} кВт·ч</span></div>
          <div><span class="card__metric-label">Ископаемое топливо</span><span class="card__metric-value">${formatNumber(r.fossilShare, 1)}%</span></div>
          <div><span class="card__metric-label">Доля ВИЭ</span><span class="card__metric-value">${formatNumber(r.renewablesShare, 1)}%</span></div>
        </div>
      </article>`
    )
    .join('');
}

function renderGrowthChart() {
  const themeColors = getChartColors();
  const ctx1 = document.getElementById('regions-growth-chart');
  if (growthChart) growthChart.destroy();
  growthChart = new Chart(ctx1, {
    type: 'bar',
    data: {
      labels: regionsList.map((r) => r.name.replace('Азиатско-Тихоокеанский регион', 'АТР')),
      datasets: [
        {
          label: '2000 год (ТВт·ч)',
          data: regionsList.map((r) => r.twh2000),
          backgroundColor: 'rgba(100, 116, 139, 0.7)',
          borderRadius: 4,
        },
        {
          label: '2023 год (ТВт·ч)',
          data: regionsList.map((r) => r.twh2023),
          backgroundColor: '#0d9488',
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: themeColors.text }, grid: { display: false } },
        y: {
          ticks: { color: themeColors.text, callback: (v) => formatNumber(v) },
          grid: { color: themeColors.grid },
        },
      },
      plugins: { legend: { position: 'bottom', labels: { color: themeColors.text } } },
    },
  });
}

function renderStructureChart() {
  const themeColors = getChartColors();
  const ctx2 = document.getElementById('regions-structure-chart');
  if (structureChart) structureChart.destroy();

  const labels = regionsList.map((r) => r.name.replace('Азиатско-Тихоокеанский регион', 'АТР'));

  if (structureMode === 'percap') {
    structureChart = new Chart(ctx2, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Потребление на душу населения (кВт·ч / чел.)',
            data: regionsList.map((r) => r.perCapitaKwh),
            backgroundColor: ['#0d9488', '#0284c7', '#2563eb', '#d97706', '#78350f', '#16a34a', '#64748b'],
            borderRadius: 5,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: themeColors.text, callback: (v) => formatNumber(v) }, grid: { color: themeColors.grid } },
          y: { ticks: { color: themeColors.text }, grid: { display: false } },
        },
        plugins: { legend: { position: 'bottom', labels: { color: themeColors.text } } },
      },
    });
    return;
  }

  const val = (r, field) => {
    const raw =
      field === 'renew'
        ? r.hydro + r.wind + r.solar + r.other_renewables
        : r[field];
    return structureMode === 'share' ? Number(((raw / r.twh2023) * 100).toFixed(1)) : raw;
  };

  structureChart = new Chart(ctx2, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Нефть', data: regionsList.map((r) => val(r, 'oil')), backgroundColor: '#334155' },
        { label: 'Уголь', data: regionsList.map((r) => val(r, 'coal')), backgroundColor: '#78350F' },
        { label: 'Газ', data: regionsList.map((r) => val(r, 'gas')), backgroundColor: '#D97706' },
        { label: 'АЭС', data: regionsList.map((r) => val(r, 'nuclear')), backgroundColor: '#7C3AED' },
        { label: 'ВИЭ (гидро, ветер, солнце, био)', data: regionsList.map((r) => val(r, 'renew')), backgroundColor: '#0D9488' },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          stacked: true,
          max: structureMode === 'share' ? 100 : undefined,
          ticks: {
            color: themeColors.text,
            callback: (v) => (structureMode === 'share' ? `${v}%` : formatNumber(v)),
          },
          grid: { color: themeColors.grid },
        },
        y: { stacked: true, ticks: { color: themeColors.text }, grid: { display: false } },
      },
      plugins: { legend: { position: 'bottom', labels: { color: themeColors.text } } },
    },
  });
}

export async function mount() {
  structureMode = 'twh';
  try {
    const data = await fetchJson('./data/regions.json');
    regionsList = data.regions;
    renderRegionCards();
    renderGrowthChart();
    renderStructureChart();

    document.querySelectorAll('[data-reg-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        structureMode = btn.dataset.regMode;
        document.querySelectorAll('[data-reg-mode]').forEach((b) => {
          b.classList.toggle('button_variant_primary', b === btn);
          b.classList.toggle('button_variant_ghost', b !== btn);
        });
        renderStructureChart();
      });
    });

    onThemeChange(() => {
      renderGrowthChart();
      renderStructureChart();
    });

    setPageCleanup(() => {
      if (growthChart) {
        growthChart.destroy();
        growthChart = null;
      }
      if (structureChart) {
        structureChart.destroy();
        structureChart = null;
      }
    });
  } catch (err) {
    console.error(err);
  }
}

if (!window.__energyscopeBooted) {
  window.__energyscopeBooted = true;
  initCommonUI(mount);
}
