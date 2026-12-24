import { fetchJson, formatNumber } from './api.js';
import { storage } from './storage.js';
import { initCommonUI, getChartColors, onThemeChange, setPageCleanup } from './ui.js';

let countries = [];
let projectionChart = null;
let breakdownChart = null;
let lastResultText = '';

function setFieldError(inputId, errorId, message) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errorId);
  if (message) {
    input.classList.add('form__control_invalid');
    input.setAttribute('aria-invalid', 'true');
    err.textContent = message;
  } else {
    input.classList.remove('form__control_invalid');
    input.setAttribute('aria-invalid', 'false');
    err.textContent = '';
  }
}

function renderHistory() {
  const history = storage.getCalcHistory();
  const listEl = document.getElementById('calc-history');
  const clearBtn = document.getElementById('clear-history-btn');
  if (clearBtn) clearBtn.hidden = history.length === 0;

  if (!history.length) {
    listEl.innerHTML =
      '<p class="card__text">Сохранённых расчётов пока нет. Выполните расчёт, и результат автоматически сохранится в <code>localStorage</code>.</p>';
    return;
  }
  listEl.innerHTML = history
    .map(
      (item, idx) => `
      <div class="card" style="padding:14px;">
        <div class="card__top">
          <strong>${item.countryName} · ${formatNumber(item.kwh)} кВт·ч/год</strong>
          <button type="button" class="button button_size_sm button_variant_ghost" data-del="${idx}">Удалить</button>
        </div>
        <p class="card__text">CO₂: <strong>${formatNumber(item.co2Tons, 2)} т/год</strong> · Эквивалент: ${formatNumber(item.toe, 2)} т н.э. · Свои ВИЭ: ${item.customRenew}% (${item.date})</p>
      </div>`
    )
    .join('');

  listEl.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = storage.getCalcHistory().filter((_, i) => i !== Number(btn.dataset.del));
      storage.setCalcHistory(next);
      renderHistory();
    });
  });
}

function renderBreakdownChart(country, customRenew) {
  const ctx = document.getElementById('calc-breakdown-chart');
  if (!ctx) return;
  if (breakdownChart) breakdownChart.destroy();
  const themeColors = getChartColors();

  const gridPart = (100 - customRenew) / 100;
  const fossilPct = Number((country.fossilShare * gridPart).toFixed(1));
  const gridRenewPct = Number((country.renewablesShare * gridPart).toFixed(1));
  const nuclearPct = Number((Math.max(0, country.lowCarbonShare - country.renewablesShare) * gridPart).toFixed(1));
  const userRenewPct = Number(customRenew.toFixed(1));

  breakdownChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Ископаемое топливо (сеть)', 'ВИЭ энергосети', 'АЭС энергосети', 'Собственные ВИЭ / сертификаты'],
      datasets: [
        {
          data: [fossilPct, gridRenewPct, nuclearPct, userRenewPct],
          backgroundColor: ['#475569', '#0284c7', '#7c3aed', '#0d9488'],
          borderWidth: 2,
          borderColor: '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: themeColors.text, boxWidth: 11, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (c) => ` ${c.label}: ${formatNumber(c.parsed, 1)}%`,
          },
        },
      },
    },
  });
}

function runFootprintCalc(saveToStorage = true) {
  const iso = document.getElementById('calc-country').value;
  const rawVal = document.getElementById('calc-consumption').value.trim();
  const unit = document.getElementById('calc-unit').value;
  const customRenewRaw = document.getElementById('calc-renew').value.trim();

  let valid = true;
  const numVal = Number(rawVal);
  if (!rawVal || Number.isNaN(numVal) || numVal <= 0 || numVal > 100000000) {
    setFieldError('calc-consumption', 'err-consumption', 'Введите положительное число от 1 до 100 000 000.');
    valid = false;
  } else {
    setFieldError('calc-consumption', 'err-consumption', '');
  }

  const customRenew = Number(customRenewRaw);
  if (customRenewRaw === '' || Number.isNaN(customRenew) || customRenew < 0 || customRenew > 100) {
    setFieldError('calc-renew', 'err-renew', 'Доля ВИЭ должна быть в диапазоне от 0 до 100%.');
    valid = false;
  } else {
    setFieldError('calc-renew', 'err-renew', '');
  }

  if (!valid) return;

  const country = countries.find((c) => c.iso === iso) || countries[0];
  const kwh = unit === 'mwh' ? numVal * 1000 : numVal;
  const gridFactor = country.carbonIntensity * (1 - customRenew / 100) + 25 * (customRenew / 100);
  const co2Tons = (kwh * gridFactor) / 1_000_000;
  const gj = kwh * 0.0036;
  const toe = kwh * 0.000086;
  const worldAvgCo2 = (kwh * 436) / 1_000_000;
  const diffPct = ((co2Tons - worldAvgCo2) / worldAvgCo2) * 100;

  document.getElementById('res-co2').textContent = `${formatNumber(co2Tons, 2)} т CO₂`;
  document.getElementById('res-gj').textContent = `${formatNumber(gj, 2)} ГДж`;
  document.getElementById('res-toe').textContent = `${formatNumber(toe, 2)} т н.э.`;
  document.getElementById('res-vs-world').textContent =
    `${diffPct > 0 ? '+' : ''}${formatNumber(diffPct, 1)}% к среднемировому уровню (${formatNumber(worldAvgCo2, 2)} т)`;

  lastResultText = `ЭнергоАтлас | Страна: ${country.name} (${country.iso}) | Расход: ${formatNumber(kwh)} кВт·ч/год | Свои ВИЭ: ${customRenew}% | Выбросы: ${formatNumber(co2Tons, 2)} т CO₂ | Эквивалент: ${formatNumber(gj, 2)} ГДж / ${formatNumber(toe, 2)} т н.э.`;

  renderBreakdownChart(country, customRenew);

  if (saveToStorage) {
    const history = storage.getCalcHistory();
    history.unshift({
      countryName: country.name,
      kwh,
      co2Tons,
      toe,
      customRenew,
      date: new Date().toLocaleDateString('ru-RU'),
    });
    storage.setCalcHistory(history);
    renderHistory();
  }
}

