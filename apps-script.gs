// ============================================================
// Fat Loss Portal — Google Apps Script (apps-script.gs)
// Deploy this as a Web App: Execute as "Me", Access "Anyone"
// ============================================================

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const { tab, action, data, date } = payload;

    const ss  = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(tab);

    // Create sheet if it doesn't exist
    if (!sheet) {
      sheet = ss.insertSheet(tab);
      const headers = getHeaders(tab);
      if (headers) sheet.appendRow(headers);
    }

    if (action === 'upsert_date') {
      saveMealLogForDate(sheet, date, data);
    } else if (action === 'upsert') {
      data.forEach(row => upsertRow(sheet, row));
    } else if (action === 'append') {
      data.forEach(row => {
        if (row.name !== undefined) {
          sheet.appendRow([row.name, row.serving_size, row.serving_unit,
            row.protein_g, row.carbs_g, row.fats_g, row.calories_kcal]);
        } else {
          sheet.appendRow(Object.values(row));
        }
      });
    } else if (action === 'replace_sheet') {
      const lastRow = sheet.getLastRow();
      if (lastRow > 0) sheet.clearContents();
      data.forEach(row => sheet.appendRow(row));
    } else if (action === 'save_supplements') {
      var suppSheet = ss.getSheetByName('SUPPLEMENTS');
      if (!suppSheet) {
        suppSheet = ss.insertSheet('SUPPLEMENTS');
        suppSheet.appendRow(['type','name','serving_size','timing']);
      }
      var lastRow = suppSheet.getLastRow();
      if (lastRow > 1) suppSheet.getRange(2, 1, lastRow - 1, 4).clearContent();
      data.forEach(function(r) {
        suppSheet.appendRow([r.type || '', r.name || '', r.serving_size || '', r.timing || '']);
      });
    } else if (action === 'delete_row') {
      const rowIndex = payload.rowIndex;
      if (rowIndex && rowIndex > 1) sheet.deleteRow(rowIndex);
    } else if (action === 'update_row') {
      const rowIndex = payload.rowIndex;
      const row = data;
      if (rowIndex && rowIndex > 1) {
        sheet.getRange(rowIndex, 1, 1, 7).setValues([[
          row.name, row.serving_size, row.serving_unit,
          row.protein_g, row.carbs_g, row.fats_g, row.calories_kcal
        ]]);
      }
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: true }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'getSupplements') {
    return getSupplements();
  }
  return ContentService
    .createTextOutput(JSON.stringify({ status: 'Fat Loss Portal Apps Script running' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── Normalize any date value to YYYY-MM-DD string ─────────────
function normDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
    var y = val.getFullYear();
    var m = String(val.getMonth() + 1).padStart(2, '0');
    var d = String(val.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }
  return String(val).trim();
}

// ── Save meal log for a date: rewrite entire sheet keeping other dates ──
function saveMealLogForDate(sheet, date, newRows) {
  var targetDate = String(date).trim();
  var lastRow = sheet.getLastRow();

  // Collect all existing rows that are NOT for this date
  var keepRows = [];
  if (lastRow > 1) {
    var allData = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
    for (var i = 0; i < allData.length; i++) {
      var rowDate = normDate(allData[i][0]);
      if (rowDate !== targetDate) {
        keepRows.push(allData[i]);
      }
    }
  }

  // Clear everything except header row
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 9).clearContent();
  }

  // Write back kept rows first
  if (keepRows.length > 0) {
    sheet.getRange(2, 1, keepRows.length, 9).setValues(keepRows);
  }

  // Append new rows for this date
  var startRow = keepRows.length + 2;
  for (var j = 0; j < newRows.length; j++) {
    var r = newRows[j];
    sheet.getRange(startRow + j, 1, 1, 9).setValues([[
      r.date, r.meal_section, r.food_name,
      r.quantity, r.protein_g, r.carbs_g,
      r.fats_g, r.calories_kcal, r.unit || '—'
    ]]);
  }
}

