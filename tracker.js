// ============================================================
// Fat Loss Portal — GYM & Diet Tracker (tracker.js)
// ============================================================

const MONTHS     = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DOW        = ['Su','Mo','Tu','We','Th','Fr','Sa'];

let gymData  = {}; // { 'YYYY-MM-DD': true }
let dietData = {};
let currentTab  = 'both';
let currentYear = new Date().getFullYear();
const todayStr  = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
})();

// ── Init ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  populateYearSelect();
  buildMonthGrid();
  loadTrackerData('Gym Tracker',  gymData,  'gym');
  loadTrackerData('Diet Tracker', dietData, 'diet');
  initTodayCard();
  updateWeekRow();
  syncDarkBtn();
});

function populateYearSelect() {
  const sel = document.getElementById('year-select');
  const cur = new Date().getFullYear();
  for (let y = cur - 2; y <= cur + 1; y++) {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    if (y === cur) opt.selected = true;
    sel.appendChild(opt);
  }
}

function onYearChange() {
  currentYear = parseInt(document.getElementById('year-select').value);
  buildMonthGrid();
  updateStats();
}

// ── Tab switch ────────────────────────────────────────────────
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.trk-tab').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');
  buildMonthGrid();
}

// ── Build month grid ──────────────────────────────────────────
function buildMonthGrid() {
  const grid = document.getElementById('months-grid');
  grid.innerHTML = '';
  const isLeap = (currentYear % 4 === 0 && currentYear % 100 !== 0) || currentYear % 400 === 0;

  for (let mi = 0; mi < 12; mi++) {
    const daysInMonth = mi === 1 ? (isLeap ? 29 : 28) : [31,28,31,30,31,30,31,31,30,31,30,31][mi];
    const firstDow = new Date(currentYear, mi, 1).getDay(); // 0=Sun

    // Count for header badge
    const gymCount  = countMonth(gymData,  currentYear, mi + 1, daysInMonth);
    const dietCount = countMonth(dietData, currentYear, mi + 1, daysInMonth);
    const badgeCount = currentTab === 'gym' ? gymCount : currentTab === 'diet' ? dietCount : gymCount;

    const card = document.createElement('div');
    card.className = 'month-card';
    card.id = `month-card-${mi}`;

    // Header
    const header = document.createElement('div');
    header.className = 'month-card-header';
    header.innerHTML = `
      <span class="month-card-name">${MONTHS[mi]}</span>
      <span class="month-card-count" id="badge-${mi}">${badgeCount} days</span>`;
    card.appendChild(header);

    // Body
    const body = document.createElement('div');
    body.className = 'month-card-body';

    // DOW labels
    const dowRow = document.createElement('div');
    dowRow.className = 'dow-row';
    DOW.forEach(d => {
      const el = document.createElement('div');
      el.className = 'dow-label';
      el.textContent = d;
      dowRow.appendChild(el);
    });
    body.appendChild(dowRow);

    // Days grid
    const daysGrid = document.createElement('div');
    daysGrid.className = 'days-grid';

    // Empty cells before first day
    for (let e = 0; e < firstDow; e++) {
      const empty = document.createElement('div');
      empty.className = 'day-dot empty';
      daysGrid.appendChild(empty);
    }

    // Day cells
    for (let d = 1; d <= daysInMonth; d++) {
      const mm      = String(mi + 1).padStart(2, '0');
      const dd      = String(d).padStart(2, '0');
      const dateStr = `${currentYear}-${mm}-${dd}`;
      const isToday  = dateStr === todayStr;

      const dot = document.createElement('div');
      dot.className = 'day-dot';
      dot.dataset.date = dateStr;
      dot.dataset.mi   = mi;
      dot.textContent  = d;

      const isFuture = dateStr > todayStr;

      if (isToday)  dot.classList.add('today');
      if (isFuture) dot.classList.add('future');

      applyDotState(dot, dateStr);

      if (!isFuture) {
        dot.addEventListener('click', () => onDotClick(dot, dateStr, mi, daysInMonth));
      }

      daysGrid.appendChild(dot);
    }

    body.appendChild(daysGrid);
    card.appendChild(body);
    grid.appendChild(card);
  }
}

