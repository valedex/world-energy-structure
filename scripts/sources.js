import { fetchJson, formatNumber } from './api.js';
import { initCommonUI, getChartColors } from './ui.js';

let sourcesList = [];
let yearsList = [];
let selectedCategory = 'all';
let selectedYear = 2023;
let mixChart = null;
let compareChart = null;

function badgeClass(category) {
  if (category === 'renewable') return 'badge_type_renewable';
  if (category === 'low-carbon') return 'badge_type_nuclear';
  return 'badge_type_fossil';
}

function renderSourceCards() {
  const container = document.getElementById('sources-cards');
  const filtered =
    selectedCategory === 'all'
      ? sourcesList
      : sourcesList.filter((s) => s.category === selectedCategory);

  container.innerHTML = filtered
    .map(
      (s) => `
      <article class="card">
        <div class="card__top">
          <h3 class="card__title">${s.name}</h3>
          <span class="badge ${badgeClass(s.category)}">${s.categoryLabel}</span>
        </div>
        <p class="card__text">${s.description}</p>
        <p class="card__text"><strong>Ключевые потребители:</strong> ${s.leaders.join(', ')}</p>
        <div class="card__metrics">
          <div><span class="card__metric-label">Объём (2023)</span><span class="card__metric-value">${formatNumber(s.twh2023)} ТВт·ч</span></div>
          <div><span class="card__metric-label">Доля в балансе</span><span class="card__metric-value">${formatNumber(s.share2023, 1)}%</span></div>
          <div><span class="card__metric-label">CAGR (10 лет)</span><span class="card__metric-value">${s.cagr10y > 0 ? '+' : ''}${formatNumber(s.cagr10y, 1)}% / год</span></div>
          <div><span class="card__metric-label">След CO₂ (IPCC)</span><span class="card__metric-value">${s.co2Intensity} г/кВт·ч</span></div>
        </div>
      </article>`
    )
    .join('');
}

function renderYearMixChart() {
  const row = yearsList.find((y) => y.year === selectedYear) || yearsList[yearsList.length - 1];
  const themeColors = getChartColors();
  document.getElementById('year-display').textContent = String(row.year);
  document.getElementById('year-summary').textContent =
    `Всего: ${formatNumber(row.total)} ТВт·ч · Ископаемые: ${formatNumber(row.fossil_share, 1)}% · ВИЭ: ${formatNumber(row.renewables_share, 1)}%`;

  const labels = sourcesList.map((s) => s.shortName);
  const values = sourcesList.map((s) => row[s.id]);
  const colors = sourcesList.map((s) => s.color);

  const ctx = document.getElementById('sources-mix-chart');
  if (mixChart) mixChart.destroy();
  mixChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: colors, borderWidth: 2, borderColor: '#ffffff' }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: themeColors.text, boxWidth: 12 } },
        tooltip: {
          callbacks: {
            label: (c) => {
              const pct = ((c.parsed / row.total) * 100).toFixed(1);
              return ` ${c.label}: ${formatNumber(c.parsed)} ТВт·ч (${pct}%)`;
            },
          },
        },
      },
    },
  });
}

function renderCompareChart() {
  const themeColors = getChartColors();
  const ctx = document.getElementById('sources-compare-chart');
  if (compareChart) compareChart.destroy();

  compareChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sourcesList.map((s) => s.shortName),
      datasets: [
        {
          label: '2000 год (ТВт·ч)',
          data: sourcesList.map((s) => s.twh2000),
          backgroundColor: 'rgba(100, 116, 139, 0.65)',
          borderRadius: 4,
        },
        {
          label: '2023 год (ТВт·ч)',
          data: sourcesList.map((s) => s.twh2023),
          backgroundColor: sourcesList.map((s) => s.color),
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
      plugins: {
        legend: { position: 'bottom', labels: { color: themeColors.text } },
      },
    },
  });
}

async function init() {
  initCommonUI();
  try {
    const [srcData, trendData] = await Promise.all([
      fetchJson('./data/sources.json'),
      fetchJson('./data/global-trends.json'),
    ]);
    sourcesList = srcData.sources;
    yearsList = trendData.years;

    renderSourceCards();
    renderYearMixChart();
    renderCompareChart();

    document.querySelectorAll('[data-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCategory = btn.dataset.category;
        document.querySelectorAll('[data-category]').forEach((b) => {
          b.classList.toggle('button_variant_primary', b === btn);
          b.classList.toggle('button_variant_ghost', b !== btn);
        });
        renderSourceCards();
      });
    });

    const slider = document.getElementById('year-slider');
    slider.addEventListener('input', (e) => {
      selectedYear = Number(e.target.value);
      renderYearMixChart();
    });

    window.addEventListener('energyscope:themechange', () => {
      renderYearMixChart();
      renderCompareChart();
    });
  } catch (err) {
    console.error(err);
  }
}

init();
