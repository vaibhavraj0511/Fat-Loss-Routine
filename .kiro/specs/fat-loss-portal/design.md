# Design Document: Fat Loss Portal

## Overview

The Fat Loss Portal is a multi-page, client-side web application that helps a single user track their fat loss journey. It consists of three separate HTML pages served statically, with all data persisted to and read from a Google Sheets document acting as the backend.

Pages:
- `meals.html` — daily meal planner with macro tracking
- `fat-loss-tracker.html` — weight logging and trend chart
- `tracker.html` — gym and diet adherence calendars

Data flows in two directions:
- **Read**: Google Sheets API v4 (with API key) or published CSV URLs
- **Write**: Google Apps Script web app deployed as a POST endpoint

All pages share `config.js` (Sheets ID, Apps Script URL, utility functions) and `styles.css`.

---

## Architecture

```mermaid
graph TD
    subgraph Browser
        meals[meals.html + meals.js]
        tracker_fat[fat-loss-tracker.html + fat-loss-tracker.js]
        tracker[tracker.html + tracker.js]
        config[config.js]
        styles[styles.css]
    end

    subgraph Google Cloud
        sheets_api[Google Sheets API v4]
        apps_script[Google Apps Script Web App]
        gsheet[(Google Sheets Document)]
    end

    meals --> config
    tracker_fat --> config
    tracker --> config

    config -->|GET + API key| sheets_api
    config -->|POST JSON| apps_script

    sheets_api --> gsheet
    apps_script --> gsheet
```

### Read Path
Each page calls `config.js`'s `readSheet(tabName)` helper, which issues a `GET` to:
```
https://sheets.googleapis.com/v4/spreadsheets/{SHEET_ID}/values/{TAB}?key={API_KEY}
```

### Write Path
Each page calls `config.js`'s `writeSheet(payload)` helper, which issues a `POST` to the deployed Google Apps Script URL with a JSON body `{ tab, action, data }`.

### Local Storage
Macro targets and the optional custom Sheets URL are persisted in `localStorage` so they survive page reloads without a round-trip to Sheets.

---

## Components and Interfaces

### config.js

Central shared module. Exports constants and helper functions used by all pages.

```js
// Constants
const DEFAULT_SHEET_ID = '1GBF_9ANTt9rhbw6Crsb_0VpQBU2I1A117LGddCGlTas';
const APPS_SCRIPT_URL  = '<deployed-web-app-url>';
const API_KEY          = '<google-api-key>';

// Helpers
async function readSheet(tabName)          // GET rows from a sheet tab
async function writeSheet(payload)         // POST to Apps Script
function getSheetId()                      // returns localStorage override or DEFAULT_SHEET_ID
function getMacroTargets()                 // returns parsed targets from localStorage
function saveMacroTargets(targets)         // persists targets to localStorage
function showError(message)               // renders a Bootstrap alert in #error-container
```

### meals.html / meals.js

Responsibilities:
- Load food database from "FOOD DATABASE" tab
- Render four meal sections (Breakfast, Lunch, Snack, Dinner) each with up to 10 food rows
- Auto-calculate macros per row on food/quantity change
- Display per-section totals and calorie targets
- Render Supplement Log and Pre-Workout Log sections
- Display Macro Summary (totals vs targets)
- Save/load meal log to/from "Meal Log" tab via date selector

Key functions:
```js
loadFoodDatabase()           // fetches FOOD DATABASE tab, populates dropdowns
loadMealLog(date)            // fetches Meal Log rows for a given date
saveMealLog(date)            // POSTs current UI state to Meal Log tab
recalculateRow(rowEl)        // updates macros for a single food row
recalculateSectionTotals()   // sums all rows in a section
recalculateMacroSummary()    // sums all sections, compares to targets
```

### fat-loss-tracker.html / fat-loss-tracker.js

Responsibilities:
- Provide start date input and sequential date/weight table
- Save weight entries to "Weight Log" tab
- Load all weight entries and populate table
- Render Chart.js line chart "Watch Your Weight"
- Update chart in real time on new entry

Key functions:
```js
loadWeightLog()              // fetches Weight Log tab, populates table + chart
saveWeightEntry(date, kg)    // POSTs a single weight entry
renderChart(entries)         // initialises/updates Chart.js instance
```

### tracker.html / tracker.js

Responsibilities:
- Render two full-year calendar grids (Gym Tracker, Diet Tracker)
- Disable invalid day cells (e.g. Feb 30)
- Toggle checkbox state and POST to respective sheet tab
- Load saved states on page load
- Display yearly totals for each tracker

