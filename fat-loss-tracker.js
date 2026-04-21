// ============================================================
// Fat Loss Portal — Fat Loss Tracker (fat-loss-tracker.js)
// ============================================================

let weightChart = null;
let waistChart  = null;
let waterChart  = null;
let stepsChart  = null;
let weightEntries = []; // [{date, weight, water_l, waist_cm, steps}] sorted ascending
let currentRange = 30;
let currentWaterRange = 30;
let currentWaistRange = 30;
let currentStepsRange = 30;

// ── Init ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const _d = new Date();
  const today = `${_d.getFullYear()}-${String(_d.getMonth()+1).padStart(2,'0')}-${String(_d.getDate()).padStart(2,'0')}`;
  document.getElementById('entry-date').value = today;

  // Restore setup from localStorage
  const savedStart       = localStorage.getItem('fatLoss_startDate');
  const savedStartWeight = localStorage.getItem('fatLoss_startWeight');
  const savedGoal        = localStorage.getItem('fatLoss_goalWeight');
  if (savedStart)       document.getElementById('start-date').value   = savedStart;
  if (savedStartWeight) document.getElementById('start-weight').value = savedStartWeight;
  if (savedGoal)        document.getElementById('goal-weight').value  = savedGoal;

  const savedStepsGoal = localStorage.getItem('fatLoss_stepsGoal');
  const savedWaterGoal = localStorage.getItem('fatLoss_waterGoal');
  if (savedStepsGoal) document.getElementById('steps-goal-input').value = savedStepsGoal;
  if (savedWaterGoal) document.getElementById('water-goal-input').value = savedWaterGoal;

  initChart();
  initWaistChart();
  initWaterChart();
  initStepsChart();
  loadWeightLog();

  // Sync goal weight from settings if not set via Setup panel
  if (!localStorage.getItem('fatLoss_goalWeight')) {
    const macros = getMacroTargets();
    if (macros.target_weight_kg) {
      localStorage.setItem('fatLoss_goalWeight', macros.target_weight_kg);
      document.getElementById('goal-weight').value = macros.target_weight_kg;
    }
  }

  // Also try loading from sheet in case localStorage is stale
  loadSettingsFromSheet().then(sheetSettings => {
    if (sheetSettings) {
      saveMacroTargets(sheetSettings);

      // Restore Fat Loss Tracker setup fields from sheet (only if not already set locally)
      const fields = [
        { sheetKey: 'flt_start_date',   lsKey: 'fatLoss_startDate',   elId: 'start-date'        },
        { sheetKey: 'flt_start_weight', lsKey: 'fatLoss_startWeight', elId: 'start-weight'      },
        { sheetKey: 'flt_steps_goal',   lsKey: 'fatLoss_stepsGoal',   elId: 'steps-goal-input'  },
        { sheetKey: 'flt_water_goal',   lsKey: 'fatLoss_waterGoal',   elId: 'water-goal-input'  },
      ];
      fields.forEach(({ sheetKey, lsKey, elId }) => {
        const val = sheetSettings[sheetKey];
        if (val) {
          localStorage.setItem(lsKey, val);
          const el = document.getElementById(elId);
          if (el) el.value = val;
        }
      });

      // Goal weight
      const goalFromSheet = sheetSettings.flt_goal_weight || sheetSettings.target_weight_kg;
      if (goalFromSheet) {
        const manualGoal = localStorage.getItem('fatLoss_goalWeight');
        if (!manualGoal || parseFloat(manualGoal) === 0) {
          localStorage.setItem('fatLoss_goalWeight', goalFromSheet);
          document.getElementById('goal-weight').value = goalFromSheet;
        }
      }

      updateStats(weightEntries);
    }
  }).catch(() => {});
});

// ── Setup save ────────────────────────────────────────────────
function saveSetup() {
  const startDate   = document.getElementById('start-date').value;
  const startWeight = document.getElementById('start-weight').value;
  const goalWeight  = document.getElementById('goal-weight').value;
  const stepsGoal   = document.getElementById('steps-goal-input').value;
  const waterGoal   = document.getElementById('water-goal-input').value;

  // Save to localStorage
  if (startDate)   localStorage.setItem('fatLoss_startDate',   startDate);
  if (startWeight) localStorage.setItem('fatLoss_startWeight', startWeight);
  if (goalWeight)  localStorage.setItem('fatLoss_goalWeight',  goalWeight);
  if (stepsGoal)   localStorage.setItem('fatLoss_stepsGoal',   stepsGoal);
  if (waterGoal)   localStorage.setItem('fatLoss_waterGoal',   waterGoal);

  // Merge into macro_targets and save to Google Sheets
  const macros = getMacroTargets();
  if (startDate)   macros.flt_start_date   = startDate;
  if (startWeight) macros.flt_start_weight = parseFloat(startWeight);
  if (goalWeight)  { macros.flt_goal_weight = parseFloat(goalWeight); macros.target_weight_kg = parseFloat(goalWeight); }
  if (stepsGoal)   macros.flt_steps_goal   = parseInt(stepsGoal);
  if (waterGoal)   macros.flt_water_goal   = parseFloat(waterGoal);
  saveSettingsToSheet(macros).catch(() => {});

  document.getElementById('setupPanel').classList.add('d-none');
  updateStats(weightEntries);
  updateStepsWaterPanel(weightEntries);
  showSuccess('Setup saved & synced to sheet.');
}

