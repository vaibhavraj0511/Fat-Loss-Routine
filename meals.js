// ============================================================
// Fat Loss Portal — Meal Planner (meals.js)
// ============================================================

const MEALS = ['breakfast', 'lunch', 'snack', 'dinner'];
const MEAL_SPLITS = { breakfast: 0.20, lunch: 0.30, snack: 0.20, dinner: 0.30 };
const ROWS_PER_MEAL = 10;
const SUPP_ROWS = 6;
const PREWORKOUT_ROWS = 5;

let foodDB = []; // [{name, serving_size, serving_unit, protein_g, carbs_g, fats_g, calories_kcal}]

// ── Init ─────────────────────────────────────────────────────
let isSaving = false;
let isLoading = false;

document.addEventListener('DOMContentLoaded', () => {
  setTodayDate();
  loadSettingsIntoForm();
  buildAllMealRows();
  applyMacroTargetsToUI();
  loadFoodDatabase().then(() => {
    loadMealLog(document.getElementById('meal-date').value);
  });
  loadSupplements();
  loadWeeklyCalAvg();

  document.getElementById('meal-date').addEventListener('change', () => {
    if (!isSaving) loadMealLog(document.getElementById('meal-date').value);
  });
});

function setTodayDate() {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  document.getElementById('meal-date').value = today;
}

// ── Settings ─────────────────────────────────────────────────
function loadSettingsIntoForm() {
  const t = getMacroTargets();
  document.getElementById('s-weight').value      = t.body_weight_kg || '';
  document.getElementById('s-gender').value      = t.gender || 'Male';
  document.getElementById('s-maintenance').value = t.maintenance_calories || '';
  document.getElementById('s-calories').value    = t.daily_calorie_target || 1200;
  document.getElementById('s-protein').value     = t.protein_target_g || '';
  document.getElementById('s-carbs').value       = t.carbs_target_g || '';
  document.getElementById('s-fats').value        = t.fats_target_g || '';
  const sid = localStorage.getItem('fatLoss_sheetId');
  if (sid) document.getElementById('s-sheet-url').value = `https://docs.google.com/spreadsheets/d/${sid}`;
  updateMealSplits();
}

function saveSettings() {
  const targets = {
    body_weight_kg:       parseFloat(document.getElementById('s-weight').value) || 0,
    gender:               document.getElementById('s-gender').value,
    maintenance_calories: parseFloat(document.getElementById('s-maintenance').value) || 0,
    daily_calorie_target: parseFloat(document.getElementById('s-calories').value) || 1200,
    protein_target_g:     parseFloat(document.getElementById('s-protein').value) || 0,
    carbs_target_g:       parseFloat(document.getElementById('s-carbs').value) || 0,
    fats_target_g:        parseFloat(document.getElementById('s-fats').value) || 0
  };
  saveMacroTargets(targets);

  const urlInput = document.getElementById('s-sheet-url').value.trim();
  if (urlInput) {
    const match = urlInput.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (match) setSheetId(match[1]);
  }

  applyMacroTargetsToUI();
  bootstrap.Modal.getInstance(document.getElementById('settingsModal')).hide();
  showSuccess('Settings saved.');
}

function updateMealSplits() {
  const cal = parseFloat(document.getElementById('s-calories').value) || 1200;
  document.getElementById('split-breakfast').textContent = Math.round(cal * 0.20);
  document.getElementById('split-lunch').textContent     = Math.round(cal * 0.30);
  document.getElementById('split-snack').textContent     = Math.round(cal * 0.20);
  document.getElementById('split-dinner').textContent    = Math.round(cal * 0.30);
}

function applyMacroTargetsToUI() {
  const t = getMacroTargets();
  const cal = t.daily_calorie_target || 1200;
  MEALS.forEach(m => {
    const target = Math.round(cal * MEAL_SPLITS[m]);
    const hint = document.getElementById(`hint-${m}`);
    if (hint) hint.textContent = `Target: ${target} kcal`;
  });
  recalculateMacroSummary();
}

// ── Build meal rows ───────────────────────────────────────────
function buildAllMealRows() {
  MEALS.forEach(meal => {
    const tbody = document.getElementById(`rows-${meal}`);
    tbody.innerHTML = '';
    updateMealCount(meal);
  });
}

function updateMealCount(meal) {
  const el = document.getElementById(`count-${meal}`);
  if (!el) return;
  const count = document.querySelectorAll(`#rows-${meal} tr`).length;
  el.textContent = count === 0 ? '0 items' : `${count} item${count !== 1 ? 's' : ''}`;
}

function createMealRow(meal, num) {
  const tr = document.createElement('tr');
  tr.dataset.meal = meal;
  tr.innerHTML = `
    <td class="row-num" style="color:var(--text-muted);font-size:0.7rem">${num}</td>
    <td style="position:relative">
      <input type="text" class="food-input form-control form-control-sm"
        placeholder="Type food..." autocomplete="off"
        oninput="showFoodSuggestions(this)"
        onblur="hideFoodSuggestions(this,300)"
        style="min-width:120px;background:transparent;border-color:transparent" />
      <div class="food-suggestions" style="display:none;position:absolute;top:100%;left:0;right:0;background:#fff;border:1px solid var(--border);border-radius:var(--radius-sm);z-index:200;max-height:180px;overflow-y:auto;box-shadow:var(--shadow-md)"></div>
    </td>
    <td class="unit-cell" style="color:var(--text-muted);font-size:0.72rem;white-space:nowrap">—</td>
    <td><input type="number" class="qty-input form-control form-control-sm" min="0" step="0.1" value=""
         oninput="onQtyChange(this)" style="width:54px;background:transparent;border-color:transparent" /></td>
    <td class="calc-cell protein-cell" style="color:var(--text-muted);font-size:0.75rem">—</td>
    <td class="calc-cell carbs-cell" style="color:var(--text-muted);font-size:0.75rem">—</td>
    <td class="calc-cell fats-cell" style="color:var(--text-muted);font-size:0.75rem">—</td>
    <td class="calc-cell fiber-cell" style="color:#34d399;font-size:0.75rem">—</td>
    <td class="calc-cell cal-cell" style="font-weight:600;font-size:0.75rem">—</td>
    <td><button class="del-row-btn" style="background:none;border:none;cursor:pointer;color:var(--red);font-size:0.85rem;padding:2px 4px;opacity:0.6" title="Delete row">✕</button></td>`;
  tr.querySelector('.del-row-btn').addEventListener('click', function() {
    deleteMealRow(this);
  });
  return tr;
}

