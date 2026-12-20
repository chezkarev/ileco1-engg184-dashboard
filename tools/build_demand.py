"""Build the monthly demand snapshot from reviewed notebook tables and inputs.

No network calls. Regeneration needs numpy, pandas and statsmodels.
The 2027 horizon includes December 2026 before slicing January–December 2027.
"""
import argparse
import calendar
import importlib.metadata
import json
from pathlib import Path
import numpy as np
import pandas as pd
from statsmodels.tsa.statespace.sarimax import SARIMAX

ROOT = Path(__file__).resolve().parents[1]
WEATHER = ['T2M', 'T2M_MAX', 'RH2M', 'APPARENT_T2M', 'PRECIPITATION', 'SUNSHINE_HOURS']
EXOG = WEATHER + ['Holiday_Count', 'Christmas_Period', 'Days_In_Month']
SARIMA = 'Log-SARIMA Weather'
LINEAR = 'Log-Linear Trend'

def load_energy():
    raw = pd.read_csv(ROOT / 'data/energy-purchased.csv', skiprows=1, encoding='utf-8-sig', skipinitialspace=True)
    raw.columns = raw.columns.str.replace(r'\s+', ' ', regex=True).str.strip()
    raw['Year'] = pd.to_numeric(raw['Year'], errors='coerce').ffill()
    raw['Month'] = raw['Month'].str.strip().str.title()
    raw = raw[raw['Month'].isin(list(calendar.month_name)[1:])].copy()
    raw['Date'] = pd.to_datetime(raw['Year'].astype(int).astype(str) + '-' + raw['Month'] + '-01')
    raw['Energy_MWh'] = pd.to_numeric(raw['Energy Purchased (kWh)'].astype(str).str.replace(',', ''), errors='coerce') / 1000
    return raw.dropna(subset=['Date','Energy_MWh']).drop_duplicates('Date').sort_values('Date').reset_index(drop=True)

def exog(dates, cutoff, weather, features):
    dates = pd.DatetimeIndex(dates)
    normals = weather.loc[:cutoff].groupby(weather.loc[:cutoff].index.month)[WEATHER].mean()
    result = pd.DataFrame({col:[normals.loc[d.month, col] for d in dates] for col in WEATHER}, index=dates)
    result = pd.concat([result, features.reindex(dates)], axis=1)
    return result[EXOG].astype(float)

def sarima(train, target_dates, cutoff, weather, features, corrected=True):
    dates = pd.DatetimeIndex(target_dates)
    horizon = pd.date_range(train.index[-1] + pd.offsets.MonthBegin(), dates[-1], freq='MS') if corrected else dates
    fitted = SARIMAX(np.log(train), exog=exog(train.index, cutoff, weather, features),
        order=(0,1,1), seasonal_order=(1,1,0,12), enforce_stationarity=False,
        enforce_invertibility=False).fit(disp=False, maxiter=1000)
    output = np.maximum(np.exp(np.asarray(fitted.forecast(steps=len(horizon), exog=exog(horizon, cutoff, weather, features)))), 0)
    return pd.Series(output, index=horizon).reindex(dates).values, bool(fitted.mle_retvals.get('converged'))

def linear(train, dates, corrected=True):
    dates = pd.DatetimeIndex(dates)
    all_dates = pd.date_range(train.index.min(), dates.max(), freq='MS') if corrected else train.index.union(dates)
    features = pd.DataFrame({'Trend':np.arange(len(all_dates), dtype=float)}, index=all_dates)
    months = pd.get_dummies(all_dates.month, prefix='Month', dtype=float)
    months.index = all_dates
    features = pd.concat([features, months], axis=1)
    # The same centered ordinary least-squares fit as LinearRegression(fit_intercept=True).
    x = features.loc[train.index].to_numpy(dtype=float)
    target = np.log(train.values)
    center = x.mean(axis=0)
    coefficients = np.linalg.lstsq(x-center, target-target.mean(), rcond=None)[0]
    return np.exp((features.loc[dates].to_numpy(dtype=float)-center) @ coefficients + target.mean())

def clean(value):
    if isinstance(value, dict): return {str(k):clean(v) for k,v in value.items()}
    if isinstance(value, (list,tuple)): return [clean(v) for v in value]
    if isinstance(value, np.bool_): return bool(value)
    if isinstance(value, (np.integer,)): return int(value)
    if isinstance(value, (float,np.floating)): return round(float(value),6) if np.isfinite(value) else None
    if isinstance(value, pd.Timestamp): return value.strftime('%Y-%m-%d')
    return value

