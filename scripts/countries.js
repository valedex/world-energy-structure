import { fetchJson, formatNumber } from './api.js';
import { storage } from './storage.js';
import { initCommonUI, getChartColors, onThemeChange, setPageCleanup } from './ui.js';

let allCountries = [];
let state = {
  onlyBookmarked: false,
  onlyPrimary: false,
  ...storage.getCountryFilters(),
  page: 1,
};
let bookmarks = storage.getBookmarks();
let compareChart = null;
let detailChart = null;
let activeModalCountry = null;

function getFilteredAndSorted() {
  const query = state.search.trim().toLowerCase();
  const filtered = allCountries.filter((c) => {
    const matchesQuery =
      !query ||
      c.name.toLowerCase().includes(query) ||
      (c.nameEn && c.nameEn.toLowerCase().includes(query)) ||
      c.iso.toLowerCase().includes(query);
    const matchesRegion = state.region === 'all' || c.region === state.region;
    const matchesSource = state.source === 'all' || c.dominantSource === state.source;
    const matchesRenew = c.renewablesShare >= Number(state.minRenewables);
    const matchesBookmarked = !state.onlyBookmarked || bookmarks.includes(c.iso);
    const matchesPrimary = !state.onlyPrimary || c.dataScope === 'primary';
    return (
      matchesQuery &&
      matchesRegion &&
      matchesSource &&
      matchesRenew &&
      matchesBookmarked &&
      matchesPrimary
    );
  });

  filtered.sort((a, b) => {
    const key = state.sortBy;
    const dir = state.sortDir === 'asc' ? 1 : -1;
    if (typeof a[key] === 'string') {
      return a[key].localeCompare(b[key], 'ru') * dir;
    }
    return (a[key] - b[key]) * dir;
  });

  return filtered;
}

function buildPageSequence(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push('…');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (current < total - 2) pages.push('…');
  pages.push(total);
  return pages;
}