function addMealRow(meal) {
  const tbody = document.getElementById(`rows-${meal}`);
  const num = tbody.rows.length + 1;
  const tr = createMealRow(meal, num);
  tbody.appendChild(tr);
  // Focus the food input when manually adding
  setTimeout(() => tr.querySelector('.food-input')?.focus(), 50);
  updateMealCount(meal);
}

function deleteMealRow(btn) {
  let tr = btn.parentElement;
  while (tr && tr.tagName !== 'TR') tr = tr.parentElement;
  if (!tr || !tr.dataset.meal) { console.error('deleteMealRow: could not find data row'); return; }
  const meal = tr.dataset.meal;
  isSaving = true;
  tr.parentNode.removeChild(tr);
  renumberMealRows(meal);
  updateMealCount(meal);
  recalculateSectionTotals();
  setTimeout(() => saveMealLog(), 50);
}

function renumberMealRows(meal) {
  const rows = document.querySelectorAll(`#rows-${meal} tr`);
  rows.forEach((tr, i) => {
    const numCell = tr.querySelector('.row-num');
    if (numCell) numCell.textContent = i + 1;
  });
}

function buildSuppRows() {
  const tbody = document.getElementById('rows-supplements');
  tbody.innerHTML = '';
}

function buildPreworkoutRows() {
  const tbody = document.getElementById('rows-preworkout');
  tbody.innerHTML = '';
}

// ── Supplements: load from Google Sheets ─────────────────────
const SUPP_DEFAULTS = [];
const PREWORKOUT_DEFAULTS = [];

async function loadSupplements() {
  try {
    const url = `${APPS_SCRIPT_URL}?action=getSupplements`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.statusText);
    const json = await res.json();

    // Only use sheet data if it has the expected structure
    const sheetData = (json.data && Array.isArray(json.data) && json.data.length > 0) ? json.data : null;

    // Only use sheet data if it has at least one row with a non-empty name
    const hasRealData = sheetData && sheetData.some(r => r.name && r.name.trim());
    const suppData = (hasRealData && sheetData.filter(r => r.type === 'supplement' && r.name).length > 0)
      ? sheetData.filter(r => r.type === 'supplement') : SUPP_DEFAULTS;
    const preData  = (hasRealData && sheetData.filter(r => r.type === 'preworkout' && r.name).length > 0)
      ? sheetData.filter(r => r.type === 'preworkout') : PREWORKOUT_DEFAULTS;

    renderSuppRows(suppData);
    renderPreworkoutRows(preData);
  } catch (e) {
    // Fall back to defaults on any error
    renderSuppRows(SUPP_DEFAULTS);
    renderPreworkoutRows(PREWORKOUT_DEFAULTS);
  }
}

function renderSuppRows(items) {
  const tbody = document.getElementById('rows-supplements');
  tbody.innerHTML = '';
  items.forEach((s, i) => appendSuppRow(tbody, i + 1, s, 'supplement'));
}

function renderPreworkoutRows(items) {
  const tbody = document.getElementById('rows-preworkout');
  tbody.innerHTML = '';
  items.forEach((p, i) => appendSuppRow(tbody, i + 1, p, 'preworkout'));
}

function appendSuppRow(tbody, num, data, type) {
  const isSupp = type === 'supplement';
  const tr = document.createElement('tr');
  tr.dataset.suppType = type;
  tr.innerHTML = `
    <td style="color:var(--text-muted);font-size:0.7rem">${num}</td>
    <td><input type="text" class="form-control form-control-sm" style="background:transparent;border-color:transparent"
      value="${(data.name || '').replace(/"/g,'&quot;')}" placeholder="Name..."
      onchange="saveSupplements()" /></td>
    <td><input type="text" class="form-control form-control-sm" style="background:transparent;border-color:transparent"
      value="${(data.serving_size || '').replace(/"/g,'&quot;')}" placeholder="Serving..."
      onchange="saveSupplements()" /></td>
    ${isSupp ? `<td><select class="form-select form-select-sm" style="background:transparent;border-color:transparent" onchange="saveSupplements()">
      ${['Breakfast','Lunch','Snack','Dinner','Pre-Workout','Post-Workout'].map(opt =>
        `<option${(data.timing||'')=== opt?' selected':''}>${opt}</option>`).join('')}
    </select></td>` : ''}
    <td><button style="background:none;border:none;cursor:pointer;color:var(--red);font-size:0.85rem;padding:2px 4px;opacity:0.6"
      title="Delete row" onclick="deleteSuppRow(this)">✕</button></td>`;
  tbody.appendChild(tr);
}