// ── Shared chart factory ──────────────────────────────────────
function makeLineChart(canvasId, color, yLabel, yCallback) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const chart = new Chart(ctx.getContext('2d'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        data: [],
        borderColor: color,
        backgroundColor: (context) => {
          const c = context.chart.ctx;
          const area = context.chart.chartArea;
          if (!area) return 'transparent';
          const gradient = c.createLinearGradient(0, area.top, 0, area.bottom);
          gradient.addColorStop(0, color + '33');
          gradient.addColorStop(1, color + '05');
          return gradient;
        },
        borderWidth: 2.5,
        pointBackgroundColor: '#fff',
        pointBorderColor: color,
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointHoverBackgroundColor: color,
        tension: 0.4,
        fill: true,
        spanGaps: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleColor: '#94a3b8',
          bodyColor: '#fff',
          padding: 10,
          cornerRadius: 8,
          callbacks: { label: ctx => ` ${yLabel}: ${yCallback(ctx.parsed.y)}` }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { maxTicksLimit: 6, maxRotation: 0, font: { size: 10 }, color: '#94a3b8' }
        },
        y: {
          grid: { color: 'rgba(0,0,0,0.04)', drawBorder: false },
          border: { display: false, dash: [4, 4] },
          ticks: { maxTicksLimit: 5, font: { size: 10 }, color: '#94a3b8', callback: yCallback }
        }
      }
    }
  });
  return chart;
}

function makeBarChart(canvasId, color, yLabel, yCallback) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  return new Chart(ctx.getContext('2d'), {
    type: 'bar',
    data: {
      labels: [],
      datasets: [{
        data: [],
        backgroundColor: color + '99',
        borderColor: color,
        borderWidth: 1.5,
        borderRadius: 4,
        borderSkipped: false,
        hoverBackgroundColor: color + 'cc',
        barThickness: 16,
        maxBarThickness: 20
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleColor: '#94a3b8',
          bodyColor: '#fff',
          padding: 10,
          cornerRadius: 8,
          callbacks: { label: ctx => ` ${yLabel}: ${yCallback(ctx.parsed.y)}` }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { maxTicksLimit: 8, maxRotation: 0, font: { size: 10 }, color: '#94a3b8' }
        },
        y: {
          grid: { color: 'rgba(0,0,0,0.04)', drawBorder: false },
          border: { display: false },
          beginAtZero: true,
          ticks: { maxTicksLimit: 5, font: { size: 10 }, color: '#94a3b8', callback: yCallback }
        }
      }
    }
  });
}

// ── Chart inits ───────────────────────────────────────────────
function initChart()      { weightChart = makeLineChart('weightChart', '#d97706', 'Weight', v => v.toFixed(1) + ' kg'); }
function initWaistChart() { waistChart  = makeLineChart('waistChart',  '#8b5cf6', 'Waist',  v => v.toFixed(1) + ' cm'); }
function initWaterChart() { waterChart  = makeBarChart('waterChart',   '#06b6d4', 'Water',  v => v.toFixed(1) + ' L'); }
function initStepsChart() { stepsChart  = makeBarChart('stepsChart',   '#f97316', 'Steps',  v => v >= 1000 ? (v/1000).toFixed(1)+'k' : String(v)); }

