import { fetchJson, formatNumber } from './api.js';
import { initCommonUI, getChartColors, onThemeChange, setPageCleanup } from './ui.js';

let sourcesList = [];
let yearsList = [];
let selectedCategory = 'all';
let selectedYear = 2023;
let mixChart = null;
let compareChart = null;
let playTimer = null;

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

function renderSourcesTable() {
  const tbody = document.getElementById('sources-summary-tbody');
  if (!tbody) return;
  tbody.innerHTML = sourcesList
    .map(
      (s) => `
      <tr class="data-table__row">
        <td class="data-table__cell"><strong>${s.name}</strong></td>
        <td class="data-table__cell"><span class="badge ${badgeClass(s.category)}">${s.categoryLabel}</span></td>
        <td class="data-table__cell data-table__cell_num">${formatNumber(s.twh2000)}</td>
        <td class="data-table__cell data-table__cell_num">${formatNumber(s.twh2023)}</td>
        <td class="data-table__cell data-table__cell_num"><strong>${formatNumber(s.share2023, 1)}%</strong></td>
        <td class="data-table__cell data-table__cell_num">${s.cagr10y > 0 ? '+' : ''}${formatNumber(s.cagr10y, 1)}%</td>
        <td class="data-table__cell data-table__cell_num">${s.co2Intensity}</td>
        <td class="data-table__cell">${s.lcoe}</td>
      </tr>`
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
  if (mixChart) {
    mixChart.data.datasets[0].data = values;
    mixChart.options.plugins.legend.labels.color = themeColors.text;
    mixChart.update();
    return;
  }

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
              const curRow = yearsList.find((y) => y.year === selectedYear) || yearsList[yearsList.length - 1];
              const pct = ((c.parsed / curRow.total) * 100).toFixed(1);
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

function togglePlayback(btn, slider) {
  if (playTimer) {
    clearInterval(playTimer);
    playTimer = null;
    btn.textContent = '▶ 2000→2023';
    btn.setAttribute('aria-pressed', 'false');
    return;
  }
  if (selectedYear >= 2023) selectedYear = 2000;
  btn.textContent = '❚❚ Пауза';
  btn.setAttribute('aria-pressed', 'true');
  slider.value = String(selectedYear);
  renderYearMixChart();

  playTimer = setInterval(() => {
    selectedYear += 1;
    if (selectedYear > 2023) {
      clearInterval(playTimer);
      playTimer = null;
      selectedYear = 2023;
      btn.textContent = '▶ 2000→2023';
      btn.setAttribute('aria-pressed', 'false');
    }
    slider.value = String(selectedYear);
    renderYearMixChart();
  }, 450);
}

export async function mount() {
  selectedCategory = 'all';
  selectedYear = 2023;
  if (playTimer) {
    clearInterval(playTimer);
    playTimer = null;
  }
  if (mixChart) {
    mixChart.destroy();
    mixChart = null;
  }
  if (compareChart) {
    compareChart.destroy();
    compareChart = null;
  }

  try {
    const [srcData, trendData] = await Promise.all([
      fetchJson('./data/sources.json'),
      fetchJson('./data/global-trends.json'),
    ]);
    sourcesList = srcData.sources;
    yearsList = trendData.years;

    renderSourceCards();
    renderSourcesTable();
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

    const playBtn = document.getElementById('year-play-btn');
    if (playBtn) {
      playBtn.addEventListener('click', () => togglePlayback(playBtn, slider));
    }

    onThemeChange(() => {
      if (mixChart) {
        mixChart.destroy();
        mixChart = null;
      }
      renderYearMixChart();
      renderCompareChart();
    });

    setPageCleanup(() => {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
      }
      if (mixChart) {
        mixChart.destroy();
        mixChart = null;
      }
      if (compareChart) {
        compareChart.destroy();
        compareChart = null;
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