function addSuppRow(type) {
  const tbody = document.getElementById(type === 'supplement' ? 'rows-supplements' : 'rows-preworkout');
  const num = tbody.rows.length + 1;
  appendSuppRow(tbody, num, { name:'', serving_size:'', timing:'Breakfast' }, type);
  // Focus the name input
  setTimeout(() => tbody.lastElementChild?.querySelector('input')?.focus(), 50);
}

function deleteSuppRow(btn) {
  const tr = btn.closest('tr');
  const tbody = tr.parentNode;
  tr.remove();
  // Renumber
  Array.from(tbody.rows).forEach((r, i) => {
    const numCell = r.cells[0];
    if (numCell) numCell.textContent = i + 1;
  });
  saveSupplements();
}

async function saveSupplements() {
  const rows = [];
  document.querySelectorAll('#rows-supplements tr').forEach(tr => {
    const inputs = tr.querySelectorAll('input');
    const select = tr.querySelector('select');
    rows.push({
      type: 'supplement',
      name: inputs[0]?.value?.trim() || '',
      serving_size: inputs[1]?.value?.trim() || '',
      timing: select?.value || ''
    });
  });
  document.querySelectorAll('#rows-preworkout tr').forEach(tr => {
    const inputs = tr.querySelectorAll('input');
    rows.push({
      type: 'preworkout',
      name: inputs[0]?.value?.trim() || '',
      serving_size: inputs[1]?.value?.trim() || '',
      timing: ''
    });
  });
  try {
    await writeSheet({ tab: 'SUPPLEMENTS', action: 'save_supplements', data: rows });
  } catch (e) {
    console.warn('Supplements save failed:', e.message);
  }
}

// ── Food Database ─────────────────────────────────────────────
async function loadFoodDatabase() {
  // Try tab names in order of preference
  const tabsToTry = ['FOOD DATABASE', 'Food Database', 'food database', 'Sheet1'];
  let rows = null;
  let lastError = '';

  for (const tab of tabsToTry) {
    try {
      rows = await readSheet(tab);
      if (rows && rows.length > 0) break;
    } catch (e) {
      lastError = e.message;
    }
  }

  if (!rows || rows.length === 0) {
    showError(`Could not load food database: ${lastError}. <button class="btn btn-sm btn-outline-light ms-2" onclick="loadFoodDatabase()">Retry</button>`);
    return;
  }

  // Detect header row — if column D of row 0 is not a number, skip it
  const dataRows = rows[0] && isNaN(parseFloat(rows[0][3])) ? rows.slice(1) : rows;

  foodDB = dataRows
    .filter(r => r[0] && r[0].trim() && r[0].trim().toLowerCase() !== 'food name')
    .map(r => ({
      name:          r[0].trim(),
      serving_size:  parseFloat(r[1]) || 1,
      serving_unit:  r[2] || '',
      protein_g:     parseFloat(r[3]) || 0,
      carbs_g:       parseFloat(r[4]) || 0,
      fats_g:        parseFloat(r[5]) || 0,
      calories_kcal: parseFloat(r[6]) || 0,
      fiber_g:       parseFloat(r[7]) || 0
    }));

  populateDropdowns();
}

function populateDropdowns() {
  // No-op: typeahead uses foodDB directly, no dropdowns to populate
}

// ── Typeahead suggestions ─────────────────────────────────────
function showFoodSuggestions(input) {
  const q   = input.value.toLowerCase().trim();
  const box = input.nextElementSibling;
  if (!q) { box.style.display = 'none'; return; }

  const matches = foodDB.filter(f => f.name.toLowerCase().includes(q)).slice(0, 12);
  if (!matches.length) { box.style.display = 'none'; return; }

  box.innerHTML = matches.map(f =>
    `<div class="food-suggestion-item"
      style="padding:6px 10px;cursor:pointer;font-size:0.82rem;border-bottom:1px solid var(--border)"
      onmousedown="selectMealFood(this,'${f.name.replace(/'/g,"\\'")}')">
      ${f.name}
      <span style="color:var(--text-muted);font-size:0.72rem">${f.serving_unit} · P:${f.protein_g}g · ${f.calories_kcal}kcal</span>
    </div>`
  ).join('');
  box.style.display = 'block';
}

function hideFoodSuggestions(input, delay) {
  setTimeout(() => {
    const box = input.nextElementSibling;
    if (box) box.style.display = 'none';
  }, delay);
}

function selectMealFood(item, name) {
  const tr    = item.closest('tr');
  const input = tr.querySelector('.food-input');
  input.value = name;
  item.closest('.food-suggestions').style.display = 'none';
  onFoodSelect(input);
}

function onFoodSelect(input) {
  const tr   = input.closest('tr');
  const food = foodDB.find(f => f.name === input.value.trim());
  if (!food) {
    tr.querySelector('.unit-cell').textContent = '—';
    clearRowCalcs(tr);
    return;
  }
  tr.querySelector('.unit-cell').textContent = food.serving_unit || '—';
  const qtyInput = tr.querySelector('.qty-input');
  if (!qtyInput.value) qtyInput.value = food.serving_size;
  recalculateRow(tr);
}

function onQtyChange(input) {
  recalculateRow(input.closest('tr'));
}

