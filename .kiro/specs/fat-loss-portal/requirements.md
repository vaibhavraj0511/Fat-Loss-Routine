# Requirements Document

## Introduction

The Fat Loss Portal is a multi-page web application built with HTML, CSS, JavaScript, and Bootstrap that helps users track their fat loss journey. It consists of three separate HTML pages: `meals.html` (meal planner), `fat-loss-tracker.html` (weight tracking), and `tracker.html` (gym/diet calendar). All data is persisted to and loaded from a fixed Google Sheets backend (https://docs.google.com/spreadsheets/d/1GBF_9ANTt9rhbw6Crsb_0VpQBU2I1A117LGddCGlTas) via the Google Sheets API. Chart.js is used for weight trend visualization.

## Glossary

- **Portal**: The multi-page web application described in this document, consisting of `meals.html`, `fat-loss-tracker.html`, and `tracker.html`.
- **Shared_Config**: A shared `config.js` file that stores the Google Sheets ID and common utilities used across all pages.
- **Food_Database**: The collection of food items with nutritional data (protein, carbs, fats, calories per serving) stored in Google Sheets.
- **Meal_Planner**: The UI section where users log food items for each meal of the day.
- **Meal_Section**: One of the four daily meal slots — Breakfast, Lunch, Snack, or Dinner.
- **Supplement_Log**: The section where users log daily supplement intake.
- **Pre_Workout_Log**: The section where users log pre-workout items (e.g., Black Coffee).
- **Macro_Summary**: The aggregated daily totals for calories, protein, carbs, and fats.
- **Macro_Targets**: The user-configured daily calorie and macronutrient goals derived from the Macros Setup sheet.
- **Weight_Tracker**: The UI section where users log daily body weight and view a trend chart.
- **Gym_Tracker**: The yearly calendar grid where users mark days they attended the gym.
- **Diet_Tracker**: The yearly calendar grid where users mark days they followed their diet.
- **Google_Sheets_Backend**: The Google Sheets document used as the data store, accessed via the Google Sheets API.
- **Settings_Panel**: The UI section where users configure their Google Sheets URL and macro targets.
- **Calorie_Deficit**: The difference between maintenance calories and the user's daily calorie target.
- **Serving_Unit**: The unit of measurement for a food item (e.g., grams, ml, cup, tbsp, tablet, capsule).

---

## Requirements

### Requirement 1: Google Sheets Backend Configuration

**User Story:** As a user, I want the portal to connect to a pre-configured Google Sheet, so that all my data is stored and retrieved automatically.

#### Acceptance Criteria

1. THE Portal SHALL use the fixed Google Sheets ID extracted from the URL `https://docs.google.com/spreadsheets/d/1GBF_9ANTt9rhbw6Crsb_0VpQBU2I1A117LGddCGlTas` for all API calls.
2. THE Shared_Config file (`config.js`) SHALL store the Sheets ID and be imported by all pages.
3. THE Settings_Panel SHALL provide an input field for the user to optionally override the Google Sheets document URL.
4. WHEN the user saves a custom Google Sheets URL, THE Portal SHALL store the URL in browser localStorage so it persists across sessions.
5. WHEN the Portal loads, THE Portal SHALL read any stored Google Sheets URL from localStorage and use it; otherwise fall back to the default Sheets ID in config.js.
6. IF a Google Sheets API call fails, THEN THE Portal SHALL display a descriptive error message indicating the failure reason.

---

### Requirement 2: Food Database Loading

**User Story:** As a user, I want the food database to be loaded from my Google Sheet, so that the meal planner dropdowns always reflect my personal food list.

#### Acceptance Criteria

1. WHEN the Portal loads, THE Portal SHALL fetch all rows from the "FOOD DATABASE" sheet tab in the Google_Sheets_Backend.
2. THE Food_Database SHALL store each item with the following fields: name, serving size, serving unit, protein (g), carbs (g), fats (g), and calories (kcal).
3. WHEN the Food_Database is loaded, THE Meal_Planner SHALL populate all food item dropdown menus with the loaded food names.
4. IF the Food_Database fetch fails, THEN THE Portal SHALL display an error message and allow the user to retry the fetch.
5. THE Portal SHALL support a manual "Refresh Food Database" action that re-fetches the Food_Database from the Google_Sheets_Backend.

---

### Requirement 3: Macro Targets Configuration

**User Story:** As a user, I want to configure my daily calorie and macro targets, so that the meal planner shows accurate progress toward my goals.

#### Acceptance Criteria

1. THE Settings_Panel SHALL provide input fields for: body weight (kg), gender, maintenance calories (kcal), daily calorie target (kcal), protein target (g), carbs target (g), and fats target (g).
2. WHEN the user saves Macro_Targets, THE Portal SHALL persist them to localStorage.
3. THE Settings_Panel SHALL display the meal-split calorie targets: Breakfast 20%, Lunch 30%, Snack 20%, Dinner 30% of the daily calorie target.
4. WHEN the daily calorie target is updated, THE Settings_Panel SHALL recalculate and display the per-meal calorie targets automatically.
5. THE Portal SHALL load Macro_Targets from localStorage on startup and apply them to the Meal_Planner and Macro_Summary.

---

### Requirement 4: Daily Meal Logging

**User Story:** As a user, I want to log food items for each meal of the day, so that I can track my calorie and macro intake.

#### Acceptance Criteria

1. THE Meal_Planner SHALL display four Meal_Sections: Breakfast, Lunch, Snack, and Dinner.
2. EACH Meal_Section SHALL support up to 10 food item rows, each containing: a food item dropdown, serving unit (auto-filled), quantity input, protein (g), carbs (g), fats (g), and total calories — all auto-calculated from the Food_Database.
3. WHEN the user selects a food item from the dropdown, THE Meal_Planner SHALL auto-fill the serving unit and calculate macros and calories based on the entered quantity.
4. WHEN the user changes the quantity, THE Meal_Planner SHALL recalculate protein, carbs, fats, and calories for that row proportionally to the food item's per-serving values.
5. EACH Meal_Section SHALL display a totals row summing protein, carbs, fats, and calories for all rows in that section.
6. EACH Meal_Section SHALL display the calorie target for that meal and indicate whether the user is over, under, or at the target.
7. THE Meal_Planner SHALL include a Supplement_Log section with columns: name, serving size, and meal assignment (dropdown: Breakfast, Lunch, Snack, Dinner, Pre-Workout).
8. THE Meal_Planner SHALL include a Pre_Workout_Log section pre-filled with Black Coffee as a default item.

---

### Requirement 5: Daily Macro Summary

**User Story:** As a user, I want to see a summary of my total daily intake, so that I know how close I am to my targets.

#### Acceptance Criteria

1. THE Macro_Summary SHALL display the total calories logged across all Meal_Sections for the current day.
2. THE Macro_Summary SHALL display total protein (g), total carbs (g), and total fats (g) logged for the current day.
3. THE Macro_Summary SHALL display the remaining calories to reach the daily calorie target (target minus logged).
4. WHEN total logged calories exceed the daily calorie target, THE Macro_Summary SHALL visually highlight the overage.
5. THE Macro_Summary SHALL update in real time as the user adds or modifies food entries.

---

### Requirement 6: Meal Log Persistence

**User Story:** As a user, I want my daily meal log saved to Google Sheets, so that I have a permanent record of what I ate each day.

#### Acceptance Criteria

1. THE Meal_Planner SHALL provide a "Save" action that writes the current day's meal log to the Google_Sheets_Backend.
2. WHEN the user triggers the Save action, THE Portal SHALL write each logged food row (date, meal section, food name, quantity, protein, carbs, fats, calories) to a designated "Meal Log" sheet tab.
3. WHEN the Portal loads for a given date, THE Portal SHALL fetch and restore any previously saved meal log entries for that date from the Google_Sheets_Backend.
4. THE Meal_Planner SHALL provide a date selector so the user can view and edit meal logs for past dates.
5. IF the save operation fails, THEN THE Portal SHALL display an error message and retain the unsaved data in the UI.

---

### Requirement 7: Weight Tracking

**User Story:** As a user, I want to log my daily weight and see a trend chart, so that I can monitor my fat loss progress over time.

#### Acceptance Criteria

1. THE Weight_Tracker SHALL provide a start date input and a daily weight input (kg).
2. THE Weight_Tracker SHALL display a table with two columns: Date and Weight (kg), where dates are auto-generated sequentially from the start date.
3. WHEN the user enters a weight value for a date, THE Weight_Tracker SHALL save the entry to the Google_Sheets_Backend in a designated "Weight Log" sheet tab.
4. WHEN the Weight_Tracker loads, THE Portal SHALL fetch all weight entries from the Google_Sheets_Backend and populate the table.
5. THE Weight_Tracker SHALL render a line chart titled "Watch Your Weight" plotting weight (y-axis) over date (x-axis) using all available weight log entries.
6. WHEN a new weight entry is saved, THE Weight_Tracker SHALL update the line chart in real time without requiring a page reload.
7. IF a weight entry save fails, THEN THE Weight_Tracker SHALL display an error message and retain the entered value in the input field.

---

### Requirement 8: Gym Tracker Calendar

**User Story:** As a user, I want to mark the days I went to the gym on a yearly calendar, so that I can visualize my gym attendance consistency.

#### Acceptance Criteria

1. THE Gym_Tracker SHALL display a full-year calendar grid with months (Jan–Dec) as rows and days 1–31 as columns.
2. EACH day cell in the Gym_Tracker SHALL contain a checkbox the user can toggle to mark gym attendance.
3. WHEN the user toggles a Gym_Tracker checkbox, THE Portal SHALL save the updated attendance state for that date to the Google_Sheets_Backend in a designated "Gym Tracker" sheet tab.
4. WHEN the Gym_Tracker loads, THE Portal SHALL fetch all saved gym attendance records from the Google_Sheets_Backend and restore the checkbox states.
5. THE Gym_Tracker SHALL display the total number of gym days checked for the current year.
6. IF a day does not exist for a given month (e.g., Feb 30), THEN THE Gym_Tracker SHALL render that cell as disabled and non-interactive.

---

### Requirement 9: Diet Tracker Calendar

**User Story:** As a user, I want to mark the days I followed my diet on a yearly calendar, so that I can visualize my diet adherence consistency.

#### Acceptance Criteria

1. THE Diet_Tracker SHALL display a full-year calendar grid with months (Jan–Dec) as rows and days 1–31 as columns, matching the layout of the Gym_Tracker.
2. EACH day cell in the Diet_Tracker SHALL contain a checkbox the user can toggle to mark diet adherence.
3. WHEN the user toggles a Diet_Tracker checkbox, THE Portal SHALL save the updated adherence state for that date to the Google_Sheets_Backend in a designated "Diet Tracker" sheet tab.
4. WHEN the Diet_Tracker loads, THE Portal SHALL fetch all saved diet adherence records from the Google_Sheets_Backend and restore the checkbox states.
5. THE Diet_Tracker SHALL display the total number of diet-adherent days checked for the current year.
6. IF a day does not exist for a given month, THEN THE Diet_Tracker SHALL render that cell as disabled and non-interactive.

---

### Requirement 10: Navigation and Layout

**User Story:** As a user, I want a clear navigation across separate pages, so that I can switch between the meal planner, weight tracker, and gym/diet tracker without confusion.

#### Acceptance Criteria

1. THE Portal SHALL consist of three separate HTML pages: `meals.html`, `fat-loss-tracker.html`, and `tracker.html`.
2. EACH page SHALL include a shared top navigation bar with links to all three pages: "Meal Planner" → `meals.html`, "Fat Loss Tracker" → `fat-loss-tracker.html`, "Tracker" → `tracker.html`.
3. EACH page SHALL highlight the currently active navigation link in a visually distinct state.
4. THE Portal SHALL be responsive and render correctly on desktop screen widths of 1024px and above.
5. THE Portal SHALL use Bootstrap 5 for layout and component styling.
6. ALL pages SHALL share a common `styles.css` and `config.js` file for consistent styling and configuration.