function renderTable() {
  const list = getFilteredAndSorted();
  const totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;

  const start = (state.page - 1) * state.pageSize;
  const pageItems = list.slice(start, start + state.pageSize);
  const tbody = document.getElementById('countries-tbody');

  if (!pageItems.length) {
    tbody.innerHTML = `<tr class="data-table__row"><td class="data-table__cell" colspan="8">По заданным фильтрам страны не найдены. Попробуйте ослабить критерии отбора.</td></tr>`;
  } else {
    tbody.innerHTML = pageItems
      .map((c) => {
        const isPinned = bookmarks.includes(c.iso);
        const totalStr = c.totalTwh >= 100 ? formatNumber(Math.round(c.totalTwh)) : formatNumber(c.totalTwh, 1);
        const badgeType =
          c.renewablesShare >= 20
            ? 'badge_type_renewable'
            : c.dominantSource === 'Атомная энергия'
              ? 'badge_type_nuclear'
              : 'badge_type_fossil';
        return `
        <tr class="data-table__row">
          <td class="data-table__cell">
            <button type="button" class="button button_size_sm ${isPinned ? 'button_variant_primary' : 'button_variant_ghost'}" data-pin="${c.iso}" aria-pressed="${isPinned}" title="Добавить или убрать из сравнения">
              ${isPinned ? '★' : '☆'}
            </button>
          </td>
          <td class="data-table__cell">
            <button type="button" class="data-table__country-btn" data-detail="${c.iso}" title="Открыть подробный энергопрофиль страны">
              <strong>${c.name}</strong>
              <span style="color:var(--color-text-light); font-size:0.84rem;">(${c.iso})</span>
            </button>
          </td>
          <td class="data-table__cell">${c.region}</td>
          <td class="data-table__cell data-table__cell_num">${totalStr}</td>
          <td class="data-table__cell data-table__cell_num">${formatNumber(c.perCapitaKwh)}</td>
          <td class="data-table__cell data-table__cell_num">${formatNumber(c.fossilShare, 1)}%</td>
          <td class="data-table__cell data-table__cell_num"><strong>${formatNumber(c.renewablesShare, 1)}%</strong></td>
          <td class="data-table__cell"><span class="badge ${badgeType}">${c.dominantSource}</span></td>
        </tr>`;
      })
      .join('');
  }

  document.getElementById('pagination-info').textContent =
    `Показано ${list.length ? start + 1 : 0}–${Math.min(start + state.pageSize, list.length)} из ${list.length} стран (стр. ${state.page} из ${totalPages})`;

  const btnBox = document.getElementById('pagination-buttons');
  const seq = buildPageSequence(state.page, totalPages);
  const buttonsHtml = [
    `<button type="button" class="button button_size_sm button_variant_secondary" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>← Назад</button>`,
  ];
  seq.forEach((item) => {
    if (item === '…') {
      buttonsHtml.push('<span class="pagination__ellipsis" aria-hidden="true">…</span>');
    } else {
      buttonsHtml.push(
        `<button type="button" class="button button_size_sm ${item === state.page ? 'button_variant_primary' : 'button_variant_ghost'}" data-page="${item}" aria-current="${item === state.page ? 'page' : 'false'}">${item}</button>`
      );
    }
  });
  buttonsHtml.push(
    `<button type="button" class="button button_size_sm button_variant_secondary" data-page="${state.page + 1}" ${state.page >= totalPages ? 'disabled' : ''}>Вперёд →</button>`
  );
  btnBox.innerHTML = buttonsHtml.join('');

  tbody.querySelectorAll('[data-pin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.dataset.pin;
      if (bookmarks.includes(iso)) {
        bookmarks = bookmarks.filter((x) => x !== iso);
      } else if (bookmarks.length < 8) {
        bookmarks = [...bookmarks, iso];
      }
      storage.setBookmarks(bookmarks);
      renderTable();
      renderComparisonChart();
    });
  });

  tbody.querySelectorAll('[data-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const country = allCountries.find((x) => x.iso === btn.dataset.detail);
      if (country) openCountryModal(country);
    });
  });

  btnBox.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = Number(btn.dataset.page);
      renderTable();
    });
  });
}

function renderComparisonChart() {
  const selected = allCountries.filter((c) => bookmarks.includes(c.iso));
  const summaryEl = document.getElementById('compare-summary');
  summaryEl.textContent = selected.length
    ? `Выбрано для сравнения (${selected.length}/8, сохранено в localStorage): ${selected.map((c) => c.name).join(', ')}`
    : 'Отметьте звёздочкой (☆) до 8 стран в таблице ниже для визуального сопоставления структуры их энергобалансов.';

  const ctx = document.getElementById('countries-compare-chart');
  if (compareChart) compareChart.destroy();
  const themeColors = getChartColors();

  compareChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: selected.map((c) => c.name),
      datasets: [
        {
          label: 'Ископаемое топливо (%)',
          data: selected.map((c) => c.fossilShare),
          backgroundColor: '#475569',
        },
        {
          label: 'ВИЭ (%)',
          data: selected.map((c) => c.renewablesShare),
          backgroundColor: '#0d9488',
        },
        {
          label: 'Атомная энергия (%)',
          data: selected.map((c) => Number(Math.max(0, c.lowCarbonShare - c.renewablesShare).toFixed(1))),
          backgroundColor: '#7c3aed',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true, ticks: { color: themeColors.text }, grid: { display: false } },
        y: {
          stacked: true,
          max: 100,
          ticks: { color: themeColors.text, callback: (v) => `${v}%` },
          grid: { color: themeColors.grid },
        },
      },
      plugins: {
        legend: { position: 'bottom', labels: { color: themeColors.text } },
      },
    },
  });
}

