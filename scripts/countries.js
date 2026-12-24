import { fetchJson, formatNumber } from './api.js';
import { storage } from './storage.js';
import { initCommonUI, getChartColors } from './ui.js';

let allCountries = [];
let state = {
  ...storage.getCountryFilters(),
  page: 1,
};
let bookmarks = storage.getBookmarks();
let compareChart = null;

function getFilteredAndSorted() {
  const query = state.search.trim().toLowerCase();
  const filtered = allCountries.filter((c) => {
    const matchesQuery =
      !query ||
      c.name.toLowerCase().includes(query) ||
      c.iso.toLowerCase().includes(query);
    const matchesRegion = state.region === 'all' || c.region === state.region;
    const matchesSource = state.source === 'all' || c.dominantSource === state.source;
    const matchesRenew = c.renewablesShare >= Number(state.minRenewables);
    return matchesQuery && matchesRegion && matchesSource && matchesRenew;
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
        return `
        <tr class="data-table__row">
          <td class="data-table__cell">
            <button type="button" class="button button_size_sm ${isPinned ? 'button_variant_primary' : 'button_variant_ghost'}" data-pin="${c.iso}" aria-pressed="${isPinned}" title="Добавить или убрать из сравнения">
              ${isPinned ? '★' : '☆'}
            </button>
          </td>
          <td class="data-table__cell"><strong>${c.name}</strong> <span style="color:var(--color-text-light)">(${c.iso})</span></td>
          <td class="data-table__cell">${c.region}</td>
          <td class="data-table__cell data-table__cell_num">${formatNumber(c.totalTwh)}</td>
          <td class="data-table__cell data-table__cell_num">${formatNumber(c.perCapitaKwh)}</td>
          <td class="data-table__cell data-table__cell_num">${formatNumber(c.fossilShare, 1)}%</td>
          <td class="data-table__cell data-table__cell_num"><strong>${formatNumber(c.renewablesShare, 1)}%</strong></td>
          <td class="data-table__cell"><span class="badge ${c.renewablesShare >= 20 ? 'badge_type_renewable' : 'badge_type_fossil'}">${c.dominantSource}</span></td>
        </tr>`;
      })
      .join('');
  }

  // Пагинация
  document.getElementById('pagination-info').textContent =
    `Показано ${list.length ? start + 1 : 0}–${Math.min(start + state.pageSize, list.length)} из ${list.length} стран (стр. ${state.page} из ${totalPages})`;

  const btnBox = document.getElementById('pagination-buttons');
  const buttonsHtml = [];
  buttonsHtml.push(
    `<button type="button" class="button button_size_sm button_variant_secondary" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>← Назад</button>`
  );
  for (let p = 1; p <= totalPages; p += 1) {
    buttonsHtml.push(
      `<button type="button" class="button button_size_sm ${p === state.page ? 'button_variant_primary' : 'button_variant_ghost'}" data-page="${p}" aria-current="${p === state.page ? 'page' : 'false'}">${p}</button>`
    );
  }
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

function syncFilterControls() {
  document.getElementById('filter-search').value = state.search;
  document.getElementById('filter-region').value = state.region;
  document.getElementById('filter-source').value = state.source;
  document.getElementById('filter-renew').value = state.minRenewables;
  document.getElementById('filter-renew-val').textContent = `${state.minRenewables}%`;
  document.getElementById('page-size').value = String(state.pageSize);
}

function persistFilters() {
  storage.setCountryFilters({
    search: state.search,
    region: state.region,
    source: state.source,
    minRenewables: state.minRenewables,
    sortBy: state.sortBy,
    sortDir: state.sortDir,
    pageSize: state.pageSize,
  });
}

async function init() {
  initCommonUI();
  try {
    const data = await fetchJson('./data/countries.json');
    allCountries = data.countries;

    // Заполнение выпадающего списка регионов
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

    document.getElementById('page-size').addEventListener('change', (e) => {
      state.pageSize = Number(e.target.value);
      state.page = 1;
      persistFilters();
      renderTable();
    });

    document.getElementById('reset-filters').addEventListener('click', () => {
      state = {
        search: '',
        region: 'all',
        source: 'all',
        minRenewables: 0,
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

    window.addEventListener('energyscope:themechange', renderComparisonChart);
  } catch (err) {
    console.error(err);
  }
}

init();