def build():
    saved = json.loads((ROOT / 'data/notebook-tables.json').read_text())
    energy = load_energy()
    y = energy.set_index('Date')['Energy_MWh'].asfreq('MS')
    assert len(y) == 71 and y.index[-1] == pd.Timestamp('2026-11-01') and not y.isna().any()
    weather = pd.read_csv(ROOT / 'data/weather-monthly.csv', parse_dates=['Date']).set_index('Date')
    weather[WEATHER] = weather[WEATHER].astype('float32')
    features = pd.read_csv(ROOT / 'data/calendar-features.csv', parse_dates=['Date']).set_index('Date')
    cutoff = y.index.max()
    dates = pd.date_range('2027-01-01', '2027-12-01', freq='MS')
    corrected_sarima, converged = sarima(y, dates, cutoff, weather, features)
    baseline_sarima, _ = sarima(y, dates, cutoff, weather, features, corrected=False)
    corrected_linear = linear(y, dates)
    baseline_linear = linear(y, dates, corrected=False)
    correction = {'trainingCutoff':str(cutoff.date()), 'bridgeMonth':'2026-12-01',
        'targetStart':'2027-01-01','targetEnd':'2027-12-01', 'converged':converged,
        'description':'SARIMAX forecasts 13 consecutive months from December 2026, then selects January–December 2027. Log-Linear uses elapsed calendar months, including December 2026.',
        'packages':{name:importlib.metadata.version(name) for name in ['numpy','pandas','statsmodels','scipy']},'models':{}}
    forecasts = [r for r in saved['forecasts'] if r['Year'] != 2027]
    for name, corrected, baseline in [(SARIMA,corrected_sarima,baseline_sarima),(LINEAR,corrected_linear,baseline_linear)]:
        original = sorted([r for r in saved['forecasts'] if r['Year'] == 2027 and r['Model'] == name], key=lambda r:r['Date'])
        lower_margin = float(np.median([r['Lower_95_MWh']-r['Forecast_MWh'] for r in original]))
        upper_margin = float(np.median([r['Upper_95_MWh']-r['Forecast_MWh'] for r in original]))
        delta = float(np.max(np.abs(baseline-np.array([r['Forecast_MWh'] for r in original]))))
        correction['models'][name] = {'originalAnnualMWh':sum(r['Forecast_MWh'] for r in original),
            'correctedAnnualMWh':float(np.sum(corrected)), 'baselineMaximumDifferenceMWh':delta,
            'intervalLowerOffsetMWh':lower_margin,'intervalUpperOffsetMWh':upper_margin}
        print(name, 'baseline maximum difference:',round(delta,3), 'MWh; corrected annual:',round(np.sum(corrected),2), flush=True)
        for date, value in zip(dates,corrected):
            forecasts.append({'Year':2027,'Date':date.strftime('%Y-%m-%d'),'Model':name,
                'Forecast_MWh':float(value),'Lower_95_MWh':float(max(0,value+lower_margin)),
                'Upper_95_MWh':float(value+upper_margin),'Actual_MWh':None,'Scenario':'climatology'})
    # Deployment gate: reproduce the saved model before accepting a corrected run.
    if not converged or correction['models'][SARIMA]['baselineMaximumDifferenceMWh'] > 2 or correction['models'][LINEAR]['baselineMaximumDifferenceMWh'] > 0.05:
        raise ValueError('Model reproduction/convergence check failed; do not publish new forecasts.')
    suppliers = energy.columns[list(energy.columns).index('Green Core Geothermal, Inc'):list(energy.columns).index('Net Metering')+1].tolist()
    history = []
    for _,row in energy.iterrows():
        history.append({'date':row.Date.strftime('%Y-%m-%d'),'mwh':row.Energy_MWh,
            'shares':{s:pd.to_numeric(row[s],errors='coerce') for s in suppliers}})
    monthly_weather = []
    for date,row in weather.iterrows():
        monthly_weather.append({'date':date.strftime('%Y-%m-%d'),**{v:row[v] for v in WEATHER},
            'observedDays':int(row.Observed_Days),'complete':row.Observed_Days==date.days_in_month})
    data = {'meta':{'notebook':'FINAL ENERGY PROJECT.ipynb','notebookUrl':'https://colab.research.google.com/drive/1TMOB4KO0oLKrfK0U6ruKV93U8GT9tchP',
        'docUrl':'https://docs.google.com/document/d/1IB0dyQMs-Dt5i03bDYrMmCSV7wqO2a3qU3HPFv6lcqc/edit?tab=t.jvvvm39hz0io',
        'notebookModified':'2026-12-20T23:08:59.570Z','energyCutoff':'2026-11-01','weatherCutoff':'2026-12-19',
        'location':'San Miguel, Iloilo','latitude':10.7811,'longitude':122.4644,
        'selectionMetric':'Mean annual validation MAE, 2023–2025, climatology scenario',
        'intervalMethod':'2.5th–97.5th percentiles of historical monthly validation residuals. Empirical ranges, not calibrated probability guarantees; annual bounds are not obtained by summing these limits.'},
        'history':history,'suppliers':suppliers,'forecasts':forecasts,'weather':monthly_weather,
        'validation':saved['validationAverage'],'validationByYear':saved['validationByYear'],
        'evaluation':saved['evaluation'],'annualHistory':saved['annualHistory'],
        'climatology2026':saved['climatology2026'],'scenarioScores2026':saved['scenarioScores2026'],
        'weatherComparison2026':saved['weatherComparison2026'],'weatherAssumptions2027':saved['weatherAssumptions2027'],
        'seasonality':saved['seasonality'],'correction':correction}
    data = clean(data)
    (ROOT/'demand-data.js').write_text('/* Generated by tools/build_demand.py; source cutoffs are in meta. */\nwindow.ILECO_DEMAND_DATA = '+json.dumps(data,separators=(',',':'),allow_nan=False)+';\n',encoding='utf-8')
    (ROOT/'data/calendar-correction.json').write_text(json.dumps(clean(correction),indent=2,allow_nan=False),encoding='utf-8')
    print('Built demand-data.js:',len(history),'energy months,',len(monthly_weather),'weather months',flush=True)
    return data

if __name__ == '__main__': build()
