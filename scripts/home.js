import { fetchJson, formatNumber } from './api.js';
import { initCommonUI, getChartColors, onThemeChange, setPageCleanup } from './ui.js';

let trendChart = null;
let allYears = [];
let currentRange = 2000;
let currentMode = 'twh';

const SERIES = [
  { key: 'oil', label: 'Нефть', color: '#334155' },
  { key: 'coal', label: 'Уголь', color: '#78350F' },
  { key: 'gas', label: 'Природный газ', color: '#D97706' },
  { key: 'hydro', label: 'Гидроэнергия', color: '#0284C7' },
  { key: 'nuclear', label: 'Атомная энергия', color: '#7C3AED' },
  { key: 'wind', label: 'Ветер', color: '#0D9488' },
  { key: 'solar', label: 'Солнце', color: '#F59E0B' },
  { key: 'other_renewables', label: 'Био и прочие ВИЭ', color: '#16A34A' },
];

function renderKpis(years) {
  const latest = years[years.length - 1];
  const base = years[0];
  const growthTotal = (((latest.total - base.total) / base.total) * 100).toFixed(1);

  document.getElementById('kpi-total').textContent = `${formatNumber(latest.total)} ТВт·ч`;
  document.getElementById('kpi-total-delta').textContent = `+${growthTotal}% к ${base.year} г. (+${latest.yoy_growth}% за год)`;

  document.getElementById('kpi-fossil').textContent = `${formatNumber(latest.fossil_share, 1)}%`;
  document.getElementById('kpi-fossil-delta').textContent = `Снижение с ${formatNumber(base.fossil_share, 1)}% в ${base.year} г.`;

  document.getElementById('kpi-renewables').textContent = `${formatNumber(latest.renewables_share, 1)}%`;
  document.getElementById('kpi-renewables-delta').textContent = `Рост почти в 2 раза с ${formatNumber(base.renewables_share, 1)}% в ${base.year} г.`;

  document.getElementById('kpi-lowcarbon').textContent = `${formatNumber(latest.low_carbon_share, 1)}%`;
  document.getElementById('kpi-lowcarbon-delta').textContent = `ВИЭ + АЭС: ${formatNumber(latest.total - latest.oil - latest.coal - latest.gas)} ТВт·ч`;
}

function renderChart() {
  const filtered = allYears.filter((item) => item.year >= currentRange);
  const labels = filtered.map((item) => String(item.year));
  const themeColors = getChartColors();

  const datasets = SERIES.map((s) => ({
    label: s.label,
    data: filtered.map((row) =>
      currentMode === 'twh'
        ? row[s.key]
        : Number(((row[s.key] / row.total) * 100).toFixed(2))
    ),
    borderColor: s.color,
    backgroundColor: `${s.color}cc`,
    fill: true,
    tension: 0.25,
    pointRadius: 2,
  }));

  const ctx = document.getElementById('global-trend-chart');
  if (trendChart) {
    trendChart.destroy();
  }

  trendChart = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          ticks: { color: themeColors.text },
          grid: { color: themeColors.grid },
        },
        y: {
          stacked: true,
          max: currentMode === 'share' ? 100 : undefined,
          ticks: {
            color: themeColors.text,
            callback: (val) => (currentMode === 'share' ? `${val}%` : `${formatNumber(val)}`),
          },
          grid: { color: themeColors.grid },
          title: {
            display: true,
            text: currentMode === 'share' ? 'Доля в первичном энергобалансе, %' : 'Потребление первичной энергии, ТВт·ч',
            color: themeColors.text,
          },
        },
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: themeColors.text, boxWidth: 12, padding: 14 },
        },
        tooltip: {
          callbacks: {
            label: (context) => {
              const suffix = currentMode === 'share' ? '%' : ' ТВт·ч';
              return ` ${context.dataset.label}: ${formatNumber(context.parsed.y, currentMode === 'share' ? 1 : 0)}${suffix}`;
            },
          },
        },
      },
    },
  });
}

function renderTopCountries(countries) {
  const container = document.getElementById('home-top-countries');
  if (!container) return;
  const top6 = countries.slice(0, 6);
  container.innerHTML = top6
    .map(
      (c) => `
      <article class="card">
        <div class="card__top">
          <h3 class="card__title">${c.name} (${c.iso})</h3>
          <span class="badge ${c.renewablesShare >= 15 ? 'badge_type_renewable' : 'badge_type_fossil'}">${c.dominantSource}</span>
        </div>
        <p class="card__text">Регион: ${c.region}. Изменение потребления с 2015 г.: <strong>${c.change2015 > 0 ? '+' : ''}${formatNumber(c.change2015, 1)}%</strong>.</p>
        <div class="progress-bar" aria-label="Структура баланса ${c.name}">
          <span class="progress-bar__segment" style="width:${c.fossilShare}%; background:#475569" title="Ископаемые: ${c.fossilShare}%"></span>
          <span class="progress-bar__segment" style="width:${c.renewablesShare}%; background:#0d9488" title="ВИЭ: ${c.renewablesShare}%"></span>
          <span class="progress-bar__segment" style="width:${Math.max(0, 100 - c.fossilShare - c.renewablesShare).toFixed(1)}%; background:#7c3aed" title="АЭС"></span>
        </div>
        <div class="card__metrics">
          <div><span class="card__metric-label">Всего (2023)</span><span class="card__metric-value">${formatNumber(c.totalTwh)} ТВт·ч</span></div>
          <div><span class="card__metric-label">Доля ВИЭ</span><span class="card__metric-value">${formatNumber(c.renewablesShare, 1)}%</span></div>
        </div>
      </article>`
    )
    .join('');
}

export async function mount() {
  currentRange = 2000;
  currentMode = 'twh';
  try {
    const [trendsData, countriesData] = await Promise.all([
      fetchJson('./data/global-trends.json'),
      fetchJson('./data/countries.json'),
    ]);
    allYears = trendsData.years;
    renderKpis(allYears);
    renderChart();
    renderTopCountries(countriesData.countries);

    document.querySelectorAll('[data-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentRange = Number(btn.dataset.range);
        document.querySelectorAll('[data-range]').forEach((b) => {
          b.classList.toggle('button_variant_primary', b === btn);
          b.classList.toggle('button_variant_ghost', b !== btn);
        });
        renderChart();
      });
    });

    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentMode = btn.dataset.mode;
        document.querySelectorAll('[data-mode]').forEach((b) => {
          b.classList.toggle('button_variant_primary', b === btn);
          b.classList.toggle('button_variant_ghost', b !== btn);
        });
        renderChart();
      });
    });

    onThemeChange(renderChart);
    setPageCleanup(() => {
      if (trendChart) {
        trendChart.destroy();
        trendChart = null;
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