function recalculateRow(tr) {
  const input = tr.querySelector('.food-input');
  const qty   = parseFloat(tr.querySelector('.qty-input').value);
  const food  = foodDB.find(f => f.name === (input?.value || '').trim());

  if (!food || !qty || qty <= 0) {
    clearRowCalcs(tr);
    recalculateSectionTotals();
    return;
  }

  const ratio = qty / food.serving_size;
  tr.querySelector('.protein-cell').textContent = (food.protein_g     * ratio).toFixed(1);
  tr.querySelector('.carbs-cell').textContent   = (food.carbs_g       * ratio).toFixed(1);
  tr.querySelector('.fats-cell').textContent    = (food.fats_g        * ratio).toFixed(1);
  tr.querySelector('.fiber-cell').textContent   = ((food.fiber_g || 0) * ratio).toFixed(1);
  tr.querySelector('.cal-cell').textContent     = (food.calories_kcal * ratio).toFixed(1);
  recalculateSectionTotals();
}

function clearRowCalcs(tr) {
  tr.querySelector('.protein-cell').textContent = '—';
  tr.querySelector('.carbs-cell').textContent   = '—';
  tr.querySelector('.fats-cell').textContent    = '—';
  tr.querySelector('.fiber-cell').textContent   = '—';
  tr.querySelector('.cal-cell').textContent     = '—';
}

// ── Section totals ────────────────────────────────────────────
function recalculateSectionTotals() {
  MEALS.forEach(meal => {
    let p = 0, c = 0, f = 0, fiber = 0, cal = 0;
    document.querySelectorAll(`#rows-${meal} tr`).forEach(tr => {
      p     += parseFloat(tr.querySelector('.protein-cell')?.textContent) || 0;
      c     += parseFloat(tr.querySelector('.carbs-cell')?.textContent)   || 0;
      f     += parseFloat(tr.querySelector('.fats-cell')?.textContent)    || 0;
      fiber += parseFloat(tr.querySelector('.fiber-cell')?.textContent)   || 0;
      cal   += parseFloat(tr.querySelector('.cal-cell')?.textContent)     || 0;
    });
    document.getElementById(`tot-p-${meal}`).textContent     = p.toFixed(1);
    document.getElementById(`tot-c-${meal}`).textContent     = c.toFixed(1);
    document.getElementById(`tot-f-${meal}`).textContent     = f.toFixed(1);
    const fiberEl = document.getElementById(`tot-fiber-${meal}`);
    if (fiberEl) fiberEl.textContent = fiber.toFixed(1);
    document.getElementById(`tot-cal-${meal}`).textContent   = cal.toFixed(1);

    // Calorie hint colour
    const t = getMacroTargets();
    const target = Math.round((t.daily_calorie_target || 1200) * MEAL_SPLITS[meal]);
    const hint = document.getElementById(`hint-${meal}`);
    if (hint) {
      hint.textContent = cal > target
        ? `Over target (${target} kcal)`
        : `Target: ${target} kcal`;
      hint.classList.toggle('over', cal > target);
    }
  });
  recalculateMacroSummary();
}

// ── Macro summary ─────────────────────────────────────────────
function recalculateMacroSummary() {
  let totalP = 0, totalC = 0, totalF = 0, totalFiber = 0, totalCal = 0;
  MEALS.forEach(meal => {
    totalP     += parseFloat(document.getElementById(`tot-p-${meal}`).textContent)     || 0;
    totalC     += parseFloat(document.getElementById(`tot-c-${meal}`).textContent)     || 0;
    totalF     += parseFloat(document.getElementById(`tot-f-${meal}`).textContent)     || 0;
    totalFiber += parseFloat(document.getElementById(`tot-fiber-${meal}`)?.textContent) || 0;
    totalCal   += parseFloat(document.getElementById(`tot-cal-${meal}`).textContent)   || 0;
  });

  document.getElementById('sum-calories').textContent = totalCal.toFixed(1);
  document.getElementById('sum-protein').textContent  = totalP.toFixed(1);
  document.getElementById('sum-carbs').textContent    = totalC.toFixed(1);
  document.getElementById('sum-fats').textContent     = totalF.toFixed(1);
  const fiberSumEl = document.getElementById('sum-fiber');
  if (fiberSumEl) fiberSumEl.textContent = totalFiber.toFixed(1);

  const target = getMacroTargets().daily_calorie_target || 1200;
  const remaining = target - totalCal;
  const remEl = document.getElementById('sum-remaining');
  remEl.textContent = remaining.toFixed(1);
  remEl.className = 'macro-bar-val ' + (remaining < 0 ? 'red' : 'green');

  document.getElementById('macro-summary').classList.toggle('over-target', totalCal > target);
}

// ── Meal log save / load ──────────────────────────────────────
async function saveMealLog() {
  const date = document.getElementById('meal-date').value;
  if (!date) { showError('Please select a date first.'); return; }

  isSaving = true;
  const rows = [];
  MEALS.forEach(meal => {
    const mealRows = document.querySelectorAll(`#rows-${meal} tr`);
    mealRows.forEach(tr => {
      const food = tr.querySelector('.food-input')?.value?.trim();
      const qty  = parseFloat(tr.querySelector('.qty-input')?.value);
      if (!food || !qty) return;
      rows.push({
        date,
        meal_section:  meal,
        food_name:     food,
        quantity:      qty,
        protein_g:     parseFloat(tr.querySelector('.protein-cell')?.textContent) || 0,
        carbs_g:       parseFloat(tr.querySelector('.carbs-cell')?.textContent)   || 0,
        fats_g:        parseFloat(tr.querySelector('.fats-cell')?.textContent)    || 0,
        calories_kcal: parseFloat(tr.querySelector('.cal-cell')?.textContent)     || 0,
        unit:          tr.querySelector('.unit-cell')?.textContent?.trim() || '—',
        fiber_g:       parseFloat(tr.querySelector('.fiber-cell')?.textContent)   || 0
      });
    });
  });

  try {
    const result = await writeSheet({ tab: 'Meal Log', action: 'upsert_date', date, data: rows });
    if (result && result.success === false) {
      showError('Save failed: ' + (result.error || 'Unknown error'));
    } else {
      showSuccess('Meal log saved.');
    }
  } catch (e) {
    showError('Save failed: ' + e.message);
  } finally {
    isSaving = false;
  }
}