function renderModalChart(c) {
  const themeColors = getChartColors();
  const ctx = document.getElementById('modal-country-chart');
  if (detailChart) detailChart.destroy();

  const entries = [
    { label: 'Нефть', value: c.oil, color: '#334155' },
    { label: 'Уголь', value: c.coal, color: '#78350F' },
    { label: 'Природный газ', value: c.gas, color: '#D97706' },
    { label: 'Атомная энергия', value: c.nuclear, color: '#7C3AED' },
    { label: 'Гидроэнергия', value: c.hydro, color: '#0284C7' },
    { label: 'Ветер', value: c.wind, color: '#0D9488' },
    { label: 'Солнце', value: c.solar, color: '#F59E0B' },
    { label: 'Био и прочие ВИЭ', value: c.other_renewables, color: '#16A34A' },
  ].filter((e) => e.value > 0);

  const fallbackEntries = entries.length
    ? entries
    : [
        { label: 'Ископаемое топливо (%)', value: c.fossilShare, color: '#475569' },
        { label: 'ВИЭ (%)', value: c.renewablesShare, color: '#0D9488' },
      ];

  detailChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: fallbackEntries.map((e) => e.label),
      datasets: [
        {
          data: fallbackEntries.map((e) => e.value),
          backgroundColor: fallbackEntries.map((e) => e.color),
          borderWidth: 2,
          borderColor: '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: themeColors.text, boxWidth: 12 } },
      },
    },
  });
}

function openCountryModal(c) {
  activeModalCountry = c;
  const modal = document.getElementById('country-modal');
  document.getElementById('modal-country-title').textContent = `${c.name} (${c.iso})`;
  document.getElementById('modal-country-sub').textContent =
    `${c.region} · ${c.nameEn} · Население: ${formatNumber(c.population, 2)} млн`;

  document.getElementById('modal-total').textContent =
    `${c.totalTwh >= 100 ? formatNumber(Math.round(c.totalTwh)) : formatNumber(c.totalTwh, 1)} ТВт·ч`;
  document.getElementById('modal-percap').textContent = `${formatNumber(c.perCapitaKwh)} кВт·ч`;
  document.getElementById('modal-ci').textContent = `${formatNumber(c.carbonIntensity)} г/кВт·ч`;
  document.getElementById('modal-change').textContent =
    `${c.change2015 > 0 ? '+' : ''}${formatNumber(c.change2015, 1)}% к 2015 г.`;
  document.getElementById('modal-scope-note').textContent =
    c.dataScope === 'primary'
      ? 'Источник структуры: полный первичный энергобаланс Energy Institute Statistical Review (2023 г.).'
      : 'Источник структуры: общий объём первичной энергии OWID/EIA (2023 г.), разложение по источникам приведено по балансу электрогенерации Ember.';

  modal.classList.add('modal_open');
  modal.setAttribute('aria-hidden', 'false');
  renderModalChart(c);
  document.getElementById('modal-close-btn').focus();
}

function closeCountryModal() {
  const modal = document.getElementById('country-modal');
  modal.classList.remove('modal_open');
  modal.setAttribute('aria-hidden', 'true');
  activeModalCountry = null;
}

