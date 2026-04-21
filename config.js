// ============================================================
// Fat Loss Portal — Shared Config
// ============================================================

const DEFAULT_SHEET_ID = '1GBF_9ANTt9rhbw6Crsb_0VpQBU2I1A117LGddCGlTas';

// Replace with your Google Sheets API key (read-only, public sheet)
const API_KEY = 'AIzaSyBRydv0FeH9zhYE85ydkaLNl6yv9KPa4OY';

// Replace with your deployed Google Apps Script Web App URL (for writes)
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxsJZJNc18ZWLubBsIgzjCtHcYHungBca--PkL_iQDMcccWgts3_wGycmvq7WreWngX/exec';

// ── Sheet ID ─────────────────────────────────────────────────
function getSheetId() {
  return localStorage.getItem('fatLoss_sheetId') || DEFAULT_SHEET_ID;
}

function setSheetId(id) {
  localStorage.setItem('fatLoss_sheetId', id);
}

// ── Macro Targets ────────────────────────────────────────────
function getMacroTargets() {
  const defaults = {
    body_weight_kg:       null,
    target_weight_kg:     null,
    height_cm:            null,
    age:                  null,
    activity_level:       'Moderate',
    gender:               'Male',
    gym_level:            'Intermediate',
    protein_level:        'Moderate',
    protein_manual:       null,
    protein_target_g:     113,
    maintenance_calories: null,
    calorie_strategy:     'suggested',
    calorie_deficit:      750,
    daily_calorie_target: 1200,
    oil_rows:             [],
    dark_mode:            false
  };
  const raw = localStorage.getItem('fatLoss_macros');
  if (!raw) return defaults;
  return Object.assign({}, defaults, JSON.parse(raw));
}

function saveMacroTargets(targets) {
  localStorage.setItem('fatLoss_macros', JSON.stringify(targets));
}