function renderScenarioChart() {
  const renewGrowth = Number(document.getElementById('sim-renew-growth').value);
  const coalDrop = Number(document.getElementById('sim-coal-drop').value);
  document.getElementById('sim-renew-label').textContent = `+${renewGrowth}% / год`;
  document.getElementById('sim-coal-label').textContent = `-${coalDrop}% / год`;

  const years = [];
  const fossilSeries = [];
  const renewSeries = [];
  const nuclearSeries = [];

  let coal = 45319;
  let oilGas = 94990;
  let renew = 25253;
  const nuclear = 6677;
  let fossil = coal + oilGas;

  for (let y = 2023; y <= 2035; y += 1) {
    years.push(String(y));
    const total = coal + oilGas + renew + nuclear;
    fossilSeries.push(Number((((coal + oilGas) / total) * 100).toFixed(1)));
    renewSeries.push(Number(((renew / total) * 100).toFixed(1)));
    nuclearSeries.push(Number(((nuclear / total) * 100).toFixed(1)));

    coal = coal * (1 - coalDrop / 100);
    oilGas = oilGas * 1.003;
    renew = renew * (1 + renewGrowth / 100);
    fossil = coal + oilGas;
  }

  document.getElementById('sim-summary').textContent =
    `Прогноз на 2035 год: доля ВИЭ достигнет ${renewSeries[renewSeries.length - 1]}%, доля ископаемого топлива снизится до ${fossilSeries[fossilSeries.length - 1]}% (объём углеводородов: ${formatNumber(Math.round(fossil))} ТВт·ч).`;

  const ctx = document.getElementById('scenario-chart');
  if (projectionChart) projectionChart.destroy();
  const themeColors = getChartColors();

  projectionChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [
        {
          label: 'Ископаемое топливо (%)',
          data: fossilSeries,
          borderColor: '#475569',
          backgroundColor: 'rgba(71, 85, 105, 0.15)',
          fill: true,
          tension: 0.25,
        },
        {
          label: 'ВИЭ (%)',
          data: renewSeries,
          borderColor: '#0d9488',
          backgroundColor: 'rgba(13, 148, 136, 0.22)',
          fill: true,
          tension: 0.25,
        },
        {
          label: 'Атомная энергия (%)',
          data: nuclearSeries,
          borderColor: '#7c3aed',
          borderDash: [6, 4],
          tension: 0.25,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: themeColors.text }, grid: { color: themeColors.grid } },
        y: {
          min: 0,
          max: 100,
          ticks: { color: themeColors.text, callback: (v) => `${v}%` },
          grid: { color: themeColors.grid },
        },
      },
      plugins: { legend: { position: 'bottom', labels: { color: themeColors.text } } },
    },
  });
}

export async function mount() {
  try {
    const data = await fetchJson('./data/countries.json');
    countries = data.countries;

    const select = document.getElementById('calc-country');
    select.innerHTML = '';
    const featuredIsos = ['RUS', 'MDA', 'BLR', 'UKR', 'KAZ', 'CHN', 'USA', 'IND', 'DEU', 'FRA', 'NOR', 'ISL', 'BRA', 'JPN', 'GBR'];

    const grpPopular = document.createElement('optgroup');
    grpPopular.label = 'Ключевые и популярные страны';
    featuredIsos.forEach((iso) => {
      const c = countries.find((x) => x.iso === iso);
      if (!c) return;
      const opt = document.createElement('option');
      opt.value = c.iso;
      opt.textContent = `${c.name} (${c.carbonIntensity} г CO₂/кВт·ч)`;
      if (c.iso === 'RUS') opt.selected = true;
      grpPopular.appendChild(opt);
    });
    select.appendChild(grpPopular);

    const grpAll = document.createElement('optgroup');
    grpAll.label = `Все страны мира (${countries.length}, А–Я)`;
    [...countries]
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      .forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.iso;
        opt.textContent = `${c.name} (${c.iso} · ${c.carbonIntensity} г CO₂/кВт·ч)`;
        grpAll.appendChild(opt);
      });
    select.appendChild(grpAll);

    document.getElementById('footprint-form').addEventListener('submit', (e) => {
      e.preventDefault();
      runFootprintCalc(true);
    });

    select.addEventListener('change', () => runFootprintCalc(false));

    const clearBtn = document.getElementById('clear-history-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        storage.setCalcHistory([]);
        renderHistory();
      });
    }

    const copyBtn = document.getElementById('copy-result-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        if (!lastResultText) return;
        try {
          await navigator.clipboard.writeText(lastResultText);
          copyBtn.textContent = '✓ Скопировано';
          setTimeout(() => {
            copyBtn.textContent = 'Копировать отчёт';
          }, 1800);
        } catch {
          copyBtn.textContent = 'Недоступно';
        }
      });
    }

    document.getElementById('sim-renew-growth').addEventListener('input', renderScenarioChart);
    document.getElementById('sim-coal-drop').addEventListener('input', renderScenarioChart);

    runFootprintCalc(false);
    renderHistory();
    renderScenarioChart();

    onThemeChange(() => {
      renderScenarioChart();
      runFootprintCalc(false);
    });

    setPageCleanup(() => {
      if (projectionChart) {
        projectionChart.destroy();
        projectionChart = null;
      }
      if (breakdownChart) {
        breakdownChart.destroy();
        breakdownChart = null;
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