Key functions:
```js
buildCalendar(containerId, year)   // generates month×day grid
loadTrackerData(tab)               // fetches tab, restores checkbox states
saveTrackerEntry(tab, date, value) // POSTs a single checkbox toggle
updateTotal(containerId)           // recounts checked days and updates display
```

### Google Apps Script (server-side)

A single `doPost(e)` function handles all write operations:

```js
function doPost(e) {
  const { tab, action, data } = JSON.parse(e.postData.contents);
  // action: 'append' | 'update' | 'upsert'
  // routes to the correct sheet tab and writes data
}
```

---

## Data Models

### FOOD DATABASE tab

| Column | Field         | Type   | Notes                          |
|--------|---------------|--------|--------------------------------|
| A      | name          | string | Food item name                 |
| B      | serving_size  | number | Numeric serving size           |
| C      | serving_unit  | string | g / ml / cup / tbsp / tablet   |
| D      | protein_g     | number | Protein per serving            |
| E      | carbs_g       | number | Carbs per serving              |
| F      | fats_g        | number | Fats per serving               |
| G      | calories_kcal | number | Calories per serving           |

### Macros tab

| Column | Field                | Type   |
|--------|----------------------|--------|
| A      | body_weight_kg       | number |
| B      | gender               | string |
| C      | maintenance_calories | number |
| D      | daily_calorie_target | number |
| E      | protein_target_g     | number |
| F      | carbs_target_g       | number |
| G      | fats_target_g        | number |

### Meal Log tab

| Column | Field         | Type   | Notes                          |
|--------|---------------|--------|--------------------------------|
| A      | date          | string | ISO 8601 (YYYY-MM-DD)          |
| B      | meal_section  | string | Breakfast/Lunch/Snack/Dinner   |
| C      | food_name     | string |                                |
| D      | quantity      | number | User-entered quantity          |
| E      | protein_g     | number | Calculated                     |
| F      | carbs_g       | number | Calculated                     |
| G      | fats_g        | number | Calculated                     |
| H      | calories_kcal | number | Calculated                     |

### Weight Log tab

| Column | Field      | Type   | Notes             |
|--------|------------|--------|-------------------|
| A      | date       | string | ISO 8601          |
| B      | weight_kg  | number | Body weight in kg |

### Gym Tracker tab

| Column | Field  | Type    | Notes                    |
|--------|--------|---------|--------------------------|
| A      | date   | string  | ISO 8601                 |
| B      | attended | boolean | true = attended gym    |

### Diet Tracker tab

| Column | Field    | Type    | Notes                      |
|--------|----------|---------|----------------------------|
| A      | date     | string  | ISO 8601                   |
| B      | followed | boolean | true = followed diet       |

### localStorage keys

| Key                  | Value                                      |
|----------------------|--------------------------------------------|
| `fatLoss_sheetUrl`   | Optional custom Google Sheets URL (string) |
| `fatLoss_macros`     | JSON-serialised macro targets object       |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Sheets URL localStorage round-trip

*For any* valid Google Sheets URL string, saving it via the settings panel should result in `getSheetId()` returning that same URL on the next call; when no URL is stored, `getSheetId()` should return the default Sheets ID from `config.js`.

**Validates: Requirements 1.4, 1.5**

---

### Property 2: Food item fields completeness

*For any* row returned from the FOOD DATABASE sheet tab, the parsed food item object should contain all seven required fields: `name`, `serving_size`, `serving_unit`, `protein_g`, `carbs_g`, `fats_g`, and `calories_kcal`.

**Validates: Requirements 2.2**

---

### Property 3: Food database populates all dropdowns

*For any* set of food items loaded from the FOOD DATABASE, every food item dropdown in every meal section should contain an `<option>` element whose text matches each food item's name.

**Validates: Requirements 2.3**

---

### Property 4: Macro targets localStorage round-trip

*For any* macro targets object (body weight, gender, maintenance calories, daily calorie target, protein, carbs, fats targets), saving it via `saveMacroTargets()` and then loading it via `getMacroTargets()` should return an equivalent object.

**Validates: Requirements 3.2, 3.5**

---

### Property 5: Meal-split calorie percentages

*For any* daily calorie target value, the displayed per-meal calorie targets should satisfy: Breakfast = 20%, Lunch = 30%, Snack = 20%, Dinner = 30% of the daily target, and the four values should sum to the daily calorie target.

**Validates: Requirements 3.3, 3.4**