// ── Upsert single row by date (Weight Log, Gym/Diet Tracker) ──
function upsertRow(sheet, row) {
  var data = sheet.getDataRange().getValues();
  var dateStr = String(row.date).trim();

  for (var i = 1; i < data.length; i++) {
    var cellDate = normDate(data[i][0]);
    if (cellDate === dateStr) {
      // For Weight Log: write all 7 columns together
      if (row.weight !== undefined) {
        var keepWater  = (row.water_l  !== undefined && row.water_l  !== null && row.water_l  !== '') ? row.water_l  : (data[i].length > 2 && data[i][2] !== '' ? data[i][2] : '');
        var keepWaist  = (row.waist_cm !== undefined && row.waist_cm !== null && row.waist_cm !== '') ? row.waist_cm : (data[i].length > 3 && data[i][3] !== '' ? data[i][3] : '');
        var keepHip    = (row.hip_cm   !== undefined && row.hip_cm   !== null && row.hip_cm   !== '') ? row.hip_cm   : (data[i].length > 4 && data[i][4] !== '' ? data[i][4] : '');
        var keepChest  = (row.chest_cm !== undefined && row.chest_cm !== null && row.chest_cm !== '') ? row.chest_cm : (data[i].length > 5 && data[i][5] !== '' ? data[i][5] : '');
        var keepSteps  = (row.steps    !== undefined && row.steps    !== null && row.steps    !== '') ? row.steps    : (data[i].length > 6 && data[i][6] !== '' ? data[i][6] : '');
        // Ensure sheet has enough columns
        var lastCol = sheet.getLastColumn();
        if (lastCol < 7) {
          sheet.getRange(1, lastCol + 1, 1, 7 - lastCol).setValues([Array(7 - lastCol).fill('')]);
        }
        sheet.getRange(i + 1, 1, 1, 7).setValues([[dateStr, row.weight, keepWater, keepWaist, keepHip, keepChest, keepSteps]]);
      } else if (row.value !== undefined) {
        sheet.getRange(i + 1, 2).setValue(row.value);
      }
      return;
    }
  }

  // New row
  if (row.weight !== undefined) {
    sheet.appendRow([
      dateStr,
      row.weight,
      (row.water_l  !== undefined && row.water_l  !== null) ? row.water_l  : '',
      (row.waist_cm !== undefined && row.waist_cm !== null) ? row.waist_cm : '',
      (row.hip_cm   !== undefined && row.hip_cm   !== null) ? row.hip_cm   : '',
      (row.chest_cm !== undefined && row.chest_cm !== null) ? row.chest_cm : '',
      (row.steps    !== undefined && row.steps    !== null) ? row.steps    : ''
    ]);
  } else if (row.value !== undefined) {
    sheet.appendRow([dateStr, row.value]);
  }
}

// ── Default headers per tab ───────────────────────────────────
function getHeaders(tab) {
  var map = {
    'SETTINGS':      ['key','value'],
    'WORKOUT PLAN':  ['day','exercise','sets','reps','rest_sec','notes','image_url','source'],
    'FOOD DATABASE': ['Food Name','Serving Size','Serving Unit','Protein (g)','Carbs (g)','Fats (g)','Calories (kcal)'],
    'Meal Log':      ['date','meal_section','food_name','quantity','protein_g','carbs_g','fats_g','calories_kcal','unit'],
    'Weight Log':    ['date','weight_kg','water_l','waist_cm','hip_cm','chest_cm','steps'],
    'Gym Tracker':   ['date','attended'],
    'Diet Tracker':  ['date','followed'],
    'SUPPLEMENTS':   ['type','name','serving_size','timing']
  };
  return map[tab] || null;
}

// ── Get supplements ───────────────────────────────────────────
function getSupplements() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('SUPPLEMENTS');
  if (!sheet) return ContentService
    .createTextOutput(JSON.stringify({ success: true, data: [] }))
    .setMimeType(ContentService.MimeType.JSON);

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return ContentService
    .createTextOutput(JSON.stringify({ success: true, data: [] }))
    .setMimeType(ContentService.MimeType.JSON);

  var values = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  var data = values
    .filter(function(r) { return r[0] || r[1]; })
    .map(function(r) {
      return { type: r[0], name: r[1], serving_size: r[2], timing: r[3] };
    });

  return ContentService
    .createTextOutput(JSON.stringify({ success: true, data: data }))
    .setMimeType(ContentService.MimeType.JSON);
}