async function loadMealLog(date) {
  if (!date || isSaving) return;
  isLoading = true;
  try {
    const rows = await readSheet('Meal Log');
    if (isSaving) return; // abort if a save started while we were fetching

    buildAllMealRows();

    const dateRows = rows.filter(r => r[0] === date);
    const mealCounters = { breakfast: 0, lunch: 0, snack: 0, dinner: 0 };

    dateRows.forEach(r => {
      const meal = (r[1] || '').toLowerCase();
      if (!MEALS.includes(meal)) return;
      const idx = mealCounters[meal];
      mealCounters[meal]++;

      const tbody = document.getElementById(`rows-${meal}`);
      while (tbody.rows.length <= idx) {
        tbody.appendChild(createMealRow(meal, tbody.rows.length + 1));
      }
      const tr = tbody.rows[idx];
      if (!tr) return;

      const foodName = r[2] || '';
      const qty      = r[3] || '';
      const proteinG = parseFloat(r[4]) || 0;
      const carbsG   = parseFloat(r[5]) || 0;
      const fatsG    = parseFloat(r[6]) || 0;
      const calKcal  = parseFloat(r[7]) || 0;
      const unit     = r[8] || '—';
      const fiberG   = parseFloat(r[9]) || 0;

      tr.querySelector('.food-input').value = foodName;
      tr.querySelector('.qty-input').value  = qty;

      const food = foodDB.find(f => f.name === foodName);
      tr.querySelector('.unit-cell').textContent = (unit && unit !== '—') ? unit : (food ? food.serving_unit : '—');

      if (foodName && qty) {
        tr.querySelector('.protein-cell').textContent = proteinG.toFixed(1);
        tr.querySelector('.carbs-cell').textContent   = carbsG.toFixed(1);
        tr.querySelector('.fats-cell').textContent    = fatsG.toFixed(1);
        const fiberCell = tr.querySelector('.fiber-cell');
        if (fiberCell) fiberCell.textContent = fiberG.toFixed(1);
        tr.querySelector('.cal-cell').textContent     = calKcal.toFixed(1);
      }
    });

    recalculateSectionTotals();
    MEALS.forEach(m => updateMealCount(m));
  } catch (e) {
    console.warn('Could not load meal log:', e.message);
  } finally {
    isLoading = false;
  }
}

// ── Copy Yesterday ────────────────────────────────────────────
async function copyYesterday() {
  const dateInput = document.getElementById('meal-date');
  const today = dateInput.value;
  if (!today) return;
  const yest = new Date(today + 'T00:00:00');
  yest.setDate(yest.getDate() - 1);
  const yestStr = `${yest.getFullYear()}-${String(yest.getMonth()+1).padStart(2,'0')}-${String(yest.getDate()).padStart(2,'0')}`;
  try {
    const rows = await readSheet('Meal Log');
    const normDate = v => {
      if (!v) return '';
      if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
      return String(v).trim();
    };
    const yestRows = rows.filter(r => normDate(r[0]) === yestStr);
    if (!yestRows.length) { showError(`No meals logged for ${yestStr}.`); return; }
    buildAllMealRows();
    const mealCounters = { breakfast: 0, lunch: 0, snack: 0, dinner: 0 };
    yestRows.forEach(r => {
      const meal = (r[1] || '').toLowerCase();
      if (!MEALS.includes(meal)) return;
      const idx = mealCounters[meal];
      mealCounters[meal]++;
      const tbody = document.getElementById(`rows-${meal}`);
      while (tbody.rows.length <= idx) tbody.appendChild(createMealRow(meal, tbody.rows.length + 1));
      const tr = tbody.rows[idx];
      if (!tr) return;
      const foodName = r[2] || '';
      const qty = r[3] || '';
      const unit = r[8] || '—';
      const fiberG = parseFloat(r[9]) || 0;
      tr.querySelector('.food-input').value = foodName;
      tr.querySelector('.qty-input').value = qty;
      const food = foodDB.find(f => f.name === foodName);
      tr.querySelector('.unit-cell').textContent = (unit && unit !== '—') ? unit : (food ? food.serving_unit : '—');
      if (foodName && qty) {
        tr.querySelector('.protein-cell').textContent = (parseFloat(r[4]) || 0).toFixed(1);
        tr.querySelector('.carbs-cell').textContent   = (parseFloat(r[5]) || 0).toFixed(1);
        tr.querySelector('.fats-cell').textContent    = (parseFloat(r[6]) || 0).toFixed(1);
        const fiberCell = tr.querySelector('.fiber-cell');
        if (fiberCell) fiberCell.textContent = fiberG.toFixed(1);
        tr.querySelector('.cal-cell').textContent     = (parseFloat(r[7]) || 0).toFixed(1);
      }
    });
    recalculateSectionTotals();
    MEALS.forEach(m => updateMealCount(m));
    showSuccess(`Copied meals from ${yestStr}. Save when ready.`);
  } catch (e) {
    showError('Could not copy yesterday: ' + e.message);
  }
}