// ── Apply visual state to a dot ───────────────────────────────
function applyDotState(dot, dateStr) {
  dot.classList.remove('gym-done', 'diet-done', 'both-done');
  // Remove indicator dots
  dot.querySelectorAll('.dot-gym, .dot-diet').forEach(el => el.remove());

  const gymDone  = !!gymData[dateStr];
  const dietDone = !!dietData[dateStr];

  if (currentTab === 'gym') {
    if (gymDone) dot.classList.add('gym-done');
  } else if (currentTab === 'diet') {
    if (dietDone) dot.classList.add('diet-done');
  } else {
    // Both view: show combined state
    if (gymDone && dietDone) {
      dot.classList.add('both-done');
    } else if (gymDone) {
      dot.classList.add('gym-done');
      // Small diet indicator
      const di = document.createElement('div');
      di.className = 'dot-diet';
      dot.appendChild(di);
    } else if (dietDone) {
      dot.classList.add('diet-done');
      // Small gym indicator
      const gi = document.createElement('div');
      gi.className = 'dot-gym';
      dot.appendChild(gi);
    }
  }
}

// ── Dot click handler ─────────────────────────────────────────
async function onDotClick(dot, dateStr, mi, daysInMonth) {
  if (currentTab === 'both') {
    // Toggle: if either is false → set both true; if both true → set both false
    const gymDone  = !!gymData[dateStr];
    const dietDone = !!dietData[dateStr];
    const newVal   = !(gymDone && dietDone); // true if not both done, false if both done

    await setEntry('gym',  dateStr, newVal);
    await setEntry('diet', dateStr, newVal);
  } else {
    const store   = currentTab === 'gym' ? gymData : dietData;
    const newVal  = !store[dateStr];
    await setEntry(currentTab, dateStr, newVal);
  }

  applyDotState(dot, dateStr);
  updateBadge(mi, daysInMonth);
  updateStats();
}

async function setEntry(type, dateStr, value) {
  const store = type === 'gym' ? gymData : dietData;
  store[dateStr] = value;
  const tab = type === 'gym' ? 'Gym Tracker' : 'Diet Tracker';
  try {
    await writeSheet({ tab, action: 'upsert', data: [{ date: dateStr, value }] });
  } catch (e) {
    showError(`Could not save: ${e.message}`);
    store[dateStr] = !value; // revert
  }
}

// ── Update badge count + compliance for a month ───────────────
function updateBadge(mi, daysInMonth) {
  const count = countMonth(
    currentTab === 'diet' ? dietData : gymData,
    currentYear, mi + 1, daysInMonth
  );
  const badge = document.getElementById(`badge-${mi}`);
  if (!badge) return;
  const today = new Date();
  const isCurMonth = currentYear === today.getFullYear() && mi === today.getMonth();
  const elapsed    = isCurMonth ? today.getDate() : daysInMonth;
  const pct        = elapsed > 0 ? Math.round((count / elapsed) * 100) : 0;
  badge.textContent = `${count}d · ${pct}%`;
}

function countMonth(store, year, month, daysInMonth) {
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    if (store[`${year}-${mm}-${dd}`]) count++;
  }
  return count;
}