function exportFilteredCsv() {
  const list = getFilteredAndSorted();
  const header = ['ISO', 'Страна', 'Страна (EN)', 'Макрорегион', 'Всего (ТВт·ч)', 'На душу (кВт·ч)', 'Ископаемые (%)', 'ВИЭ (%)', 'CO2 (г/кВт·ч)', 'Главный ресурс'];
  const rows = list.map((c) => [
    c.iso,
    `"${c.name}"`,
    `"${c.nameEn || ''}"`,
    `"${c.region}"`,
    c.totalTwh,
    c.perCapitaKwh,
    c.fossilShare,
    c.renewablesShare,
    c.carbonIntensity,
    `"${c.dominantSource}"`,
  ]);
  const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `energoatlas_countries_${list.length}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function syncFilterControls() {
  document.getElementById('filter-search').value = state.search;
  document.getElementById('filter-region').value = state.region;
  document.getElementById('filter-source').value = state.source;
  document.getElementById('filter-renew').value = state.minRenewables;
  document.getElementById('filter-renew-val').textContent = `${state.minRenewables}%`;
  document.getElementById('filter-bookmarked').checked = Boolean(state.onlyBookmarked);
  document.getElementById('filter-primary').checked = Boolean(state.onlyPrimary);
  document.getElementById('page-size').value = String(state.pageSize);
}

function persistFilters() {
  storage.setCountryFilters({
    search: state.search,
    region: state.region,
    source: state.source,
    minRenewables: state.minRenewables,
    onlyBookmarked: state.onlyBookmarked,
    onlyPrimary: state.onlyPrimary,
    sortBy: state.sortBy,
    sortDir: state.sortDir,
    pageSize: state.pageSize,
  });
}

export async function mount() {
  state = {
    onlyBookmarked: false,
    onlyPrimary: false,
    ...storage.getCountryFilters(),
    page: 1,
  };
  bookmarks = storage.getBookmarks();
  activeModalCountry = null;

  try {
    const data = await fetchJson('./data/countries.json');
    allCountries = data.countries;

    const badgeEl = document.getElementById('countries-hero-badge');
    if (badgeEl) {
      badgeEl.textContent = `Срез ${data.year} года · ${data.totalCount} стран и территорий · Покрытие ${formatNumber(data.coveragePct, 1)}% мира`;
    }

    const regions = [...new Set(allCountries.map((c) => c.region))];
    const regionSelect = document.getElementById('filter-region');
    regions.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      regionSelect.appendChild(opt);
    });

    syncFilterControls();
    renderTable();
    renderComparisonChart();

    document.getElementById('filter-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      state.page = 1;
      persistFilters();
      renderTable();
    });

    regionSelect.addEventListener('change', (e) => {
      state.region = e.target.value;
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('filter-source').addEventListener('change', (e) => {
      state.source = e.target.value;
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('filter-renew').addEventListener('input', (e) => {
      state.minRenewables = Number(e.target.value);
      document.getElementById('filter-renew-val').textContent = `${state.minRenewables}%`;
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('filter-bookmarked').addEventListener('change', (e) => {
      state.onlyBookmarked = e.target.checked;
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('filter-primary').addEventListener('change', (e) => {
      state.onlyPrimary = e.target.checked;
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('page-size').addEventListener('change', (e) => {
      state.pageSize = Number(e.target.value);
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('export-csv').addEventListener('click', exportFilteredCsv);

    document.getElementById('reset-filters').addEventListener('click', () => {
      state = {
        search: '',
        region: 'all',
        source: 'all',
        minRenewables: 0,
        onlyBookmarked: false,
        onlyPrimary: false,
        sortBy: 'totalTwh',
        sortDir: 'desc',
        pageSize: 10,
        page: 1,
      };
      persistFilters();
      syncFilterControls();
      renderTable();
    });

    document.querySelectorAll('[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.sort;
        if (state.sortBy === key) {
          state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
        } else {
          state.sortBy = key;
          state.sortDir = key === 'name' ? 'asc' : 'desc';
        }
        persistFilters();
        renderTable();
      });
    });

    document.getElementById('modal-close-btn').addEventListener('click', closeCountryModal);
    document.getElementById('country-modal').addEventListener('click', (e) => {
      if (e.target.id === 'country-modal') closeCountryModal();
    });
    const onEscKey = (e) => {
      if (e.key === 'Escape' && activeModalCountry) closeCountryModal();
    };
    document.addEventListener('keydown', onEscKey);

    onThemeChange(() => {
      renderComparisonChart();
      if (activeModalCountry) renderModalChart(activeModalCountry);
    });

    setPageCleanup(() => {
      document.removeEventListener('keydown', onEscKey);
      if (compareChart) {
        compareChart.destroy();
        compareChart = null;
      }
      if (detailChart) {
        detailChart.destroy();
        detailChart = null;
      }
      activeModalCountry = null;
    });
  } catch (err) {
    console.error(err);
  }
}

if (!window.__energyscopeBooted) {
  window.__energyscopeBooted = true;
  initCommonUI(mount);
}