---

### Property 6: Proportional macro calculation per row

*For any* food item with known per-serving nutritional values and any user-entered quantity, the calculated row values should satisfy: `row_value = (quantity / serving_size) * per_serving_value` for each of protein, carbs, fats, and calories.

**Validates: Requirements 4.2, 4.3, 4.4**

---

### Property 7: Macro aggregation correctness

*For any* set of food rows across all meal sections, the section totals row for each section should equal the sum of individual row values in that section, and the Macro Summary totals should equal the sum of all section totals — for each of protein, carbs, fats, and calories.

**Validates: Requirements 4.5, 5.1, 5.2, 5.3**

---

### Property 8: Calorie overage indicator

*For any* total logged calories and daily calorie target, when logged calories exceed the target the Macro Summary should apply a visual overage indicator (e.g. a CSS class or colour change), and when logged calories are at or below the target no overage indicator should be present.

**Validates: Requirements 5.4**

---

### Property 9: Meal log save payload completeness

*For any* set of logged food rows, the POST payload sent to the Apps Script web app should contain one entry per row, each with all eight required fields: `date`, `meal_section`, `food_name`, `quantity`, `protein_g`, `carbs_g`, `fats_g`, `calories_kcal`.

**Validates: Requirements 6.2**

---

### Property 10: Meal log round-trip

*For any* date and set of meal log entries, saving those entries to the Meal Log tab and then loading the meal log for that date should restore the same entries (same food names, quantities, and calculated macros).

**Validates: Requirements 6.3**

---

### Property 11: Weight table sequential dates

*For any* start date and N weight entries, the dates displayed in the weight table should form a strictly sequential series starting from the start date with no gaps or duplicates.

**Validates: Requirements 7.2**

---

### Property 12: Weight entry round-trip

*For any* date and weight value (kg), saving the entry to the Weight Log tab and then loading all weight entries should include an entry with that exact date and weight value.

**Validates: Requirements 7.3, 7.4**

---

### Property 13: Chart data matches weight entries

*For any* set of weight log entries, the Chart.js dataset labels and data arrays should have the same length as the entries array, with each point's x-value matching the entry date and y-value matching the entry weight.

**Validates: Requirements 7.5, 7.6**

---

### Property 14: Tracker cells have checkboxes for valid days

*For any* valid calendar date (a date that actually exists in the given month and year), the corresponding cell in both the Gym Tracker and Diet Tracker grids should contain exactly one checkbox input element.

**Validates: Requirements 8.2, 9.2**

---

### Property 15: Tracker state round-trip

*For any* tracker (Gym or Diet) and any valid date, toggling a checkbox to a given state, saving it, and then reloading the tracker should restore the checkbox to that same state.

**Validates: Requirements 8.3, 9.3**

---

### Property 16: Tracker total count

*For any* tracker (Gym or Diet) and any set of checked days, the displayed total count should equal the number of checked checkboxes in that tracker's grid.

**Validates: Requirements 8.5, 9.5**

---

### Property 17: Invalid days disabled

*For any* month in the calendar grid, day cells whose day number exceeds the actual number of days in that month (e.g. day 31 in April, day 29–31 in February of a non-leap year) should be rendered as disabled and non-interactive in both the Gym Tracker and Diet Tracker.

**Validates: Requirements 8.6, 9.6**

---

### Property 18: Active navigation link

*For any* page in the portal, the navigation bar link corresponding to that page should have the Bootstrap `active` class applied, and the other navigation links should not have the `active` class.

**Validates: Requirements 10.3**

---

## Error Handling

| Scenario | Trigger | Response |
|---|---|---|
| Sheets API read failure | Network error or invalid API key | `showError()` renders a Bootstrap danger alert with the HTTP status and message; a retry button re-triggers the fetch |
| Apps Script write failure | Network error or script exception | Alert displayed; UI data retained so the user can retry without re-entering data |
| Food database empty | FOOD DATABASE tab returns zero rows | Warning alert shown; dropdowns remain empty; Refresh button available |
| Invalid food quantity | User enters 0, negative, or non-numeric quantity | Row macros reset to 0; no save attempted for that row |
| localStorage unavailable | Private browsing or storage quota exceeded | Falls back to in-memory defaults; non-blocking warning shown |
| Invalid date in weight table | Non-parseable date string from sheet | Row skipped; console warning logged |
| Apps Script CORS | Browser blocks cross-origin POST | Documented in setup guide; Apps Script must be deployed with "Anyone" access |