// ── Load tracker data ─────────────────────────────────────────
async function loadTrackerData(tab, dataStore, type) {
  try {
    const rows = await readSheet(tab);
    const dataRows = rows[0] && rows[0][0] === 'date' ? rows.slice(1) : rows;
    dataRows.forEach(r => {
      if (r[0]) {
        const dateStr = normDateStr(r[0]);
        dataStore[dateStr] = r[1] === 'TRUE' || r[1] === true || r[1] === '1' || r[1] === 1;
      }
    });
    // Refresh all dots
    document.querySelectorAll('.day-dot[data-date]').forEach(dot => {
      applyDotState(dot, dot.dataset.date);
    });
    // Refresh all badges
    const isLeap = (currentYear % 4 === 0 && currentYear % 100 !== 0) || currentYear % 400 === 0;
    for (let mi = 0; mi < 12; mi++) {
      const dim = mi === 1 ? (isLeap ? 29 : 28) : [31,28,31,30,31,30,31,31,30,31,30,31][mi];
      updateBadge(mi, dim);
    }
    updateStats();
  } catch (e) {
    console.warn(`Could not load ${tab}:`, e.message);
  }
}

// ── Stats ─────────────────────────────────────────────────────
function updateStats() {
  const yearStr = String(currentYear);
  const today   = new Date();
  const isCurrentYear = currentYear === today.getFullYear();

  // Count gym / diet days this year
  let gymDays = 0, dietDays = 0, bothDays = 0;
  const isLeap = (currentYear % 4 === 0 && currentYear % 100 !== 0) || currentYear % 400 === 0;
  const totalDaysInYear = isLeap ? 366 : 365;

  // Days elapsed this year
  const startOfYear = new Date(currentYear, 0, 1);
  const daysElapsed = isCurrentYear
    ? Math.floor((today - startOfYear) / 86400000) + 1
    : totalDaysInYear;

  Object.keys(gymData).forEach(d => {
    if (d.startsWith(yearStr) && gymData[d]) gymDays++;
  });
  Object.keys(dietData).forEach(d => {
    if (d.startsWith(yearStr) && dietData[d]) dietDays++;
  });
  // Both
  Object.keys(gymData).forEach(d => {
    if (d.startsWith(yearStr) && gymData[d] && dietData[d]) bothDays++;
  });

  const gymPct  = daysElapsed > 0 ? ((gymDays  / daysElapsed) * 100).toFixed(0) : 0;
  const dietPct = daysElapsed > 0 ? ((dietDays / daysElapsed) * 100).toFixed(0) : 0;
  const bothPct = daysElapsed > 0 ? ((bothDays / daysElapsed) * 100).toFixed(0) : 0;

  document.getElementById('hs-gym-days').textContent  = gymDays;
  document.getElementById('hs-diet-days').textContent = dietDays;
  document.getElementById('hs-both-days').textContent = bothDays;
  document.getElementById('hs-gym-pct').textContent   = `${gymPct}% compliance`;
  document.getElementById('hs-diet-pct').textContent  = `${dietPct}% compliance`;
  document.getElementById('hs-both-pct').textContent  = `${bothPct}% compliance`;

  // Streaks
  const { current: gymCur,  best: gymBest  } = calcStreak(gymData,  currentYear);
  const { current: dietCur, best: dietBest } = calcStreak(dietData, currentYear);
  document.getElementById('hs-gym-streak').textContent  = gymCur;
  document.getElementById('hs-diet-streak').textContent = dietCur;
  document.getElementById('hs-gym-best').textContent    = `Best: ${gymBest} days`;
  document.getElementById('hs-diet-best').textContent   = `Best: ${dietBest} days`;

  // Streak milestone badges
  renderMilestoneBadge('hs-gym-milestone',  gymCur);
  renderMilestoneBadge('hs-diet-milestone', dietCur);
  updateTodayLogButtons();
  updateWeekRow();

  // Days elapsed / left
  document.getElementById('hs-days-elapsed').textContent = daysElapsed;
  if (isCurrentYear) {
    const daysLeft = totalDaysInYear - daysElapsed;
    document.getElementById('hs-days-left').textContent = `${daysLeft} days left`;
  } else {
    document.getElementById('hs-days-left').textContent = `${totalDaysInYear} total`;
  }
}