// ── Weekly calorie average ────────────────────────────────────
async function loadWeeklyCalAvg() {
  try {
    const rows = await readSheet('Meal Log');
    const normDate = v => {
      if (!v) return '';
      if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
      return String(v).trim();
    };
    const today = new Date();
    const dailyTotals = {};
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const s = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      dailyTotals[s] = 0;
    }
    rows.forEach(r => {
      const ds = normDate(r[0]);
      if (ds in dailyTotals) dailyTotals[ds] += parseFloat(r[7]) || 0;
    });
    const logged = Object.values(dailyTotals).filter(v => v > 0);
    if (logged.length > 0) {
      const avg = Math.round(logged.reduce((a, b) => a + b, 0) / logged.length);
      const el = document.getElementById('weekly-avg-cal');
      if (el) el.textContent = avg.toLocaleString();
    }
  } catch (e) {
    console.warn('Could not load weekly avg:', e.message);
  }
}

// ── Water log shortcut ────────────────────────────────────────
async function logQuickWater() {
  const val = parseFloat(document.getElementById('quick-water-input').value);
  if (!val || val <= 0) { showError('Enter a valid water amount.'); return; }
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  try {
    await writeSheet({ tab: 'Weight Log', action: 'upsert', data: [{ date: todayStr, water_l: val }] });
    const statusEl = document.getElementById('quick-water-status');
    if (statusEl) statusEl.textContent = `✓ ${val}L logged`;
    setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 3000);
  } catch (e) {
    showError('Could not log water: ' + e.message);
  }
}

// ============================================================
// Meal Suggestion Wizard
// ============================================================

let mwizDiet = null;   // 'nonveg' | 'veg' | 'vegan'
let mwizSupp = null;   // 'yes' | 'no'

// ── Meal plan data ────────────────────────────────────────────
// Each food item: { name, qty, unit, p, c, f, cal }
// Quantities are for a ~1200 kcal base; we scale proportionally.

const MEAL_PLANS = {
  nonveg: {
    breakfast: [
      { name:'Oats (Rolled)',          qty:60,  unit:'g',   p:8,  c:40, f:4,  cal:228 },
      { name:'Whole Eggs',             qty:2,   unit:'pcs', p:12, c:1,  f:10, cal:140 },
      { name:'Banana',                 qty:1,   unit:'pcs', p:1,  c:27, f:0,  cal:105 },
    ],
    lunch: [
      { name:'Chicken Breast (cooked)',qty:150, unit:'g',   p:45, c:0,  f:5,  cal:225 },
      { name:'Brown Rice (cooked)',    qty:150, unit:'g',   p:4,  c:33, f:1,  cal:165 },
      { name:'Mixed Vegetables',       qty:100, unit:'g',   p:2,  c:10, f:0,  cal:50  },
    ],
    snack: [
      { name:'Greek Yogurt (plain)',   qty:150, unit:'g',   p:15, c:8,  f:1,  cal:100 },
      { name:'Almonds',               qty:20,  unit:'g',   p:4,  c:3,  f:10, cal:116 },
    ],
    dinner: [
      { name:'Salmon Fillet',          qty:150, unit:'g',   p:34, c:0,  f:12, cal:250 },
      { name:'Sweet Potato (boiled)',  qty:150, unit:'g',   p:2,  c:30, f:0,  cal:130 },
      { name:'Broccoli (steamed)',     qty:100, unit:'g',   p:3,  c:7,  f:0,  cal:35  },
    ],
  },
  veg: {
    breakfast: [
      { name:'Oats (Rolled)',          qty:60,  unit:'g',   p:8,  c:40, f:4,  cal:228 },
      { name:'Paneer (low-fat)',        qty:80,  unit:'g',   p:14, c:3,  f:6,  cal:120 },
      { name:'Apple',                  qty:1,   unit:'pcs', p:0,  c:25, f:0,  cal:95  },
    ],
    lunch: [
      { name:'Paneer (low-fat)',       qty:100, unit:'g',   p:18, c:4,  f:8,  cal:160 },
      { name:'Brown Rice (cooked)',    qty:150, unit:'g',   p:4,  c:33, f:1,  cal:165 },
      { name:'Dal (cooked)',           qty:100, unit:'g',   p:9,  c:20, f:1,  cal:116 },
    ],
    snack: [
      { name:'Greek Yogurt (plain)',   qty:150, unit:'g',   p:15, c:8,  f:1,  cal:100 },
      { name:'Walnuts',               qty:20,  unit:'g',   p:4,  c:4,  f:13, cal:131 },
    ],
    dinner: [
      { name:'Tofu (firm)',            qty:150, unit:'g',   p:18, c:3,  f:9,  cal:144 },
      { name:'Quinoa (cooked)',        qty:150, unit:'g',   p:6,  c:30, f:3,  cal:165 },
      { name:'Spinach (sautéed)',      qty:100, unit:'g',   p:3,  c:4,  f:1,  cal:35  },
    ],
  },
  vegan: {
    breakfast: [
      { name:'Oats (Rolled)',          qty:60,  unit:'g',   p:8,  c:40, f:4,  cal:228 },
      { name:'Almond Milk',            qty:200, unit:'ml',  p:2,  c:8,  f:3,  cal:60  },
      { name:'Banana',                 qty:1,   unit:'pcs', p:1,  c:27, f:0,  cal:105 },
    ],
    lunch: [
      { name:'Chickpeas (cooked)',     qty:150, unit:'g',   p:11, c:30, f:3,  cal:180 },
      { name:'Brown Rice (cooked)',    qty:150, unit:'g',   p:4,  c:33, f:1,  cal:165 },
      { name:'Mixed Vegetables',       qty:100, unit:'g',   p:2,  c:10, f:0,  cal:50  },
    ],
    snack: [
      { name:'Peanut Butter',          qty:30,  unit:'g',   p:8,  c:6,  f:16, cal:188 },
      { name:'Rice Cakes',             qty:2,   unit:'pcs', p:1,  c:14, f:0,  cal:70  },
    ],
    dinner: [
      { name:'Lentils (cooked)',       qty:150, unit:'g',   p:14, c:28, f:1,  cal:173 },
      { name:'Sweet Potato (boiled)',  qty:150, unit:'g',   p:2,  c:30, f:0,  cal:130 },
      { name:'Broccoli (steamed)',     qty:100, unit:'g',   p:3,  c:7,  f:0,  cal:35  },
    ],
  },
};

