# Implementation Plan: Fat Loss Portal

## Overview

Build a three-page static web app (meals.html, fat-loss-tracker.html, tracker.html) backed by Google Sheets.
Pure HTML, CSS, JavaScript, Bootstrap 5 — no Node, no build tools, open directly in browser.

## Tasks

- [x] 1. Project scaffold and shared config
  - Create `config.js` with DEFAULT_SHEET_ID, APPS_SCRIPT_URL, API_KEY constants
  - Implement getSheetId(), readSheet(tabName), writeSheet(payload)
  - Implement getMacroTargets(), saveMacroTargets(targets) using localStorage
  - Implement showError(message) with Bootstrap alert-danger and 8s auto-dismiss
  - Create `styles.css` with shared styles

- [x] 2. Shared navigation bar and HTML shells
  - Create `meals.html` with Bootstrap 5 navbar, #error-container, script imports
  - Create `fat-loss-tracker.html` with Bootstrap 5 navbar, #error-container, script imports
  - Create `tracker.html` with Bootstrap 5 navbar, #error-container, script imports

- [x] 3. Settings panel (meals.html)
  - Add Settings modal/panel with macro inputs and optional Sheets URL override

- [x] 4. Food database loading and meal planner structure
  - Implement loadFoodDatabase() in meals.js
  - Render four meal sections with 10 food rows each
  - Add Supplement Log and Pre-Workout Log sections

- [x] 5. Meal row calculation and macro summary
  - Implement recalculateRow(), recalculateSectionTotals(), recalculateMacroSummary()

- [x] 6. Meal log persistence (save and load)
  - Add date selector and Save button
  - Implement saveMealLog(date) and loadMealLog(date)

- [x] 7. Weight tracker page
  - Implement fat-loss-tracker.js with loadWeightLog(), saveWeightEntry(), renderChart()
  - Chart.js line chart "Watch Your Weight"

- [x] 8. Tracker page — calendar grids
  - Implement tracker.js with buildCalendar(), loadTrackerData(), saveTrackerEntry(), updateTotal()
  - Gym Tracker and Diet Tracker grids

- [x] 9. Wire everything together and final review
  - Verify all script imports, localStorage keys, navbar active states