function calcStreak(store, year) {
  // Build sorted list of all dates in year that are true
  const yearStr = String(year);
  const today   = new Date();
  const isLeap  = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const totalDays = isLeap ? 366 : 365;

  // Generate all dates in year (local date, no timezone shift)
  const allDates = [];
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(year, 0, 1 + i);
    allDates.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`);
  }

  const isSunday = ds => new Date(ds + 'T00:00:00').getDay() === 0;

  let currentStreak = 0, bestStreak = 0, running = 0;
  // Walk backwards for current streak starting from today (or yesterday if today not logged)
  const todayDateStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  let startIdx = allDates.indexOf(todayDateStr);
  if (startIdx === -1) startIdx = allDates.length - 1;
  // Allow today to be not yet logged (skip if unlogged non-Sunday)
  if (!store[allDates[startIdx]] && !isSunday(allDates[startIdx])) startIdx--;
  for (let i = startIdx; i >= 0; i--) {
    const ds = allDates[i];
    if (store[ds]) { currentStreak++; }           // logged (any day) — count it
    else if (isSunday(ds)) { continue; }           // unlogged Sunday — free pass
    else break;                                    // unlogged weekday — break
  }
  // Walk forward for best streak
  for (let i = 0; i < allDates.length; i++) {
    const ds = allDates[i];
    if (store[ds]) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (isSunday(ds)) {
      continue; // unlogged Sunday — free pass, don't reset running
    } else {
      running = 0;
    }
  }
  return { current: currentStreak, best: bestStreak };
}

// ── Today quick-log card ──────────────────────────────────────
function initTodayCard() {
  const el = document.getElementById('today-log-date');
  if (el) {
    const d = new Date();
    el.textContent = d.toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  }
  updateTodayLogButtons();
}

function updateTodayLogButtons() {
  const gymDone  = !!gymData[todayStr];
  const dietDone = !!dietData[todayStr];
  const btnGym   = document.getElementById('btn-today-gym');
  const btnDiet  = document.getElementById('btn-today-diet');
  const btnBoth  = document.getElementById('btn-today-both');
  if (btnGym) {
    if (gymDone) {
      btnGym.style.background = '#f97316';
      btnGym.style.color = '#fff';
      btnGym.textContent = '✅ Gym';
    } else {
      btnGym.style.background = 'transparent';
      btnGym.style.color = '#f97316';
      btnGym.textContent = '💪 Gym';
    }
  }
  if (btnDiet) {
    if (dietDone) {
      btnDiet.style.background = '#16a34a';
      btnDiet.style.color = '#fff';
      btnDiet.textContent = '✅ Diet';
    } else {
      btnDiet.style.background = 'transparent';
      btnDiet.style.color = '#16a34a';
      btnDiet.textContent = '🥗 Diet';
    }
  }
  if (btnBoth) {
    if (gymDone && dietDone) {
      btnBoth.style.background = 'linear-gradient(135deg,#f97316,#16a34a)';
      btnBoth.style.color = '#fff';
      btnBoth.style.borderColor = '#f97316';
      btnBoth.textContent = '🏆 Both Done!';
    } else {
      btnBoth.style.background = 'transparent';
      btnBoth.style.color = 'var(--accent)';
      btnBoth.style.borderColor = 'var(--accent)';
      btnBoth.textContent = '✅ Both Done';
    }
  }
}

async function toggleToday(type) {
  if (type === 'both') {
    const gymDone  = !!gymData[todayStr];
    const dietDone = !!dietData[todayStr];
    const newVal   = !(gymDone && dietDone);
    await setEntry('gym',  todayStr, newVal);
    await setEntry('diet', todayStr, newVal);
  } else {
    const store  = type === 'gym' ? gymData : dietData;
    const newVal = !store[todayStr];
    await setEntry(type, todayStr, newVal);
  }
  updateTodayLogButtons();
  // Refresh today's dot in the grid
  document.querySelectorAll(`.day-dot[data-date="${todayStr}"]`).forEach(dot => applyDotState(dot, todayStr));
  const today = new Date();
  const mi = today.getMonth();
  const isLeap = (currentYear % 4 === 0 && currentYear % 100 !== 0) || currentYear % 400 === 0;
  const dim = mi === 1 ? (isLeap ? 29 : 28) : [31,28,31,30,31,30,31,31,30,31,30,31][mi];
  updateBadge(mi, dim);
  updateStats();
}

// ── This-week summary row ─────────────────────────────────────
function updateWeekRow() {
  const gymWrap  = document.getElementById('week-dots-gym');
  const dietWrap = document.getElementById('week-dots-diet');
  if (!gymWrap || !dietWrap) return;

  const today = new Date();
  const dayOfWeek = today.getDay(); // 0=Sun
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const s = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    days.push({ str: s, label: ['Su','Mo','Tu','We','Th','Fr','Sa'][d.getDay()] });
  }

  function renderWeekDots(wrap, store, color) {
    // Keep first icon child
    while (wrap.children.length > 1) wrap.removeChild(wrap.lastChild);
    let count = 0;
    days.forEach(({ str, label }) => {
      const done = !!store[str];
      if (done) count++;
      const dot = document.createElement('div');
      dot.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:3px;`;
      const circle = document.createElement('div');
      circle.style.cssText = `width:26px;height:26px;border-radius:50%;border:2px solid ${done ? color : 'var(--border)'};background:${done ? color : 'transparent'};display:flex;align-items:center;justify-content:center;font-size:0.55rem;font-weight:700;color:${done ? '#fff' : 'var(--text-muted)'}`;
      circle.textContent = label;
      const dayNum = document.createElement('span');
      dayNum.style.cssText = 'font-size:0.55rem;color:var(--text-muted)';
      dayNum.textContent = parseInt(str.split('-')[2]);
      dot.appendChild(circle);
      dot.appendChild(dayNum);
      wrap.appendChild(dot);
    });
    const summary = document.createElement('span');
    summary.style.cssText = 'font-size:0.7rem;font-weight:700;color:var(--text-muted);margin-left:8px;align-self:center';
    summary.textContent = `${count}/7`;
    wrap.appendChild(summary);
  }

  renderWeekDots(gymWrap,  gymData,  '#f97316');
  renderWeekDots(dietWrap, dietData, '#16a34a');
}

