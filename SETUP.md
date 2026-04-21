# Fat Loss Portal — Setup Guide

## Step 1: Google Sheets API Key (for reading data)

1. Go to https://console.cloud.google.com/
2. Create a new project (or use existing)
3. Enable **Google Sheets API**
4. Go to **Credentials** → **Create Credentials** → **API Key**
5. Copy the API key
6. Open `config.js` and replace `YOUR_GOOGLE_SHEETS_API_KEY` with your key
7. Make sure your Google Sheet is set to **"Anyone with the link can view"**

## Step 2: Google Apps Script (for writing data)

1. Open your Google Sheet: https://docs.google.com/spreadsheets/d/1GBF_9ANTt9rhbw6Crsb_0VpQBU2I1A117LGddCGlTas
2. Click **Extensions → Apps Script**
3. Delete any existing code and paste the contents of `apps-script.gs`
4. Click **Deploy → New Deployment**
5. Type: **Web App**
6. Execute as: **Me**
7. Who has access: **Anyone**
8. Click **Deploy** and copy the Web App URL
9. Open `config.js` and replace `YOUR_APPS_SCRIPT_WEB_APP_URL` with the URL

## Step 3: Google Sheet Tabs

Make sure your Google Sheet has these tabs (exact names):
- `FOOD DATABASE` — your food items (already exists)
- `Macros` — macro targets
- `Meal Log` — created automatically by Apps Script
- `Weight Log` — created automatically by Apps Script
- `Gym Tracker` — created automatically by Apps Script
- `Diet Tracker` — created automatically by Apps Script

## Step 4: FOOD DATABASE Tab Format

Your FOOD DATABASE tab should have columns in this order:
| A: Food Name | B: Serving Size | C: Serving Unit | D: Protein (g) | E: Carbs (g) | F: Fat (g) | G: Calories (kcal) |

## Step 5: Open the Portal

Just open `meals.html` in your browser. No server needed.

- **Meal Planner** → meals.html
- **Fat Loss Tracker** → fat-loss-tracker.html  
- **Tracker** → tracker.html