function setWaterRange(days, btn) {
  currentWaterRange = days;
  const container = btn ? btn.closest('.flt-range-btns') : null;
  if (container) container.querySelectorAll('.flt-range-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderSingleChart(waterChart, weightEntries, currentWaterRange, 'water_l');
}

function setWaistRange(days, btn) {
  currentWaistRange = days;
  const container = btn ? btn.closest('.flt-range-btns') : null;
  if (container) container.querySelectorAll('.flt-range-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderSingleChart(waistChart, weightEntries, currentWaistRange, 'waist_cm');
}

function setStepsRange(days, btn) {
  currentStepsRange = days;
  const container = btn ? btn.closest('.flt-range-btns') : null;
  if (container) container.querySelectorAll('.flt-range-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderSingleChart(stepsChart, weightEntries, currentStepsRange, 'steps');
}

// ── Shared render helper ──────────────────────────────────────
function renderSingleChart(chart, entries, range, valueKey) {
  if (!chart) return;
  const relevant = entries.filter(e => e[valueKey] !== null && e[valueKey] !== undefined && !isNaN(e[valueKey]));
  if (!relevant.length) return;
  let filtered = relevant;
  if (range > 0) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - range);
    const cutoffStr = cutoff.toISOString().split('T')[0];
    filtered = relevant.filter(e => e.date >= cutoffStr);
  }
  if (!filtered.length) filtered = relevant;
  chart.data.labels = filtered.map(e => formatDate(e.date));
  chart.data.datasets[0].data = filtered.map(e => e[valueKey]);
  chart.update();
}

function renderWaterChart(entries) { renderSingleChart(waterChart, entries, currentWaterRange, 'water_l'); }
function renderStepsChart(entries) { renderSingleChart(stepsChart, entries, currentStepsRange, 'steps'); }

// ── Range selector ────────────────────────────────────────────
function setRange(days, btn) {
  currentRange = days;
  const container = btn ? btn.closest('.flt-range-btns') : document.querySelector('#weightChart').closest('.flt-chart-card').querySelector('.flt-range-btns');
  if (container) container.querySelectorAll('.flt-range-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderChart(weightEntries);
}

// ── Load weight log ───────────────────────────────────────────
async function loadWeightLog() {
  try {
    const rows = await readSheet('Weight Log');
    const dataRows = rows[0] && rows[0][0] === 'date' ? rows.slice(1) : rows;
    weightEntries = dataRows
      .filter(r => r[0] && r[1])
      .map(r => ({
        date:     normDateStr(r[0]),
        weight:   parseFloat(r[1]),
        water_l:  r[2] !== undefined && r[2] !== '' ? parseFloat(r[2]) : null,
        waist_cm: r[3] !== undefined && r[3] !== '' ? parseFloat(r[3]) : null,
        hip_cm:   r[4] !== undefined && r[4] !== '' ? parseFloat(r[4]) : null,
        chest_cm: r[5] !== undefined && r[5] !== '' ? parseFloat(r[5]) : null,
        steps:    r[6] !== undefined && r[6] !== '' ? parseInt(r[6])   : null
      }))
      .filter(e => !isNaN(e.weight))
      .sort((a, b) => a.date.localeCompare(b.date));

    renderChart(weightEntries);
    renderWaterChart(weightEntries);
    renderStepsChart(weightEntries);
    renderLog(weightEntries);
    updateStats(weightEntries);
    updateStepsWaterPanel(weightEntries);
  } catch (e) {
    console.warn('Could not load weight log:', e.message);
  }
}
// ── Edit entry ────────────────────────────────────────────────
function editWeightEntry(date) {
  const entry = weightEntries.find(e => e.date === date);
  if (!entry) return;

  // Pre-fill the form
  document.getElementById('entry-date').value   = entry.date;
  document.getElementById('entry-weight').value = entry.weight;
  document.getElementById('entry-water').value  = entry.water_l  !== null ? entry.water_l  : '';
  document.getElementById('entry-waist').value  = entry.waist_cm !== null ? entry.waist_cm : '';
  document.getElementById('entry-hip').value    = entry.hip_cm   !== null ? entry.hip_cm   : '';
  document.getElementById('entry-chest').value  = entry.chest_cm !== null ? entry.chest_cm : '';
  document.getElementById('entry-steps').value  = entry.steps    !== null ? entry.steps    : '';

  // Show edit banner
  const banner = document.getElementById('edit-banner');
  banner.style.display = 'flex';
  document.getElementById('edit-banner-date').textContent = formatDate(date);
  document.getElementById('log-btn').textContent = '💾 Update';

  // Lock the date field so user can't accidentally change which row they're editing
  document.getElementById('entry-date').readOnly = true;

  // Scroll to form
  document.querySelector('.flt-quick-entry').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEdit() {
  document.getElementById('entry-date').value   = '';
  document.getElementById('entry-weight').value = '';
  document.getElementById('entry-water').value  = '';
  document.getElementById('entry-waist').value  = '';
  document.getElementById('entry-hip').value    = '';
  document.getElementById('entry-chest').value  = '';
  document.getElementById('entry-steps').value  = '';
  document.getElementById('entry-date').readOnly = false;
  document.getElementById('edit-banner').style.display = 'none';
  document.getElementById('log-btn').textContent = '+ Log';

  // Reset date to today
  const _d = new Date();
  document.getElementById('entry-date').value = `${_d.getFullYear()}-${String(_d.getMonth()+1).padStart(2,'0')}-${String(_d.getDate()).padStart(2,'0')}`;
}

// ── Save weight entry ─────────────────────────────────────────
async function saveWeightEntry() {
  const date   = document.getElementById('entry-date').value;
  const weight = parseFloat(document.getElementById('entry-weight').value);
  const waterRaw = document.getElementById('entry-water').value;
  const waistRaw = document.getElementById('entry-waist').value;
  const hipRaw   = document.getElementById('entry-hip').value;
  const chestRaw = document.getElementById('entry-chest').value;
  const stepsRaw = document.getElementById('entry-steps').value;
  const water_l  = waterRaw !== '' ? parseFloat(waterRaw) : null;
  const waist_cm = waistRaw !== '' ? parseFloat(waistRaw) : null;
  const hip_cm   = hipRaw   !== '' ? parseFloat(hipRaw)   : null;
  const chest_cm = chestRaw !== '' ? parseFloat(chestRaw) : null;
  const steps    = stepsRaw !== '' ? parseInt(stepsRaw)   : null;

  if (!date || isNaN(weight) || weight <= 0) {
    showError('Please enter a valid date and weight.');
    return;
  }
  await persistWeightEntry(date, weight, water_l, waist_cm, hip_cm, chest_cm, steps);
  document.getElementById('entry-weight').value = '';
  document.getElementById('entry-water').value  = '';
  document.getElementById('entry-waist').value  = '';
  document.getElementById('entry-hip').value    = '';
  document.getElementById('entry-chest').value  = '';
  document.getElementById('entry-steps').value  = '';
  // Reset edit mode
  document.getElementById('entry-date').readOnly = false;
  document.getElementById('edit-banner').style.display = 'none';
  document.getElementById('log-btn').textContent = '+ Log';
  // Reset date to today
  const _d2 = new Date();
  document.getElementById('entry-date').value = `${_d2.getFullYear()}-${String(_d2.getMonth()+1).padStart(2,'0')}-${String(_d2.getDate()).padStart(2,'0')}`;
}

async function persistWeightEntry(date, weight, water_l, waist_cm, hip_cm, chest_cm, steps) {
  try {
    const payload = { date, weight };
    if (water_l  !== null) payload.water_l  = water_l;
    if (waist_cm !== null) payload.waist_cm = waist_cm;
    if (hip_cm   !== null) payload.hip_cm   = hip_cm;
    if (chest_cm !== null) payload.chest_cm = chest_cm;
    if (steps    !== null) payload.steps    = steps;
    await writeSheet({ tab: 'Weight Log', action: 'upsert', data: [payload] });
    const idx = weightEntries.findIndex(e => e.date === date);
    if (idx >= 0) {
      weightEntries[idx].weight = weight;
      if (water_l  !== null) weightEntries[idx].water_l  = water_l;
      if (waist_cm !== null) weightEntries[idx].waist_cm = waist_cm;
      if (hip_cm   !== null) weightEntries[idx].hip_cm   = hip_cm;
      if (chest_cm !== null) weightEntries[idx].chest_cm = chest_cm;
      if (steps    !== null) weightEntries[idx].steps    = steps;
    } else {
      weightEntries.push({ date, weight, water_l, waist_cm, hip_cm, chest_cm, steps });
    }
    weightEntries.sort((a, b) => a.date.localeCompare(b.date));
    renderChart(weightEntries);
    renderWaterChart(weightEntries);
    renderStepsChart(weightEntries);
    renderLog(weightEntries);
    updateStats(weightEntries);
    showSuccess(`Logged ${weight} kg for ${formatDate(date)}.`);
  } catch (e) {
    showError(`Could not save: ${e.message}`);
  }
}

async function deleteWeightEntry(date) {
  const ok = await customConfirm(`Delete entry for ${formatDate(date)}?`, 'Delete Entry');
  if (!ok) return;
  try {
    const remaining = weightEntries.filter(e => e.date !== date);
    const rows = remaining.map(e => [e.date, e.weight,
      e.water_l  !== null && e.water_l  !== undefined ? e.water_l  : '',
      e.waist_cm !== null && e.waist_cm !== undefined ? e.waist_cm : '',
      e.hip_cm   !== null && e.hip_cm   !== undefined ? e.hip_cm   : '',
      e.chest_cm !== null && e.chest_cm !== undefined ? e.chest_cm : '',
      e.steps    !== null && e.steps    !== undefined ? e.steps    : '']);
    await writeSheet({ tab: 'Weight Log', action: 'replace_sheet', data: [['date','weight_kg','water_l','waist_cm','hip_cm','chest_cm','steps'], ...rows] });
    weightEntries = remaining;
    renderChart(weightEntries);
    renderWaterChart(weightEntries);
    renderStepsChart(weightEntries);
    renderLog(weightEntries);
    updateStats(weightEntries);
    showSuccess('Entry deleted.');
  } catch (e) {
    showError('Delete failed: ' + e.message);
  }
}

// ── Chart render ─────────────────────────────────────────────
function renderChart(entries) {
  renderSingleChart(weightChart, entries, currentRange, 'weight');
  renderSingleChart(waistChart,  entries, currentWaistRange, 'waist_cm');
}

// Linear regression trend line
function calcTrend(values) {
  const n = values.length;
  if (n < 2) return values;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  for (let i = 0; i < n; i++) {
    sumX  += i;
    sumY  += values[i];
    sumXY += i * values[i];
    sumX2 += i * i;
  }
  const slope     = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return values.map((_, i) => parseFloat((intercept + slope * i).toFixed(2)));
}

// ── Log table render ──────────────────────────────────────────
const WL_PAGE_SIZE = 10;
let wlCurrentPage = 1;
let _wlEntries = [];

function wlGoPage(delta) {
  const totalPages = Math.max(1, Math.ceil(_wlEntries.length / WL_PAGE_SIZE));
  wlCurrentPage = Math.max(1, Math.min(wlCurrentPage + delta, totalPages));
  renderLogPage();
}

function renderLog(entries) {
  _wlEntries = [...entries].reverse(); // newest first
  wlCurrentPage = 1;
  renderLogPage();
  const countEl = document.getElementById('log-count');
  if (countEl) countEl.textContent = `${entries.length} entr${entries.length !== 1 ? 'ies' : 'y'}`;
}

function renderLogPage() {
  const tbody   = document.getElementById('weight-tbody');
  const infoEl  = document.getElementById('wl-page-info');
  const prevBtn = document.getElementById('wl-prev');
  const nextBtn = document.getElementById('wl-next');
  tbody.innerHTML = '';

  const totalPages = Math.max(1, Math.ceil(_wlEntries.length / WL_PAGE_SIZE));
  const start = (wlCurrentPage - 1) * WL_PAGE_SIZE;
  const pageEntries = _wlEntries.slice(start, start + WL_PAGE_SIZE);
  const startWeight = parseFloat(localStorage.getItem('fatLoss_startWeight')) || (_wlEntries[_wlEntries.length - 1]?.weight);
  const stepsGoal = parseInt(localStorage.getItem('fatLoss_stepsGoal')) || 10000;
  const waterGoal = parseFloat(localStorage.getItem('fatLoss_waterGoal')) || 3.0;

  pageEntries.forEach((e, i) => {
    const prev = _wlEntries[start + i + 1];
    const change = prev ? e.weight - prev.weight : null;
    const fromStart = startWeight ? e.weight - startWeight : null;

    let changeBadge = '<span class="change-badge same">—</span>';
    if (change !== null) {
      const sign = change > 0 ? '+' : '';
      const cls  = change < 0 ? 'down' : change > 0 ? 'up' : 'same';
      changeBadge = `<span class="change-badge ${cls}">${sign}${change.toFixed(1)} kg</span>`;
    }

    let fromStartBadge = '—';
    if (fromStart !== null && fromStart !== 0) {
      const sign = fromStart > 0 ? '+' : '';
      const cls  = fromStart < 0 ? 'down' : fromStart > 0 ? 'up' : 'same';
      fromStartBadge = `<span class="change-badge ${cls}">${sign}${fromStart.toFixed(1)} kg</span>`;
    } else if (fromStart === 0) {
      fromStartBadge = `<span class="change-badge same">Start</span>`;
    }

    const waterCell = (e.water_l !== null && e.water_l !== undefined && !isNaN(e.water_l))
      ? `<span style="color:#06b6d4;font-weight:700">${parseFloat(e.water_l).toFixed(1)} L</span>`
      : '<span style="color:var(--text-muted)">—</span>';
    const waistCell = (e.waist_cm !== null && e.waist_cm !== undefined && !isNaN(e.waist_cm))
      ? `<span style="color:#8b5cf6;font-weight:700">${parseFloat(e.waist_cm).toFixed(1)} cm</span>`
      : '<span style="color:var(--text-muted)">—</span>';
    const hipCell = (e.hip_cm !== null && e.hip_cm !== undefined && !isNaN(e.hip_cm))
      ? `<span style="color:#ec4899;font-weight:700">${parseFloat(e.hip_cm).toFixed(1)} cm</span>`
      : '<span style="color:var(--text-muted)">—</span>';
    const chestCell = (e.chest_cm !== null && e.chest_cm !== undefined && !isNaN(e.chest_cm))
      ? `<span style="color:#f59e0b;font-weight:700">${parseFloat(e.chest_cm).toFixed(1)} cm</span>`
      : '<span style="color:var(--text-muted)">—</span>';
    const stepsCell = (e.steps !== null && e.steps !== undefined && !isNaN(e.steps))
      ? `<span style="color:#f97316;font-weight:700">${parseInt(e.steps).toLocaleString()}</span>`
      : '<span style="color:var(--text-muted)">—</span>';

    const sScore = typeof calcRowScore === 'function' ? calcRowScore(e.steps, e.water_l, stepsGoal, waterGoal) : null;
    const scoreCell = sScore !== null
      ? `<span class="score-cell" style="background:${sScore>=80?'rgba(16,185,129,0.12)':sScore>=50?'rgba(245,158,11,0.12)':'rgba(239,68,68,0.12)'};color:${sScore>=80?'#10b981':sScore>=50?'#f59e0b':'#ef4444'}">${sScore}</span>`
      : '<span style="color:var(--text-muted)">—</span>';

    const tr = document.createElement('tr');
    if (e.water_l !== null && !isNaN(e.water_l)) {
      if (e.water_l < 2.0) tr.classList.add('dehydrated');
      else if (e.water_l < waterGoal) tr.classList.add('low-water');
    }
    tr.innerHTML = `
      <td style="font-weight:600;color:var(--text-dark)">${formatDate(e.date)}</td>
      <td style="font-weight:700;font-size:0.9rem">${e.weight.toFixed(1)} kg</td>
      <td>${changeBadge}</td>
      <td>${fromStartBadge}</td>
      <td>${waterCell}</td>
      <td>${waistCell}</td>
      <td>${hipCell}</td>
      <td>${chestCell}</td>
      <td>${stepsCell}</td>
      <td>${scoreCell}</td>
      <td>
        <div class="log-actions">
          <button class="log-btn edit" onclick="editWeightEntry('${e.date}')" title="Edit">✏️</button>
          <button class="log-btn del"  onclick="deleteWeightEntry('${e.date}')" title="Delete">🗑️</button>
        </div>
      </td>`;
    tbody.appendChild(tr);
  });

  if (infoEl) infoEl.textContent = _wlEntries.length
    ? `Page ${wlCurrentPage} of ${totalPages} · ${_wlEntries.length} entries`
    : 'No entries';
  if (prevBtn) { prevBtn.disabled = wlCurrentPage <= 1; prevBtn.style.opacity = wlCurrentPage <= 1 ? '0.4' : '1'; }
  if (nextBtn) { nextBtn.disabled = wlCurrentPage >= totalPages; nextBtn.style.opacity = wlCurrentPage >= totalPages ? '0.4' : '1'; }
}

// ── Stats ─────────────────────────────────────────────────────
function updateStats(entries) {
  const startWeight = parseFloat(localStorage.getItem('fatLoss_startWeight')) || entries[0]?.weight;
  const goalWeight  = parseFloat(localStorage.getItem('fatLoss_goalWeight'))
                   || getMacroTargets().target_weight_kg
                   || null;
  const current     = entries.length ? entries[entries.length - 1] : null;

  // Start
  document.getElementById('hs-start').textContent = startWeight ? startWeight.toFixed(1) + ' kg' : '—';

  // Current
  if (current) {
    document.getElementById('hs-current').textContent      = current.weight.toFixed(1) + ' kg';
    document.getElementById('hs-current-date').textContent = formatDate(current.date);
  }

  // Lost
  if (startWeight && current) {
    const lost = startWeight - current.weight;
    const lostEl = document.getElementById('hs-lost');
    lostEl.textContent = (lost >= 0 ? '-' : '+') + Math.abs(lost).toFixed(1) + ' kg';
    lostEl.className = 'hero-stat-val ' + (lost >= 0 ? 'green' : 'red');
    const pct = startWeight ? ((Math.abs(lost) / startWeight) * 100).toFixed(1) : 0;
    document.getElementById('hs-lost-pct').textContent = `${pct}% of start`;
  }

  // Goal
  if (goalWeight) {
    document.getElementById('hs-goal').textContent = goalWeight.toFixed(1) + ' kg';
    if (current) {
      const toGo = current.weight - goalWeight;
      document.getElementById('hs-to-go').textContent = toGo > 0
        ? `${toGo.toFixed(1)} kg to go`
        : '🎉 Goal reached!';
    }
  }

  // Days tracked + rate of loss
  if (entries.length) {
    document.getElementById('hs-days').textContent = entries.length;
    if (entries.length >= 2 && startWeight && current) {
      const totalLost = startWeight - current.weight;
      const first = entries[0];
      const daySpan = Math.max(1, (new Date(current.date) - new Date(first.date)) / 86400000);
      const weeklyRate = (totalLost / daySpan * 7);
      document.getElementById('hs-avg').textContent = `${weeklyRate.toFixed(2)} kg/week avg`;
      const rateEl = document.getElementById('hs-rate');
      if (rateEl) rateEl.textContent = weeklyRate > 0 ? weeklyRate.toFixed(2) : '0.00';

      // Predicted goal date
      if (goalWeight && current && weeklyRate > 0) {
        const toGo = current.weight - goalWeight;
        if (toGo > 0) {
          const daysLeft = Math.round(toGo / (weeklyRate / 7));
          const goalDate = new Date();
          goalDate.setDate(goalDate.getDate() + daysLeft);
          const gdEl = document.getElementById('hs-goal-date');
          const gdSub = document.getElementById('hs-goal-date-sub');
          if (gdEl) gdEl.textContent = goalDate.toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' });
          if (gdSub) gdSub.textContent = `~${daysLeft} days away`;
        } else {
          const gdEl = document.getElementById('hs-goal-date');
          const gdSub = document.getElementById('hs-goal-date-sub');
          if (gdEl) gdEl.textContent = '🎉 Reached';
          if (gdSub) gdSub.textContent = 'Goal achieved!';
        }
      }
    }
  }

  // BMI + Body Fat %
  const macros = getMacroTargets();
  const heightCm = parseFloat(macros.height_cm) || null;
  if (heightCm && current) {
    const bmi = current.weight / ((heightCm / 100) ** 2);
    const bmiEl  = document.getElementById('hs-bmi');
    const bmiCat = document.getElementById('hs-bmi-cat');
    if (bmiEl) bmiEl.textContent = bmi.toFixed(1);
    const cats = { Normal:'#10b981', Overweight:'#f59e0b', Obese:'#ef4444', Underweight:'#06b6d4' };
    let cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
    if (bmiEl) bmiEl.style.color = cats[cat];
    if (bmiCat) bmiCat.textContent = cat;

    const age    = parseInt(macros.age) || null;
    const gender = (macros.gender || 'male').toLowerCase();
    if (age) {
      const bf = gender === 'female'
        ? (1.20 * bmi + 0.23 * age - 5.4)
        : (1.20 * bmi + 0.23 * age - 16.2);
      const bfEl  = document.getElementById('hs-bodyfat');
      const bfSub = document.getElementById('hs-bodyfat-sub');
      if (bfEl) bfEl.textContent = Math.max(0, bf).toFixed(1) + '%';
      if (bfSub) bfSub.textContent = 'Deurenberg est.';
    }
  }

  // Water — show today's or latest logged value
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const todayEntry = entries.find(e => e.date === todayStr);
  const latestWithWater  = [...entries].reverse().find(e => e.water_l  !== null && e.water_l  !== undefined && !isNaN(e.water_l));
  const latestWithWaist  = [...entries].reverse().find(e => e.waist_cm !== null && e.waist_cm !== undefined && !isNaN(e.waist_cm));
  const latestWithSteps  = [...entries].reverse().find(e => e.steps    !== null && e.steps    !== undefined && !isNaN(e.steps));

  const waterVal = todayEntry?.water_l ?? latestWithWater?.water_l ?? null;
  const waistVal = todayEntry?.waist_cm ?? latestWithWaist?.waist_cm ?? null;
  const stepsVal = todayEntry?.steps    ?? latestWithSteps?.steps    ?? null;

  const waterEl = document.getElementById('hs-water');
  const waistEl = document.getElementById('hs-waist');
  if (waterVal !== null && !isNaN(waterVal)) {
    waterEl.textContent = parseFloat(waterVal).toFixed(1) + ' L';
    document.getElementById('hs-water-sub').textContent = todayEntry?.water_l != null ? 'today' : `as of ${formatDate(latestWithWater.date)}`;
  } else {
    waterEl.textContent = '—';
    document.getElementById('hs-water-sub').textContent = 'not logged';
  }
  if (waistVal !== null && !isNaN(waistVal)) {
    waistEl.textContent = parseFloat(waistVal).toFixed(1) + ' cm';
    document.getElementById('hs-waist-sub').textContent = todayEntry?.waist_cm != null ? 'today' : `as of ${formatDate(latestWithWaist.date)}`;
  } else {
    waistEl.textContent = '—';
    document.getElementById('hs-waist-sub').textContent = 'not logged';
  }

  // Steps
  const stepsEl = document.getElementById('hs-steps');
  if (stepsEl) {
    if (stepsVal !== null && !isNaN(stepsVal)) {
      stepsEl.textContent = parseInt(stepsVal).toLocaleString();
      document.getElementById('hs-steps-sub').textContent = todayEntry?.steps != null ? 'today' : `as of ${formatDate(latestWithSteps.date)}`;
    } else {
      stepsEl.textContent = '—';
      document.getElementById('hs-steps-sub').textContent = 'not logged';
    }
  }

  // Progress bar
  if (startWeight && goalWeight && current) {
    const totalToLose = startWeight - goalWeight;
    const lost = startWeight - current.weight;
    const pct = totalToLose > 0 ? Math.min(100, Math.max(0, (lost / totalToLose) * 100)) : 0;

    const wrap = document.getElementById('flt-progress-wrap');
    wrap.style.display = '';
    document.getElementById('flt-progress-fill').style.width = pct.toFixed(1) + '%';
    document.getElementById('flt-progress-pct').textContent  = pct.toFixed(1) + '%';

    // Milestones: 25%, 50%, 75%, 100%
    const milestones = [25, 50, 75, 100];
    const mRow = document.getElementById('flt-milestones');
    mRow.innerHTML = milestones.map(m => {
      const reached = pct >= m;
      const kgAtMilestone = (startWeight - (totalToLose * m / 100)).toFixed(1);
      return `<span class="flt-milestone ${reached ? 'reached' : ''}">
        ${reached ? '✓' : ''} ${m}% · ${kgAtMilestone} kg
      </span>`;
    }).join('');
  }
}

// ── Steps & Water Panel ───────────────────────────────────────
function updateStepsWaterPanel(entries) {
  const stepsGoal = parseInt(localStorage.getItem('fatLoss_stepsGoal')) || 10000;
  const waterGoal = parseFloat(localStorage.getItem('fatLoss_waterGoal')) || 3.0;

  const d = new Date();
  const todayStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const todayEntry = entries.find(e => e.date === todayStr);

  // Fall back to latest logged value if today not yet entered
  const latestStepsEntry = [...entries].reverse().find(e => e.steps !== null && !isNaN(e.steps));
  const latestWaterEntry = [...entries].reverse().find(e => e.water_l !== null && !isNaN(e.water_l));
  const stepsToday  = todayEntry?.steps   ?? latestStepsEntry?.steps   ?? null;
  const waterToday  = todayEntry?.water_l ?? latestWaterEntry?.water_l ?? null;
  const stepIsToday = todayEntry?.steps != null;
  const waterIsToday = todayEntry?.water_l != null;

  // ── Steps ring ──
  updateRing('steps-ring-fill', stepsToday, stepsGoal);
  const swStepsVal = document.getElementById('sw-steps-val');
  if (swStepsVal) swStepsVal.textContent = stepsToday !== null ? stepsToday.toLocaleString() : '—';

  const stepsPct = stepsToday !== null ? Math.min(100, Math.round(stepsToday / stepsGoal * 100)) : null;
  const swStepsPct = document.getElementById('sw-steps-pct');
  if (swStepsPct) swStepsPct.textContent = stepsPct !== null
    ? stepsPct + '% of goal' + (!stepIsToday && latestStepsEntry ? ` · as of ${formatDate(latestStepsEntry.date)}` : '')
    : 'Not logged';
  const swStepsGoalLbl = document.getElementById('sw-steps-goal-lbl');
  if (swStepsGoalLbl) swStepsGoalLbl.textContent = `Goal: ${stepsGoal.toLocaleString()}`;

  // Steps tier badge
  const tierEl = document.getElementById('sw-steps-tier');
  if (tierEl) {
    if (stepsToday !== null) {
      const tier  = stepsToday < 5000 ? 'Sedentary' : stepsToday < 7500 ? 'Lightly Active' : stepsToday < 10000 ? 'Active' : 'Very Active';
      const tCol  = { 'Sedentary':'#ef4444', 'Lightly Active':'#f59e0b', 'Active':'#10b981', 'Very Active':'#06b6d4' };
      tierEl.textContent = tier;
      tierEl.style.background = tCol[tier] + '22';
      tierEl.style.color = tCol[tier];
    } else {
      tierEl.textContent = '—';
      tierEl.style.background = '#fef3c7';
      tierEl.style.color = '#d97706';
    }
  }

  // Steps streak
  const stepsStreak = calcGoalStreak(entries, 'steps', stepsGoal);
  const swStepsStreak = document.getElementById('sw-steps-streak');
  if (swStepsStreak) swStepsStreak.textContent = `🔥 ${stepsStreak}d streak`;

  // Steps weekly averages
  const stepsWeekAvg     = calcWeekAvg(entries, 'steps', 0);
  const stepsLastWkAvg   = calcWeekAvg(entries, 'steps', 7);
  const swStepsWeek      = document.getElementById('sw-steps-week');
  const swStepsLastweek  = document.getElementById('sw-steps-lastweek');
  if (swStepsWeek)     swStepsWeek.textContent     = stepsWeekAvg   !== null ? Math.round(stepsWeekAvg).toLocaleString()   : '—';
  if (swStepsLastweek) swStepsLastweek.textContent  = stepsLastWkAvg !== null ? Math.round(stepsLastWkAvg).toLocaleString() : '—';

  // ── Water ring ──
  updateRing('water-ring-fill', waterToday, waterGoal);
  const swWaterVal = document.getElementById('sw-water-val');
  if (swWaterVal) swWaterVal.textContent = waterToday !== null ? waterToday.toFixed(1) : '—';

  const waterPct = waterToday !== null ? Math.min(100, Math.round(waterToday / waterGoal * 100)) : null;
  const swWaterPct = document.getElementById('sw-water-pct');
  if (swWaterPct) swWaterPct.textContent = waterPct !== null
    ? waterPct + '% of goal' + (!waterIsToday && latestWaterEntry ? ` · as of ${formatDate(latestWaterEntry.date)}` : '')
    : 'Not logged';
  const swWaterGoalLbl = document.getElementById('sw-water-goal-lbl');
  if (swWaterGoalLbl) swWaterGoalLbl.textContent = `Goal: ${waterGoal.toFixed(1)} L`;

  // Water status badge
  const waterStatusEl = document.getElementById('sw-water-status');
  if (waterStatusEl) {
    if (waterToday !== null) {
      if (waterToday < 2.0) {
        waterStatusEl.textContent = '⚠️ Dehydrated';
        waterStatusEl.style.background = 'rgba(239,68,68,0.12)';
        waterStatusEl.style.color = '#ef4444';
      } else if (waterToday < waterGoal) {
        waterStatusEl.textContent = '💛 Below Goal';
        waterStatusEl.style.background = 'rgba(245,158,11,0.12)';
        waterStatusEl.style.color = '#f59e0b';
      } else {
        waterStatusEl.textContent = '✅ On Target';
        waterStatusEl.style.background = 'rgba(16,185,129,0.12)';
        waterStatusEl.style.color = '#10b981';
      }
    } else {
      waterStatusEl.textContent = '—';
    }
  }

  // Water streak
  const waterStreak = calcGoalStreak(entries, 'water_l', waterGoal);
  const swWaterStreak = document.getElementById('sw-water-streak');
  if (swWaterStreak) swWaterStreak.textContent = `💧 ${waterStreak}d streak`;

  // Water weekly averages
  const waterWeekAvg    = calcWeekAvg(entries, 'water_l', 0);
  const waterLastWkAvg  = calcWeekAvg(entries, 'water_l', 7);
  const swWaterWeek     = document.getElementById('sw-water-week');
  const swWaterLastweek = document.getElementById('sw-water-lastweek');
  if (swWaterWeek)     swWaterWeek.textContent     = waterWeekAvg   !== null ? waterWeekAvg.toFixed(1) + ' L'   : '—';
  if (swWaterLastweek) swWaterLastweek.textContent  = waterLastWkAvg !== null ? waterLastWkAvg.toFixed(1) + ' L' : '—';

  // ── Activity + Hydration Score ──
  const score = calcActivityHydrationScore(stepsToday, waterToday, stepsGoal, waterGoal);
  const scoreEl  = document.getElementById('sw-score');
  const scoreBar = document.getElementById('sw-score-bar');
  const scoreSub = document.getElementById('sw-score-sub');
  if (scoreEl) {
    if (score !== null) {
      scoreEl.textContent = score;
      if (scoreBar) {
        scoreBar.style.width      = score + '%';
        scoreBar.style.background = score >= 80 ? '#10b981' : score >= 50 ? '#f59e0b' : '#ef4444';
      }
      if (scoreSub) scoreSub.textContent = score >= 80 ? '🎉 Excellent day!' : score >= 50 ? '👍 Good progress' : '💪 Keep pushing';
    } else {
      scoreEl.textContent = '—';
      if (scoreSub) scoreSub.textContent = 'Log steps & water to see score';
    }
  }

  // ── Best Day Profile ──
  updateBestDayProfile(entries, stepsGoal, waterGoal);
}

function updateRing(id, value, goal) {
  const el = document.getElementById(id);
  if (!el) return;
  const circumference = 2 * Math.PI * 50; // r=50 → 314.16
  if (value === null || isNaN(value) || goal <= 0) {
    el.style.strokeDashoffset = circumference;
    return;
  }
  const pct = Math.min(1, value / goal);
  el.style.strokeDashoffset = (circumference * (1 - pct)).toFixed(2);
}

function calcGoalStreak(entries, field, goal) {
  const dateSet = {};
  entries.forEach(e => { dateSet[e.date] = e; });
  const today = new Date();
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const entry = dateSet[ds];
    const val = entry ? entry[field] : null;
    if (val !== null && !isNaN(val) && val >= goal) {
      streak++;
    } else if (i === 0) {
      continue; // today not yet logged — allow
    } else {
      break;
    }
  }
  return streak;
}

function calcWeekAvg(entries, field, offsetDays) {
  const endD   = new Date(); endD.setDate(endD.getDate() - offsetDays);
  const startD = new Date(endD); startD.setDate(startD.getDate() - 6);
  const vals = entries.filter(e => {
    const d = new Date(e.date + 'T00:00:00');
    return d >= startD && d <= endD && e[field] !== null && !isNaN(e[field]);
  }).map(e => e[field]);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function calcRowScore(steps, water, stepsGoal, waterGoal) {
  if (steps === null && water === null) return null;
  let score = 0;
  if (steps !== null && !isNaN(steps))  score += Math.min(50, (steps / stepsGoal) * 50);
  if (water !== null && !isNaN(water))  score += Math.min(50, (water / waterGoal) * 50);
  const parts = (steps !== null ? 1 : 0) + (water !== null ? 1 : 0);
  return Math.round(score / parts * 2);
}

function calcActivityHydrationScore(steps, water, stepsGoal, waterGoal) {
  return calcRowScore(steps, water, stepsGoal, waterGoal);
}

function updateBestDayProfile(entries, stepsGoal, waterGoal) {
  const el = document.getElementById('sw-best-profile');
  if (!el) return;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const paired = [];
  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i], prev = sorted[i - 1];
    const change = prev.weight - curr.weight;
    if (curr.steps !== null && !isNaN(curr.steps) && curr.water_l !== null && !isNaN(curr.water_l)) {
      paired.push({ change, steps: curr.steps, water: curr.water_l });
    }
  }
  if (paired.length < 3) {
    el.innerHTML = '<span style="color:var(--text-muted);font-size:0.75rem">Need at least 3 days with both steps &amp; water logged to detect patterns.</span>';
    return;
  }
  const goodDays = paired.filter(p => p.change > 0);
  if (!goodDays.length) {
    el.innerHTML = '<span style="color:var(--text-muted);font-size:0.75rem">No weight-loss days to analyze yet — keep logging!</span>';
    return;
  }
  const avgSteps = goodDays.reduce((a, b) => a + b.steps, 0) / goodDays.length;
  const avgWater = goodDays.reduce((a, b) => a + b.water, 0) / goodDays.length;
  const avgLoss  = goodDays.reduce((a, b) => a + b.change, 0) / goodDays.length;
  const stepsHit = avgSteps >= stepsGoal ? '✅' : avgSteps >= stepsGoal * 0.75 ? '🟡' : '🔴';
  const waterHit = avgWater >= waterGoal ? '✅' : avgWater >= waterGoal * 0.75 ? '🟡' : '🔴';
  el.innerHTML = `
    <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px">Based on your <strong style="color:var(--text-dark)">${goodDays.length}</strong> best loss day${goodDays.length !== 1 ? 's' : ''}</div>
    <div style="display:flex;gap:14px;flex-wrap:wrap">
      <div>
        <span style="font-size:1rem">${stepsHit}</span>
        <span style="font-size:0.82rem;font-weight:800;color:#f97316"> ${Math.round(avgSteps).toLocaleString()}</span>
        <span style="font-size:0.68rem;color:var(--text-muted)"> steps avg</span>
      </div>
      <div>
        <span style="font-size:1rem">${waterHit}</span>
        <span style="font-size:0.82rem;font-weight:800;color:#06b6d4"> ${avgWater.toFixed(1)} L</span>
        <span style="font-size:0.68rem;color:var(--text-muted)"> water avg</span>
      </div>
      <div>
        <span style="font-size:0.82rem;font-weight:800;color:#10b981">-${avgLoss.toFixed(2)} kg</span>
        <span style="font-size:0.68rem;color:var(--text-muted)"> avg daily loss</span>
      </div>
    </div>
    <div style="font-size:0.68rem;color:var(--text-muted);margin-top:8px">
      ${avgSteps < stepsGoal ? `💡 Aim for ${stepsGoal.toLocaleString()} steps to maximize results` : '🏆 You\'re hitting your steps goal on your best days!'}
    </div>`;
}

// ── Helpers ───────────────────────────────────────────────────
function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function normDateStr(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().split('T')[0];
  // Handle Google Sheets date serial or string
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return s;
}