// ── Streak milestone badges ───────────────────────────────────
const MILESTONES = [7, 14, 21, 30, 60, 90, 180, 365];

function renderMilestoneBadge(elId, streak) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (streak === 0) { el.innerHTML = ''; return; }
  // Find the highest achieved milestone
  let badge = null;
  for (const m of MILESTONES) {
    if (streak >= m) badge = m;
    else break;
  }
  // Next milestone
  const next = MILESTONES.find(m => m > streak);
  let html = '';
  if (badge) {
    html += `<span style="display:inline-block;font-size:0.58rem;font-weight:700;padding:2px 7px;border-radius:20px;background:linear-gradient(135deg,#d97706,#fbbf24);color:#fff">🏅 ${badge}-day</span> `;
  }
  if (next) {
    html += `<span style="font-size:0.58rem;color:var(--text-muted)">${next - streak} to ${next}</span>`;
  }
  el.innerHTML = html;
}

// ── Dark mode toggle ──────────────────────────────────────────
function onDarkToggle(btn) {
  const isDark = toggleDarkMode();
  btn.textContent = isDark ? '☀️ Light' : '🌙 Dark';
}

function syncDarkBtn() {
  const btn = document.getElementById('dark-btn');
  if (!btn) return;
  const isDark = getMacroTargets().dark_mode;
  btn.textContent = isDark ? '☀️ Light' : '🌙 Dark';
}

// ── Helpers ───────────────────────────────────────────────────
function normDateStr(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().split('T')[0];
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return s;
}