// ── Dark Mode ─────────────────────────────────────────────────
function applyDarkMode() {
  const macros = getMacroTargets();
  if (macros.dark_mode) {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function toggleDarkMode() {
  const macros = getMacroTargets();
  macros.dark_mode = !macros.dark_mode;
  saveMacroTargets(macros);
  applyDarkMode();
  return macros.dark_mode;
}

applyDarkMode();
document.addEventListener('DOMContentLoaded', applyDarkMode);

// ── Settings sync to/from Google Sheets ─────────────────────
async function saveSettingsToSheet(targets) {
  // Always keep localStorage in sync
  saveMacroTargets(targets);
  // Write to SETTINGS tab as key-value rows
  const rows = Object.entries(targets).map(([k, v]) => [k, JSON.stringify(v)]);
  try {
    await writeSheet({ tab: 'SETTINGS', action: 'replace_sheet', data: rows });
  } catch (e) {
    console.warn('Settings sheet save failed:', e.message);
  }
}

async function loadSettingsFromSheet() {
  try {
    const rows = await readSheet('SETTINGS');
    if (!rows || rows.length < 2) return null;
    const obj = {};
    rows.forEach(([k, v]) => {
      if (k && k !== 'key') {
        try { obj[k] = JSON.parse(v); } catch { obj[k] = v; }
      }
    });
    return Object.keys(obj).length ? obj : null;
  } catch (e) {
    return null;
  }
}

// ── Google Sheets API Read ───────────────────────────────────
async function readSheet(tabName) {
  const sheetId = getSheetId();
  const range = encodeURIComponent(`'${tabName}'`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?key=${API_KEY}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return []; // sheet tab doesn't exist or other error — return empty silently
    const json = await res.json();
    return json.values || [];
  } catch (e) {
    return [];
  }
}

// ── Google Apps Script Write ─────────────────────────────────
async function writeSheet(payload) {
  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    throw new Error(`Write failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

// ── Error Display ────────────────────────────────────────────
function showError(message) {
  const container = document.getElementById('error-container');
  if (!container) return;
  const alert = document.createElement('div');
  alert.className = 'alert alert-danger alert-dismissible fade show';
  alert.role = 'alert';
  alert.innerHTML = `${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>`;
  container.appendChild(alert);
  setTimeout(() => {
    alert.classList.remove('show');
    setTimeout(() => alert.remove(), 300);
  }, 8000);
}

function showSuccess(message) {
  const container = document.getElementById('error-container');
  if (!container) return;
  const alert = document.createElement('div');
  alert.className = 'alert alert-success alert-dismissible fade show';
  alert.role = 'alert';
  alert.innerHTML = `${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>`;
  container.appendChild(alert);
  setTimeout(() => {
    alert.classList.remove('show');
    setTimeout(() => alert.remove(), 300);
  }, 4000);
}

// ── CSV Export ───────────────────────────────────────────────
function exportToCSV(rows, filename) {
  const escape = v => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? '"' + s.replace(/"/g, '""') + '"'
      : s;
  };
  const csv = rows.map(r => r.map(escape).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
}

async function exportSheetCSV(tabName, filename) {
  try {
    const rows = await readSheet(tabName);
    if (!rows || !rows.length) { showError(`No data found in "${tabName}".`); return; }
    exportToCSV(rows, filename || tabName.replace(/\s+/g,'_') + '.csv');
    showSuccess(`Exported "${tabName}" as ${filename || tabName + '.csv'}`);
  } catch (e) {
    showError('Export failed: ' + e.message);
  }
}

// ── Browser Notifications ────────────────────────────────────
async function requestNotificationPermission() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  const perm = await Notification.requestPermission();
  return perm === 'granted';
}

function sendNotification(title, body, icon) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  new Notification(title, { body, icon: icon || 'favicon.ico' });
}

function scheduleReminders() {
  const macros = getMacroTargets();
  if (!macros.notifications_enabled) return;
  const now = new Date();
  const targets = [
    { hour: 8,  min: 0,  title: '🌅 Good Morning!',       body: 'Time to log your weight and start your day right.' },
    { hour: 13, min: 0,  title: '🍽️ Lunch Reminder',       body: 'Don\'t forget to log your lunch!' },
    { hour: 20, min: 0,  title: '💧 Water Check',          body: 'Have you logged your water intake today?' },
    { hour: 21, min: 0,  title: '📊 Daily Log Reminder',   body: 'Log today\'s meals and workouts before you sleep.' },
  ];
  targets.forEach(t => {
    const target = new Date(now);
    target.setHours(t.hour, t.min, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
    const delay = target - now;
    setTimeout(() => {
      sendNotification(t.title, t.body);
      scheduleReminders();
    }, delay);
  });
}

// ── Custom Confirm Dialog (replaces browser confirm()) ────────
function customConfirm(message, title = 'Confirm') {
  return new Promise(resolve => {
    // Remove any existing dialog
    const existing = document.getElementById('_custom-confirm-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = '_custom-confirm-backdrop';
    backdrop.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,0.55);backdrop-filter:blur(3px);
      z-index:99999;display:flex;align-items:center;justify-content:center;
      opacity:0;transition:opacity 0.18s;
    `;

    backdrop.innerHTML = `
      <div style="
        background:#fffdf9;border:1px solid #e8e0d4;border-radius:16px;
        width:360px;max-width:92vw;box-shadow:0 20px 60px rgba(28,26,22,0.22);
        transform:scale(0.92) translateY(10px);transition:transform 0.2s cubic-bezier(0.34,1.56,0.64,1);
        overflow:hidden;
      " id="_custom-confirm-box">
        <div style="padding:24px 24px 0;text-align:center">
          <div style="width:52px;height:52px;border-radius:50%;background:rgba(239,68,68,0.1);
            display:flex;align-items:center;justify-content:center;font-size:1.5rem;margin:0 auto 14px">🗑️</div>
          <div style="font-size:0.95rem;font-weight:800;color:#1c1a16;margin-bottom:8px">${title}</div>
          <div style="font-size:0.82rem;color:#7a6f5e;line-height:1.5">${message}</div>
        </div>
        <div style="padding:20px 24px 24px;display:flex;gap:10px">
          <button id="_confirm-cancel" style="
            flex:1;padding:10px;border-radius:10px;font-size:0.85rem;font-weight:600;
            border:1.5px solid #e8e0d4;background:#f7f3ee;color:#7a6f5e;cursor:pointer;
            transition:all 0.13s;
          ">Cancel</button>
          <button id="_confirm-ok" style="
            flex:1;padding:10px;border-radius:10px;font-size:0.85rem;font-weight:700;
            border:none;background:#ef4444;color:#fff;cursor:pointer;
            box-shadow:0 4px 12px rgba(239,68,68,0.3);transition:all 0.13s;
          ">Delete</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    // Animate in
    requestAnimationFrame(() => {
      backdrop.style.opacity = '1';
      document.getElementById('_custom-confirm-box').style.transform = 'scale(1) translateY(0)';
    });

    const close = (result) => {
      backdrop.style.opacity = '0';
      setTimeout(() => backdrop.remove(), 200);
      resolve(result);
    };

    document.getElementById('_confirm-ok').onclick     = () => close(true);
    document.getElementById('_confirm-cancel').onclick = () => close(false);
    backdrop.addEventListener('click', e => { if (e.target === backdrop) close(false); });

    // Hover effects
    const okBtn = document.getElementById('_confirm-ok');
    const cancelBtn = document.getElementById('_confirm-cancel');
    okBtn.onmouseenter = () => okBtn.style.background = '#dc2626';
    okBtn.onmouseleave = () => okBtn.style.background = '#ef4444';
    cancelBtn.onmouseenter = () => { cancelBtn.style.background = '#f0ebe3'; cancelBtn.style.borderColor = '#d97706'; };
    cancelBtn.onmouseleave = () => { cancelBtn.style.background = '#f7f3ee'; cancelBtn.style.borderColor = '#e8e0d4'; };
  });
}