All error messages are rendered into a shared `#error-container` div present on every page, using Bootstrap's `alert-danger` class. Errors auto-dismiss after 8 seconds or on user click.

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required. They are complementary:
- Unit tests catch concrete bugs in specific scenarios and edge cases.
- Property-based tests verify universal correctness across a wide range of generated inputs.

### Unit Tests

Focus areas:
- `getSheetId()` returns default when localStorage is empty (Requirement 1.1)
- `showError()` renders an alert element in the DOM (Requirement 1.6)
- Food database fetch failure triggers error display (Requirement 2.4)
- Settings panel DOM contains all required macro input fields (Requirement 3.1)
- Meal planner renders four section elements (Requirement 4.1)
- Supplement Log section is present in the DOM (Requirement 4.7)
- Pre-Workout Log is pre-filled with "Black Coffee" (Requirement 4.8)
- Save button is present in the meal planner (Requirement 6.1)
- Date selector input is present in the meal planner (Requirement 6.4)
- Save failure retains UI data and shows error (Requirement 6.5)
- Weight tracker inputs are present in the DOM (Requirement 7.1)
- Weight entry save failure shows error (Requirement 7.7)
- Gym/Diet tracker grids render 12 month rows and 31 day columns (Requirements 8.1, 9.1)
- Navigation bar contains links to all three pages (Requirement 10.2)

### Property-Based Tests

Library: **fast-check** (JavaScript) — `npm install --save-dev fast-check`

Each property test runs a minimum of **100 iterations**.

Each test is tagged with a comment in the format:
`// Feature: fat-loss-portal, Property N: <property_text>`

| Property | Test Description | Arbitraries |
|---|---|---|
| P1 | Sheets URL localStorage round-trip | `fc.webUrl()` |
| P2 | Food item fields completeness | `fc.record({ name: fc.string(), serving_size: fc.float({min:0.1}), ... })` |
| P3 | Food database populates all dropdowns | `fc.array(foodItemArb, {minLength:1})` |
| P4 | Macro targets localStorage round-trip | `fc.record({ daily_calorie_target: fc.integer({min:1}), ... })` |
| P5 | Meal-split calorie percentages | `fc.integer({min:1, max:10000})` for daily target |
| P6 | Proportional macro calculation | `fc.record({ quantity: fc.float({min:0.1}), serving_size: fc.float({min:0.1}), ... })` |
| P7 | Macro aggregation correctness | `fc.array(fc.array(foodRowArb, {maxLength:10}), {minLength:1, maxLength:4})` |
| P8 | Calorie overage indicator | `fc.tuple(fc.integer({min:0}), fc.integer({min:1}))` for (logged, target) |
| P9 | Meal log save payload completeness | `fc.array(mealRowArb, {minLength:1})` |
| P10 | Meal log round-trip | `fc.tuple(fc.string(), fc.array(mealRowArb, {minLength:1}))` |
| P11 | Weight table sequential dates | `fc.tuple(fc.date(), fc.integer({min:1, max:365}))` |
| P12 | Weight entry round-trip | `fc.tuple(fc.date(), fc.float({min:30, max:300}))` |
| P13 | Chart data matches weight entries | `fc.array(weightEntryArb, {minLength:1})` |
| P14 | Tracker cells have checkboxes | `fc.tuple(fc.integer({min:1,max:12}), fc.integer({min:1,max:28}))` for valid dates |
| P15 | Tracker state round-trip | `fc.tuple(fc.constantFrom('gym','diet'), fc.date(), fc.boolean())` |
| P16 | Tracker total count | `fc.array(fc.boolean(), {minLength:1, maxLength:366})` |
| P17 | Invalid days disabled | `fc.integer({min:1,max:12})` for month |
| P18 | Active navigation link | `fc.constantFrom('meals.html','fat-loss-tracker.html','tracker.html')` |

### Test File Structure

```
tests/
  unit/
    config.test.js          # getSheetId, getMacroTargets, saveMacroTargets, showError
    meals.test.js           # DOM structure, food row calculation, section totals
    fat-loss-tracker.test.js # DOM structure, chart data mapping
    tracker.test.js         # calendar grid structure, disabled cells
  property/
    config.prop.test.js     # P1, P4
    meals.prop.test.js      # P2, P3, P5, P6, P7, P8, P9, P10
    fat-loss-tracker.prop.test.js  # P11, P12, P13
    tracker.prop.test.js    # P14, P15, P16, P17, P18
```

Test runner: **Vitest** (`npx vitest --run` for single execution)