const SUPP_PLANS = {
  nonveg: [
    { name:'Whey Protein Isolate', size:'1 scoop (30g)', meal:'Post-Workout' },
    { name:'Creatine Monohydrate', size:'5g',            meal:'Post-Workout' },
    { name:'Multivitamin',         size:'1 tablet',      meal:'Breakfast'    },
    { name:'Fish Oil (Omega-3)',   size:'1g capsule',    meal:'Dinner'       },
  ],
  veg: [
    { name:'Whey Protein Isolate', size:'1 scoop (30g)', meal:'Post-Workout' },
    { name:'Creatine Monohydrate', size:'5g',            meal:'Post-Workout' },
    { name:'Multivitamin',         size:'1 tablet',      meal:'Breakfast'    },
    { name:'Vitamin B12',          size:'500mcg',        meal:'Breakfast'    },
  ],
  vegan: [
    { name:'Pea Protein Powder',   size:'1 scoop (30g)', meal:'Post-Workout' },
    { name:'Creatine Monohydrate', size:'5g',            meal:'Post-Workout' },
    { name:'Vitamin B12',          size:'500mcg',        meal:'Breakfast'    },
    { name:'Vitamin D3',           size:'1000 IU',       meal:'Breakfast'    },
    { name:'Omega-3 (Algae)',      size:'1 capsule',     meal:'Dinner'       },
  ],
};

// ── Wizard open/close ─────────────────────────────────────────
function openMealWizard() {
  mwizDiet = null;
  mwizSupp = null;
  document.querySelectorAll('.diet-card').forEach(el => el.classList.remove('selected'));
  document.querySelectorAll('.supp-card').forEach(el => el.classList.remove('selected'));
  document.getElementById('mwiz-next1').disabled = true;
  document.getElementById('mwiz-next2').disabled = true;
  // Reset to step 1
  document.getElementById('mwiz-step1').style.display = '';
  document.getElementById('mwiz-step2').style.display = 'none';
  document.getElementById('mwiz-step3').style.display = 'none';
  document.getElementById('mwiz-s1').className = 'wiz-step active';
  document.getElementById('mwiz-s2').className = 'wiz-step';
  document.getElementById('mwiz-s3').className = 'wiz-step';
  document.getElementById('mwiz-d1').className = 'wiz-divider';
  document.getElementById('mwiz-d2').className = 'wiz-divider';
  document.getElementById('meal-wiz').classList.add('show');
}

function closeMealWizard() {
  document.getElementById('meal-wiz').classList.remove('show');
}

// ── Step navigation ───────────────────────────────────────────
function mwizSelectDiet(type) {
  mwizDiet = type;
  document.querySelectorAll('.diet-card').forEach(el => el.classList.remove('selected'));
  document.getElementById('dc-' + type).classList.add('selected');
  document.getElementById('mwiz-next1').disabled = false;
}

function mwizSelectSupp(choice) {
  mwizSupp = choice;
  document.querySelectorAll('.supp-card').forEach(el => el.classList.remove('selected'));
  document.getElementById('sc-' + choice).classList.add('selected');
  document.getElementById('mwiz-next2').disabled = false;
}

function mwizGoStep2() {
  document.getElementById('mwiz-s1').className = 'wiz-step done';
  document.getElementById('mwiz-s2').className = 'wiz-step active';
  document.getElementById('mwiz-d1').className = 'wiz-divider done';
  document.getElementById('mwiz-step1').style.display = 'none';
  document.getElementById('mwiz-step2').style.display = '';
}

function mwizGoStep1() {
  document.getElementById('mwiz-s1').className = 'wiz-step active';
  document.getElementById('mwiz-s2').className = 'wiz-step';
  document.getElementById('mwiz-d1').className = 'wiz-divider';
  document.getElementById('mwiz-step1').style.display = '';
  document.getElementById('mwiz-step2').style.display = 'none';
}

function mwizGoStep3() {
  document.getElementById('mwiz-s2').className = 'wiz-step done';
  document.getElementById('mwiz-s3').className = 'wiz-step active';
  document.getElementById('mwiz-d2').className = 'wiz-divider done';
  document.getElementById('mwiz-step2').style.display = 'none';
  document.getElementById('mwiz-step3').style.display = '';
  mwizRenderPreview();
}

function mwizGoStep2Back() {
  document.getElementById('mwiz-s2').className = 'wiz-step active';
  document.getElementById('mwiz-s3').className = 'wiz-step';
  document.getElementById('mwiz-d2').className = 'wiz-divider';
  document.getElementById('mwiz-step2').style.display = '';
  document.getElementById('mwiz-step3').style.display = 'none';
}

