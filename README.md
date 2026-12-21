# Panay Energy Grid

An interactive dashboard for candidate Panay WESM bus prices, Visayas regional context, and the ENGG 184 monthly ILECO I energy purchase study.

**Members:** Francesca Jeanne Revariz and Vivienne Marthine Manalo.

## Data and refresh

The source is [this public Google Sheet](https://docs.google.com/spreadsheets/d/19k2xYy2pafhwmhX6kRGb7DP-0098qlL-vcyviyLeOW8/edit). Preserve these tab names and column headers when appending observations:

- `08STBAR_SS1`, `08STBAR_SS2`, `08STBAR_SS3`, `08STBAR_T1L1`, `08STBAR_T2L2`, `08ILO_SS1`
- `Regional_Energy`

`sheet-config.json` owns the Sheet ID and tab names. The Python standard-library sync reads Google's public typed table endpoint; no Google password, API key or access token is stored. It does not collect new IEMOP files. Append or update the observations in Sheets to supply new market data.

The GitHub workflow at `.github/workflows/sync-sheets.yml` runs on pushes, on a manual **Run workflow**, and hourly at minute 17 UTC. GitHub schedules can be delayed. Each successful run validates every source tab and deploys a fresh static site. A failed sync prevents deployment and leaves the prior live site intact; check the Actions tab for failures. Views other than Dashboard check the deployed data every five minutes; Dashboard uses manual refresh. **Refresh data** checks the latest deployed snapshot; it does not trigger a new workflow run.

For local validation/build: `python sync_sheets.py`. Then serve `dist/` using `python -m http.server 8767 --directory dist`.

## Interpretation

Prices are historical RTD observations, not retail tariffs. The six codes are candidate buses; ILECO I settlement mapping remains unverified. Map pins mark approximate station areas. Regional quantities cover all Visayas.

Hourly/daily charts use arithmetic averages; missing observations are not filled. All interval ends use Philippine time; midnight belongs to the previous trading date. The calculator compares complete paired historical windows, preserves negative prices and estimates energy-only spot exposure. It does not predict future bills.

Monthly ILECO I energy purchase history (January 2021–November 2026), 2023–2025 year-ahead validation and the 2027 forecast snapshot come from FINAL ENERGY PROJECT.ipynb and its inputs. The website corrects a forecast-calendar issue described below. Market-data sync does not retrain these models. Energy is measured in MWh; December 2026 energy is missing and December weather has 19 observed days.

The Panay silhouette uses Natural Earth public-domain geometry. Other provenance is listed within **Sources & methods**.

## Interface and code

All tabs share **Light** and **Dark** color themes, selected using the sidebar control. The choice is saved in this browser and applies to charts, maps, tables, filters, definitions and KPI boxes. Dark is the initial default. The Dashboard keeps its manual refresh and single-screen layout in either theme; changing colors does not change the selected data or calculations.

The application opens on **Dashboard**: a dark, single-screen snapshot with four indicators, 24-hour prices, Visayas generation/market requirement, six bus prices, and an interactive Panay station-area map. This tab refreshes only through **Refresh data**; the other views retain their five-minute deployment checks. Observation time and sync time are shown separately; older observations are labelled historical snapshots. Its supplier panel cites PEDC's official 164 MW + 150 MW plant profile as regional generation context, not an attributed supplier contract for each bus. The five Sta. Barbara codes share one approximate station area; Iloilo 1 is a second station area.

**Market** retains all adjustable analysis. Primary date, node and resolution filters sit above the charts; **Chart variables & comparison** opens the complete variable/unit/comparison controls. **Calculator** is a dedicated load-shift workspace using the same bus/date selection and the original scenario calculations. **Network**, **Demand**, **Methods**, and **About** remain available. On phones, **Filters & dates** opens the same controls. All quantities retain their original units, signed values, interval boundaries and missing observations.

- `index.html`: page structure and saved notebook results.
- `styles.css`: layout, typography, colors and responsive breakpoints.
- `theme.css` and `theme.js`: shared semantic colors, persistent light/dark choice and canvas/legend palettes across every tab.
- `interface.js`: navigation, filter presentation and pointer/keyboard chart inspection.
- `overview.js`: the fixed latest-snapshot dashboard and calculator page layout. The dashboard uses a common observed timestamp across all six buses and the regional series, with prices displayed in PHP/kWh independently of Market settings.
- `app.js`: market calculations, maps, definitions, calculator and shared routing.
- `demand.js` and `demand.css`: monthly energy purchase dashboard and CSV exports.
- `demand-data.js`: generated, reviewed monthly purchase/weather/model snapshot.
- `data/`: purchase CSV, full-precision monthly weather, frozen calendar features, saved notebook tables and calendar-correction record.
- `tools/build_demand.py`: offline data regeneration and forecast-calendar verification.
- `market-study.js`, `market-study-data.js` and `market-study.css`: the isolated historical Market Study page, frozen research data and scoped native styling.
- `tools/build_market_study.py`: reproducible adaptation of the reviewed study snapshot in `data/market-study-source.html`.
- `hosted-source.js`: deployed snapshot loading, refresh and cached fallback.
- `sync_sheets.py`: public Sheets validation and static build, including all interface assets.

To change the appearance, edit `styles.css`; to change page structure or behavior, edit the relevant HTML/JavaScript file. Push to `main` to run the existing validation, Sheets sync and Pages deployment. No front-end build tool or package installation is required.

Serve the checked-in snapshot for interface work with `python -m http.server 8770`, then visit `http://localhost:8770/`. Avoid opening the HTML directly because the browser must fetch the market snapshot.

## Validation

Run `python -m unittest test_sync.py`, `node tests/test-analytics.cjs`, `node tests/test-refresh.cjs`, `node tests/test-theme.cjs`, and `node tests/test-demand.cjs`. Syntax checks are `node --check app.js`, `node --check interface.js`, `node --check overview.js`, `node --check theme.js`, and `node --check hosted-source.js`.

The analytical regression suite covers Philippine-time interval boundaries, gaps/null values, signed schedules, price units, complete paired load-shift windows, negative prices, notebook outputs and both CSV export types. The interface refactor was also compared against the original code across 258 full-snapshot aggregations; results and the embedded notebook data matched. Browser checks cover navigation, all node/variable selectors, date presets, resolutions, map selection, chart readouts, definitions, calculator controls and exports at desktop, tablet and phone sizes.

Charts support pointer inspection, tap-to-pin, arrow keys, Home/End and Escape. Definitions open only on click or Enter/Space. Demand uses saved notebook validation/earlier evaluation outputs and calendar-corrected 2027 forecasts. The original annual study remains archived in the embedded research payload for historical compatibility; it is no longer the Demand page.

## Market Study

**Market Study** appears immediately below Market and opens at `#study`. It is a native page with the same navigation rail, light theme and typography. It explains the generation/price-peak gap for 08STBAR_SS1 and regional Visayas generation across 23 August–20 November 2026: 2,159 complete hourly pairs and 89 complete days. The report excerpts and event annotations link to official IEMOP/ERC sources. A separate exploratory ERA5 temperature comparison retains its coverage, geographic-proxy caveats and adjustment method.

This reviewed historical sample is independent of the live Market filters, current Sheet data and Demand forecasts. The page disables automatic refresh and hides live-data controls; hourly deployment copies the reviewed assets without recomputing the study. Supporting figures and methods remain expandable, and the beginner guide defines the main terms. On narrow screens, wide graphs scroll inside their own frames.

To regenerate the native assets from the checked-in reviewed snapshot, run `python tools/build_market_study.py`. To deliberately replace the source, use `python tools/build_market_study.py --source PATH_TO_REVIEWED_HTML`. Run `node tests/test-study.cjs` afterward. The optional browser integration check is `node tools/check_study_browser.cjs` with Playwright on `NODE_PATH` and the site served at port 8771; `STUDY_TEST_URL` can target another base URL.

## Monthly energy purchase dashboard

The Demand page follows the DEMAND DASHBOARD specification: **Actual and Forecast**, **Weather, Climatology, & Seasonality**, and **Model Performance & Configuration**. It includes model/year/weather-scenario selectors, a twelve-month 2027 table, annual observed totals, supplier filters, six weather variables, partial-month coverage, climatological inputs, daily-adjusted seasonality with standard deviation, validation scorecards, and CSV exports. Supplier energy is derived as purchased MWh × reported signed share / 100; unavailable shares remain null.

### Calendar correction and reproducibility

The notebook trains through November 2026 but sends twelve January–December 2027 weather rows to a SARIMAX forecast that actually starts in December 2026. Its Log-Linear time union also omits the elapsed December month. The offline builder forecasts 13 consecutive SARIMAX months from December 2026 and selects January–December 2027; Log-Linear uses a complete monthly time index. Model equations and saved 2023–2025 validation metrics are retained. The original-model reproduction is checked before publishing corrected outputs; it differs from the rounded notebook SARIMAX values by at most 1.075 MWh per month in the recorded runtime.

The corrected 2027 annual point forecasts are **532,691.91 MWh** for Log-SARIMAX (notebook: 531,174.72) and **553,666.39 MWh** for Log-Linear (notebook: 550,700.53). See `data/calendar-correction.json` for full totals, offsets, library versions and the convergence check. Empirical monthly bounds reuse the saved validation residual quantiles; they are not guaranteed prediction probabilities. Annual confidence bounds are intentionally not formed by summing monthly bounds.

Input provenance: `data/energy-purchased.csv` is the supplied source used by the notebook; `data/weather-monthly.csv` reproduces its Open-Meteo flatbuffer request at latitude 10.7811, longitude 122.4644, timezone Asia/Manila, 2021-01-01 through 2026-12-19. Daily temperature/humidity are averaged, rain/sunshine summed, and sunshine converted to hours. The retrieved 2026 weather matches saved notebook values at their displayed precision. `data/calendar-features.csv` freezes the notebook holiday/calendar features (holidays 0.111); no changing holiday lookup runs during regeneration. Notebook tables were read from the saved HTML outputs of notebook modified 2026-12-20T23:08:59.570Z.

Install the modeling requirements into a virtual environment and run:

```sh
python -m pip install -r tools/requirements-demand.txt
python tools/build_demand.py
python -m unittest discover -s tests -p test_demand_models.py
node tests/test-demand.cjs
```

The original Colab file has not been edited. Apply the same calendar correction there before exporting another 2027 snapshot. A future refresh should update the reviewed input cutoffs and snapshot checks, regenerate data, and rerun the checks before deployment. Hourly market deployment copies the reviewed static snapshot and runs the Node/Python regression suites; it does not refit models.
