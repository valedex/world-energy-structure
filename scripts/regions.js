import { fetchJson, formatNumber } from './api.js';
import { initCommonUI, getChartColors } from './ui.js';

let regionsList = [];
let growthChart = null;
let structureChart = null;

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

function renderCharts() {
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

  const ctx2 = document.getElementById('regions-structure-chart');
  if (structureChart) structureChart.destroy();
  structureChart = new Chart(ctx2, {
    type: 'bar',
    data: {
      labels: regionsList.map((r) => r.name.replace('Азиатско-Тихоокеанский регион', 'АТР')),
      datasets: [
        { label: 'Нефть', data: regionsList.map((r) => r.oil), backgroundColor: '#334155' },
        { label: 'Уголь', data: regionsList.map((r) => r.coal), backgroundColor: '#78350F' },
        { label: 'Газ', data: regionsList.map((r) => r.gas), backgroundColor: '#D97706' },
        { label: 'АЭС', data: regionsList.map((r) => r.nuclear), backgroundColor: '#7C3AED' },
        {
          label: 'ВИЭ (гидро, ветер, солнце, био)',
          data: regionsList.map((r) => r.hydro + r.wind + r.solar + r.other_renewables),
          backgroundColor: '#0D9488',
        },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true, ticks: { color: themeColors.text }, grid: { color: themeColors.grid } },
        y: { stacked: true, ticks: { color: themeColors.text }, grid: { display: false } },
      },
      plugins: { legend: { position: 'bottom', labels: { color: themeColors.text } } },
    },
  });
}

async function init() {
  initCommonUI();
  try {
    const data = await fetchJson('./data/regions.json');
    regionsList = data.regions;
    renderRegionCards();
    renderCharts();
    window.addEventListener('energyscope:themechange', renderCharts);
  } catch (err) {
    console.error(err);
  }
}

init();