// ── Preview rendering ─────────────────────────────────────────
function mwizRenderPreview() {
  const t = getMacroTargets();
  const targetCal = t.daily_calorie_target || 1200;
  const plan = MEAL_PLANS[mwizDiet];

  // Base calories of the plan
  const baseCal = Object.values(plan).flat().reduce((s, f) => s + f.cal, 0);
  const scale = targetCal / baseCal;

  const dietLabel = { nonveg:'Non-Veg 🍗', veg:'Vegetarian 🥗', vegan:'Vegan 🌱' }[mwizDiet];
  const suppLabel = mwizSupp === 'yes' ? 'With Supplements 💊' : 'No Supplements 🚫';

  document.getElementById('mwiz-preview-title').textContent = `${dietLabel} · ${suppLabel}`;

  // Calorie info box
  const proteinTarget = t.protein_target_g || Math.round(targetCal * 0.30 / 4);
  const carbsTarget   = t.carbs_target_g   || Math.round(targetCal * 0.40 / 4);
  const fatsTarget    = t.fats_target_g    || Math.round(targetCal * 0.30 / 9);
  document.getElementById('mwiz-cal-info').innerHTML = `
    <div class="ci-row"><span class="ci-label">Daily Calorie Target</span><span class="ci-val">${targetCal} kcal</span></div>
    <div class="ci-row"><span class="ci-label">Protein Target</span><span class="ci-val">${proteinTarget}g</span></div>
    <div class="ci-row"><span class="ci-label">Carbs Target</span><span class="ci-val">${carbsTarget}g</span></div>
    <div class="ci-row"><span class="ci-label">Fats Target</span><span class="ci-val">${fatsTarget}g</span></div>
    <div style="font-size:.68rem;color:var(--text-muted);margin-top:4px">Quantities scaled to your calorie target (base: ${Math.round(baseCal)} kcal)</div>`;

  const mealIcons = { breakfast:'🌅 Breakfast', lunch:'🍱 Lunch', snack:'🥜 Snack', dinner:'🌙 Dinner' };
  let html = '';
  MEALS.forEach(meal => {
    const items = plan[meal];
    const mealCal = Math.round(items.reduce((s, f) => s + f.cal * scale, 0));
    html += `<div class="meal-preview-section">
      <div class="meal-preview-header">
        <span>${mealIcons[meal]}</span>
        <span class="cal-badge">${mealCal} kcal</span>
      </div>
      <table class="meal-preview-table">`;
    items.forEach(f => {
      const scaledQty = Math.round(f.qty * scale);
      const scaledCal = Math.round(f.cal * scale);
      const scaledP   = (f.p * scale).toFixed(1);
      const scaledC   = (f.c * scale).toFixed(1);
      const scaledF   = (f.f * scale).toFixed(1);
      html += `<tr>
        <td class="food-name">${f.name}</td>
        <td style="white-space:nowrap">${scaledQty} ${f.unit}</td>
        <td class="macro-info">P:${scaledP}g · C:${scaledC}g · F:${scaledF}g · ${scaledCal} kcal</td>
      </tr>`;
    });
    html += `</table></div>`;
  });

  // Supplements preview
  if (mwizSupp === 'yes') {
    const supps = SUPP_PLANS[mwizDiet];
    html += `<div class="meal-preview-section">
      <div class="meal-preview-header"><span>💊 Supplements</span></div>
      <table class="meal-preview-table">`;
    supps.forEach(s => {
      html += `<tr><td class="food-name">${s.name}</td><td>${s.size}</td><td class="macro-info">${s.meal}</td></tr>`;
    });
    html += `</table></div>`;
  }

  document.getElementById('mwiz-preview-body').innerHTML = html;
}

// ── Load plan into meal rows ──────────────────────────────────
function mwizLoadPlan() {
  const t = getMacroTargets();
  const targetCal = t.daily_calorie_target || 1200;
  const plan = MEAL_PLANS[mwizDiet];
  const baseCal = Object.values(plan).flat().reduce((s, f) => s + f.cal, 0);
  const scale = targetCal / baseCal;

  // Rebuild all meal rows fresh
  buildAllMealRows();

  MEALS.forEach(meal => {
    const items = plan[meal];
    const tbody = document.getElementById(`rows-${meal}`);
    items.forEach((f, idx) => {
      // Create a new row for each food item
      const tr = createMealRow(meal, idx + 1);
      tbody.appendChild(tr);
      const scaledQty = Math.round(f.qty * scale);
      tr.querySelector('.food-input').value = f.name;
      tr.querySelector('.unit-cell').textContent = f.unit;
      tr.querySelector('.qty-input').value = scaledQty;
      const ratio = scaledQty / f.qty;
      tr.querySelector('.protein-cell').textContent = (f.p * ratio).toFixed(1);
      tr.querySelector('.carbs-cell').textContent   = (f.c * ratio).toFixed(1);
      tr.querySelector('.fats-cell').textContent    = (f.f * ratio).toFixed(1);
      tr.querySelector('.cal-cell').textContent     = (f.cal * ratio).toFixed(1);
    });
  });

  // Load supplements
  if (mwizSupp === 'yes') {
    const supps = SUPP_PLANS[mwizDiet];
    const suppData = supps.map(s => ({ type:'supplement', name:s.name, serving_size:s.size, timing:s.meal }));
    renderSuppRows(suppData);
    saveSupplements();
  }

  recalculateSectionTotals();
  MEALS.forEach(m => updateMealCount(m));
  closeMealWizard();

  const dietLabel = { nonveg:'Non-Veg', veg:'Vegetarian', vegan:'Vegan' }[mwizDiet];
  showSuccess(`✅ ${dietLabel} meal plan loaded for ${targetCal} kcal target.`);
}

// Close on backdrop click
document.getElementById('meal-wiz').addEventListener('click', function(e) {
  if (e.target === this) closeMealWizard();
});
