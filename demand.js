/* Monthly energy purchase dashboard. Forecasts are a versioned snapshot, not browser-fitted. */
const MonthlyDemand = (() => {
  'use strict';
  const data = window.ILECO_DEMAND_DATA;
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const SARIMA = 'Log-SARIMA Weather', LINEAR = 'Log-Linear Trend';
  const colors = { Actual:'#263b55', [SARIMA]:'#b9650d', [LINEAR]:'#287e89', 'Seasonal Naive':'#8a809e' };
  const variables = {
    T2M:['Mean temperature','°C'], T2M_MAX:['Mean daily maximum temperature','°C'],
    RH2M:['Relative humidity','%'], APPARENT_T2M:['Apparent temperature','°C'],
    PRECIPITATION:['Precipitation','mm'], SUNSHINE_HOURS:['Sunshine duration','hours']
  };
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sum = values => values.reduce((a,b) => a + (Number.isFinite(b) ? b : 0), 0);
  const modelLabel = name => name === SARIMA ? 'Log-SARIMAX' : name === LINEAR ? 'Log-Linear' : name;
  const dateLabel = date => MONTHS[Number(date.slice(5,7))-1] + ' ' + date.slice(0,4);
  const periodOptions = (all=true) => (all?'<option value="all">All years</option>':'') + [2021,2022,2023,2024,2025,2026].map(y=>`<option value="${y}" ${y===2026?'selected':''}>${y}</option>`).join('');
  const variableOptions = () => Object.entries(variables).map(([key,[label,unit]])=>`<option value="${key}">${label} (${unit})</option>`).join('');
  const chart = (id,label,height='') => `<div class="purchase-chart ${height}"><canvas id="${id}" tabindex="0" role="img" aria-label="${esc(label)}"></canvas></div>`;
  const panel = (title,subtitle,body) => `<section class="panel purchase-panel"><div class="panel-head"><div><h2>${title}</h2><p class="panel-sub">${subtitle}</p></div></div>${body}</section>`;
  const options = values => values.map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
  const table = (headers,id) => `<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody id="${id}"></tbody></table></div>`;
  const legend = series => `<div class="demand-legend">${series.map(s=>`<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  const selectedModels = () => $('purchaseModel').value === 'both' ? [SARIMA,LINEAR] : [$('purchaseModel').value];
  function rowsFor(year,model,scenario='climatology') {
    if(year===2026 && model===SARIMA && scenario==='climatology') return data.climatology2026.map(r=>({...r,Model:model,Year:2026,Scenario:'climatology'}));
    return data.forecasts.filter(r=>r.Year===year && r.Model===model).sort((a,b)=>a.Date.localeCompare(b.Date));
  }
  function annualForecast(model) { return sum(rowsFor(2027,model).map(r=>r.Forecast_MWh)); }
  function supplySummary(rows) {
    const total = sum(rows.map(r=>r.mwh));
    return data.suppliers.map(name=>{
      const reported = rows.filter(r=>Number.isFinite(r.shares[name]));
      const mwh = reported.length ? sum(reported.map(r=>r.mwh*r.shares[name]/100)) : null;
      return {name,mwh,share:mwh==null||!total?null:mwh/total*100,months:reported.length,totalMonths:rows.length};
    });
  }
  function markup() {
    return `<div class="purchase-intro"><div><span class="feature-label">MONTHLY PLANNING</span><h2>Energy purchase outlook</h2><p>Observed ILECO I purchases, model forecasts and the weather assumptions behind them.</p></div><span class="purchase-vintage">Actuals through Nov 2026<br>Notebook snapshot · 20 Dec 2026</span></div>
      <div class="subtabs purchase-tabs" role="tablist" aria-label="Energy purchase dashboard sections">
        <button id="purchase-tab-annual" class="active" role="tab" aria-selected="true" aria-controls="purchase-annual" data-demand="annual">Actual and Forecast</button>
        <button id="purchase-tab-weather" role="tab" aria-selected="false" aria-controls="purchase-weather" tabindex="-1" data-demand="weather">Weather, Climatology, &amp; Seasonality</button>
        <button id="purchase-tab-performance" role="tab" aria-selected="false" aria-controls="purchase-performance" tabindex="-1" data-demand="performance">Model Performance &amp; Configuration</button>
      </div>
      <div id="purchase-annual" class="purchase-section" role="tabpanel" aria-labelledby="purchase-tab-annual">
        <div class="demand-toolbar purchase-controls"><label>Forecast model<select id="purchaseModel">${options([[SARIMA,'Log-SARIMAX · lowest validation MAE'],[LINEAR,'Log-Linear'],['both','Both models']])}</select></label><label>Chart year<select id="purchaseYear">${[2024,2025,2026,2027].map(y=>`<option ${y===2026?'selected':''}>${y}</option>`).join('')}</select></label><label id="purchaseScenarioLabel">2026 weather scenario<select id="purchaseScenario">${options([['climatology','Climatology · forecast-available'],['actual','Actual weather · retrospective']])}</select></label></div>
        <div class="cards purchase-cards" id="purchaseCards" aria-live="polite"></div>
        ${panel('Monthly actual and forecast','<span id="purchaseChartCaption"></span>',chart('purchaseForecastChart','Monthly energy purchased and forecast in MWh','large')+'<div id="purchaseForecastLegend"></div><p class="purchase-note" id="purchaseForecastNote"></p>')}
        <div class="purchase-grid">
          ${panel('2027 monthly energy purchase forecast','January–December · calendar alignment corrected','<div id="purchaseForecastTable"></div><p class="purchase-note">Ranges use the notebook’s empirical monthly validation residuals. Annual totals sum the monthly point forecasts.</p>')}
          ${panel('Annual energy purchase summary','Observed totals · 2021–2026',chart('purchaseAnnualChart','Annual energy purchased in MWh, with 2026 marked as eleven months')+table(['Year','Actual MWh','Months'],'purchaseAnnualRows')+'<p class="purchase-note">2026 is January–November only. Its total is not a complete-year comparison.</p>')}
        </div>
        ${panel('Historical energy purchase and supply breakdown','Reported supplier shares and derived energy · 2021–2026',`<div class="purchase-filters"><label>Year<select id="purchaseSupplyYear">${periodOptions()}</select></label><label>Month<select id="purchaseSupplyMonth"><option value="all">All reported months</option>${MONTHS.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('')}</select></label><label>Series<select id="purchaseSupplier"><option value="total">Total energy purchase</option>${data.suppliers.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label><label>Supplier chart unit<select id="purchaseSupplyUnit">${options([['mwh','MWh'],['share','% of monthly purchase']])}</select></label></div>${chart('purchaseHistoryChart','Historical monthly energy purchased or selected supplier contribution')}<p class="purchase-note" id="purchaseSupplyCaption"></p>${table(['Supplier / source','Derived MWh','Share of selected total','Reported months'],'purchaseSupplyRows')}<p class="purchase-note">Supplier MWh = monthly purchased MWh × reported share / 100. Signed shares are retained; blanks stay unavailable. Period shares use all selected purchased energy as the denominator and are not renormalized. These are reported contributions, not verified plant dispatch.</p>`)}
      </div>
      <div id="purchase-weather" class="purchase-section" role="tabpanel" aria-labelledby="purchase-tab-weather" hidden>
        <div class="cards weather-summary"><div class="card"><div class="label">Weather data</div><div class="value">2021–2026</div><div class="foot">San Miguel, Iloilo · Open-Meteo Archive</div></div><div class="card"><div class="label">Weather inputs</div><div class="value">6 <small>variables</small></div><div class="foot">Daily observations aggregated monthly</div></div><div class="card"><div class="label">2027 forecast basis</div><div class="value">Climatology</div><div class="foot">History available through Nov 2026</div></div></div>
        ${panel('Historical weather patterns','Monthly observations · San Miguel, Iloilo (10.7811, 122.4644)',`<div class="purchase-filters"><label>Weather variable<select id="purchaseWeatherVariable">${variableOptions()}</select></label><label>Year<select id="purchaseWeatherYear">${periodOptions()}</select></label></div>${chart('purchaseWeatherChart','Monthly historical weather for selected variable')}<p class="purchase-note">December 2026 contains 19 observed days through 19 December. Precipitation and sunshine are partial-month sums; temperatures and humidity are means of observed days.</p><details class="purchase-explainer"><summary>Weather variables and aggregation</summary><p>Temperature, daily maximum temperature, apparent temperature and relative humidity are monthly means. Precipitation and sunshine duration are monthly sums. Sunshine is converted from seconds to hours. Weather is representative of the reference location.</p></details>`)}
        <div class="purchase-grid">
          ${panel('2026 actual vs. climatology','Climatology uses weather history through December 2025',`<div class="purchase-filters"><label>Comparison variable<select id="purchaseCompareVariable">${variableOptions()}</select></label><label class="purchase-check"><input id="purchasePartialWeather" type="checkbox"> Include partial December</label></div>${chart('purchaseWeatherCompare','Actual 2026 weather compared with historical same-month climatology')}<div id="purchaseWeatherLegend"></div><p class="purchase-note">January–November shown by default. December is incomplete and is excluded from full-month comparisons.</p>`)}
          ${panel('2027 weather assumptions','Twelve-month climatological inputs · not a weather forecast',table(['Month','Mean °C','Max °C','Humidity %','Apparent °C','Rain mm','Sun hours'],'purchaseWeatherAssumptions'))}
        </div>
        ${panel('Energy purchase seasonality','Daily-adjusted seasonal index · complete years 2021–2025',chart('purchaseSeasonalChart','Mean daily-adjusted seasonal index with one standard deviation error bars')+'<p class="purchase-note">1.0 = the typical daily purchase for that year. Bars show the mean across five complete years; error bars show one standard deviation. Month length is removed before calculating the index.</p>')}
      </div>
      <div id="purchase-performance" class="purchase-section" role="tabpanel" aria-labelledby="purchase-tab-performance" hidden>
        ${panel('Model performance','Expanding-window year-ahead validation · 2023–2025 · climatology scenario',table(['Model','MAE (MWh)','RMSE (MWh)','MAPE (%)'],'purchaseModelScores')+chart('purchaseErrorChart','Average validation mean absolute error by model')+'<p class="purchase-note">Log-SARIMAX is selected by lowest mean validation MAE. Log-Linear has a slightly lower MAPE. Scores are averages of the three annual evaluations, not 2027 forecast accuracy.</p>')}
        <div class="purchase-grid">
          ${panel('Validation by forecast year','Each year uses only earlier energy history and cutoff-based climatology',table(['Year','Model','MAE (MWh)','RMSE (MWh)','MAPE (%)'],'purchaseValidationRows'))}
          ${panel('2026 weather-scenario evaluation','Log-SARIMAX · January–November · 11 observed months',table(['Weather scenario','MAE (MWh)','RMSE (MWh)','MAPE (%)'],'purchaseScenarioRows')+'<p class="purchase-note">Actual-weather results use weather observed after the forecast origin and describe retrospective evaluation. They are separate from forecast-available climatology results.</p>')}
        </div>
        ${panel('Model configuration','Parameters and information cutoffs',`<div class="purchase-config"><div><h3>Log-SARIMAX</h3><p>Log monthly energy; order (0,1,1); seasonal order (1,1,0,12). Six weather inputs plus holiday count, Christmas period and days in month. Stationarity and invertibility constraints disabled; maximum 1,000 fitting iterations.</p></div><div><h3>Log-Linear</h3><p>Linear regression on log monthly energy, using elapsed monthly time and calendar-month indicators. Predictions are exponentiated back to MWh.</p></div><div><h3>Seasonal Naive</h3><p>Same month in the preceding year. Retained as the validation baseline.</p></div><div><h3>2027 information cutoff</h3><p>Energy and weather history through November 2026. Forecast December 2026 as a bridge, then select January–December 2027. Climatological weather uses same-month averages available at the cutoff.</p></div></div>`)}
      </div>
      <details class="study-context purchase-context"><summary>Sources, coverage and forecast calendar correction</summary><div class="purchase-context-body"><p>Energy purchased is measured in <strong>MWh</strong>. Utility peak demand, regional generation and bus schedules are measured in MW and describe different quantities.</p><p>Sources: <a href="${data.meta.notebookUrl}" target="_blank" rel="noopener">Colab notebook</a>, <a href="${data.meta.docUrl}" target="_blank" rel="noopener">dashboard specification</a>, supplied monthly purchase CSV and Open-Meteo Archive at San Miguel, Iloilo. Forecasts are a fixed reviewed snapshot; market refresh does not retrain them.</p><p id="purchaseCorrectionNote"></p><p>${esc(data.meta.intervalMethod)}</p></div></details>`;
  }
  function bind() {
    for(const id of ['purchaseModel','purchaseYear','purchaseScenario','purchaseSupplyYear','purchaseSupplyMonth','purchaseSupplier','purchaseSupplyUnit','purchaseWeatherVariable','purchaseWeatherYear','purchaseCompareVariable','purchasePartialWeather']) $(id).addEventListener('change',render);
    const tabs=[...document.querySelectorAll('.purchase-tabs [role=tab]')];
    tabs.forEach((tab,index)=>tab.addEventListener('keydown',event=>{
      let next = event.key==='ArrowRight' ? (index+1)%tabs.length : event.key==='ArrowLeft' ? (index+tabs.length-1)%tabs.length : event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
      if(next<0)return; event.preventDefault(); tabs[next].click(); tabs[next].focus();
    }));
    Object.assign(conceptDefinitions,{
      'ILECO I':'Iloilo I Electric Cooperative. Monthly purchased energy is shown in MWh, separately from Visayas regional market power.',
      'MAE':'Mean absolute error, in the same unit as the forecast target. Monthly energy purchase errors are measured in MWh.',
      'RMSE':'Root mean squared error, in MWh for monthly energy purchases. Larger errors receive greater weight.',
      'Climatology':'Historical same-calendar-month weather averages, calculated using observations available at the forecast cutoff.',
      'Seasonality':'The repeating calendar-month pattern in daily-adjusted energy purchases across complete historical years.'
    });
    Object.assign(headingDefinitions,{
      'Energy purchase outlook':'Monthly purchased electricity, in MWh, with observed history and separately labelled forecasts.',
      'Forecast model':'Select Log-SARIMAX, Log-Linear or both saved model snapshots. Browser controls do not retrain the models.',
      'Year':'Calendar year for monthly energy purchases, weather observations or forecast targets.',
      'Annual energy purchase summary':'Observed MWh summed by year. 2026 contains eleven reported months and is incomplete.',
      'Model performance':'Mean year-ahead monthly purchase forecast errors over the 2023, 2024 and 2025 validation years.'
    });
  }
  function render() {
    if(!$('purchaseModel'))return;
    for(const key of ['annual','weather','performance']){
      const selected=demandMode===key;
      $('purchase-'+key).hidden=!selected;
      const button=$('purchase-tab-'+key); button.classList.toggle('active',selected); button.setAttribute('aria-selected',String(selected)); button.tabIndex=selected?0:-1;
    }
    if(demandMode==='annual')renderActual();
    if(demandMode==='weather')renderWeather();
    if(demandMode==='performance')renderPerformance();
    if(activeView==='demand') $('export').textContent='Export '+(demandMode==='weather'?'weather CSV':demandMode==='performance'?'validation CSV':'forecast CSV');
    const correction=data.correction.models;
    $('purchaseCorrectionNote').textContent='Calendar correction: the notebook’s energy history stops in November 2026. The 2027 SARIMAX calculation now forecasts the December bridge before January–December 2027; Log-Linear also includes that elapsed month. The SARIMAX 2027 annual total changes from '+num(correction[SARIMA].originalAnnualMWh)+' to '+num(correction[SARIMA].correctedAnnualMWh)+' MWh. Saved validation results and earlier evaluations are retained. Original-model reproduction differs by at most '+num(correction[SARIMA].baselineMaximumDifferenceMWh,3)+' MWh per month in the recorded runtime.';
  }
  function line(id,series,settings={}) {
    drawAnalyticalSeries(id,series,{unit:'MWh',decimals:0,markers:true,largeText:true,...settings});
  }
  function renderActual() {
    const models=selectedModels(), primary=models[0], year=Number($('purchaseYear').value), scenario=$('purchaseScenario').value;
    const latest=data.history.at(-1), next=rowsFor(2026,primary,'climatology').at(-1), score=data.validation.find(r=>r.Model===primary);
    $('purchaseScenarioLabel').hidden=year!==2026;
    const card=(label,value,unit,note)=>`<div class="card"><div class="label">${label}</div><div class="value">${value} <small>${unit}</small></div><div class="foot">${note}</div></div>`;
    $('purchaseCards').innerHTML=card('Latest actual energy purchase',num(latest.mwh),'MWh',dateLabel(latest.date)+' · reported purchase')+card('Next month’s forecasted purchase',num(next.Forecast_MWh),'MWh','Dec 2026 · '+modelLabel(primary)+' · climatology')+card('2027 forecasted annual purchase',num(annualForecast(primary),0),'MWh',modelLabel(primary)+' · corrected calendar')+card('Selected model validation error',num(score.MAE),'MWh MAE',num(score['MAPE (%)'])+'% MAPE · mean 2023–2025');
    const actual=data.history.filter(r=>Number(r.date.slice(0,4))===year).map(r=>({x:Number(r.date.slice(5,7)),y:r.mwh}));
    // Explicit missing December point prevents the observed series continuing into forecasts.
    const series=[{name:'Actual',color:colors.Actual,data:Array.from({length:12},(_,i)=>actual.find(r=>r.x===i+1)||{x:i+1,y:null})}];
    const bands=[];
    for(const model of models){
      const rows=rowsFor(year,model,scenario), points=rows.map(r=>({x:Number(r.Date.slice(5,7)),y:r.Forecast_MWh,lower:r.Lower_95_MWh,upper:r.Upper_95_MWh}));
      series.push({name:modelLabel(model),color:colors[model],dashed:true,data:points});
      bands.push({color:colors[model],data:points});
    }
    line('purchaseForecastChart',series,{xmin:1,xmax:12,ticks:Array.from({length:12},(_,i)=>i+1),formatX:x=>MONTHS[x-1],formatTooltip:x=>MONTHS[x-1]+' '+year,bands});
    $('purchaseForecastLegend').innerHTML=legend(series)+'<span class="purchase-range-key">Shading: empirical monthly range</span>';
    $('purchaseChartCaption').textContent=year+' · '+(year===2027?'climatology forecast · corrected calendar':year===2026?(scenario==='actual'?'actual-weather evaluation · retrospective':'climatology forecast'):'year-ahead climatology validation');
    $('purchaseForecastNote').textContent=year===2026?'Actual purchases are available for January–November. December remains a forecast; actual weather for December is partial. '+(scenario==='actual'?'This scenario uses weather observed after the forecast origin.':'Climatology uses weather available through December 2025.'):year===2027?'January–December 2027 forecasts use the November 2026 information cutoff. No 2027 actual purchases are available.':'Each forecast uses energy observations through December of the preceding year.';
    const forecasts=models.map(model=>rowsFor(2027,model));
    $('purchaseForecastTable').innerHTML=`<div class="table-scroll"><table><thead><tr><th scope="col">Month</th>${models.map(m=>`<th scope="col">${modelLabel(m)} MWh</th><th scope="col">Lower range</th><th scope="col">Upper range</th>`).join('')}</tr></thead><tbody>${MONTHS.map((m,i)=>`<tr><th scope="row">${m}</th>${forecasts.map(rows=>`<td>${num(rows[i].Forecast_MWh)}</td><td>${num(rows[i].Lower_95_MWh)}</td><td>${num(rows[i].Upper_95_MWh)}</td>`).join('')}</tr>`).join('')}<tr class="purchase-total"><th scope="row">2027 total</th>${models.map(m=>`<td>${num(annualForecast(m))}</td><td>—</td><td>—</td>`).join('')}</tr></tbody></table></div>`;
    bars('purchaseAnnualChart',data.annualHistory.map(r=>({label:String(r.Year),value:r.Annual_Energy_Purchased_MWh,note:r.Months_Reported+' reported months',partial:r.Months_Reported<12})),{unit:'MWh'});
    $('purchaseAnnualRows').innerHTML=data.annualHistory.map(r=>`<tr><th scope="row">${r.Year}${r.Months_Reported<12?' YTD':''}</th><td>${num(r.Annual_Energy_Purchased_MWh)}</td><td>${r.Months_Reported}/12</td></tr>`).join('');
    renderSupply();
  }
  function renderSupply() {
    const year=$('purchaseSupplyYear').value, month=$('purchaseSupplyMonth').value, supplier=$('purchaseSupplier').value;
    const rows=data.history.filter(r=>(year==='all'||r.date.startsWith(year))&&(month==='all'||Number(r.date.slice(5,7))===Number(month)));
    const useShare=supplier!=='total'&&$('purchaseSupplyUnit').value==='share';
    $('purchaseSupplyUnit').disabled=supplier==='total';
    const points=rows.map((r,i)=>({x:i,y:supplier==='total'?r.mwh:!Number.isFinite(r.shares[supplier])?null:useShare?r.shares[supplier]:r.mwh*r.shares[supplier]/100}));
    const tickCount=Math.min(7,rows.length),ticks=Array.from({length:tickCount},(_,i)=>Math.round(i*(rows.length-1)/(tickCount-1||1)));
    line('purchaseHistoryChart',[{name:supplier==='total'?'Energy purchased':supplier,color:colors[SARIMA],data:points}],{unit:useShare?'%':'MWh',xmin:0,xmax:Math.max(1,rows.length-1),ticks,zero:!useShare && points.every(p=>p.y==null||p.y>=0),formatX:i=>rows[i]?dateLabel(rows[i].date):'',formatTooltip:i=>rows[i]?dateLabel(rows[i].date):''});
    const summary=supplySummary(rows);
    $('purchaseSupplyRows').innerHTML=summary.filter(r=>supplier==='total'||r.name===supplier).map(r=>`<tr><th scope="row">${esc(r.name)}</th><td>${num(r.mwh)}</td><td>${num(r.share)}${r.share==null?'':'%'}</td><td>${r.months}/${r.totalMonths}</td></tr>`).join('');
    $('purchaseSupplyCaption').textContent=rows.length?num(sum(rows.map(r=>r.mwh)))+' MWh purchased across '+rows.length+' reported months. '+(year==='2026'&&month==='all'?'January–November only.':''):'No reported purchase for this selection. December 2026 is unavailable.';
  }
  function renderWeather() {
    const variable=$('purchaseWeatherVariable').value,year=$('purchaseWeatherYear').value;
    const rows=data.weather.filter(r=>year==='all'||r.date.startsWith(year));
    const ticks=Array.from({length:Math.min(7,rows.length)},(_,i)=>Math.round(i*(rows.length-1)/(Math.min(7,rows.length)-1||1)));
    line('purchaseWeatherChart',[{name:variables[variable][0],color:colors[SARIMA],data:rows.map((r,i)=>({x:i,y:r[variable]}))}],{unit:variables[variable][1],decimals:1,xmin:0,xmax:rows.length-1,ticks,formatX:i=>rows[i]?dateLabel(rows[i].date):'',formatTooltip:i=>rows[i]?dateLabel(rows[i].date)+(rows[i].complete?'':' · partial: 19 days'):''});
    const compare=$('purchaseCompareVariable').value,partial=$('purchasePartialWeather').checked;
    const compared=data.weatherComparison2026.filter((_,i)=>partial||i<11);
    const series=[{name:'Actual'+(partial?' · Dec partial':''),color:colors.Actual,data:compared.map((r,i)=>({x:i+1,y:r[compare+'_Actual']}))},{name:'Climatology',color:colors[SARIMA],dashed:true,data:compared.map((r,i)=>({x:i+1,y:r[compare+'_Climatology']}))}];
    line('purchaseWeatherCompare',series,{unit:variables[compare][1],decimals:1,xmin:1,xmax:12,ticks:[1,3,5,7,9,11,12],formatX:i=>MONTHS[i-1]});
    $('purchaseWeatherLegend').innerHTML=legend(series);
    $('purchaseWeatherAssumptions').innerHTML=data.weatherAssumptions2027.map((r,i)=>`<tr><th scope="row">${MONTHS[i]}</th>${Object.keys(variables).map(v=>`<td>${num(r[v])}</td>`).join('')}</tr>`).join('');
    // Table order: temperature, max, humidity, apparent, precipitation, sunshine.
    bars('purchaseSeasonalChart',data.seasonality.map(r=>({label:r.Month_Name,value:r.Mean_Seasonal_Index,error:r.Seasonal_Index_Std,note:'5 complete years · standard deviation '+num(r.Seasonal_Index_Std,3)})),{unit:'index',decimals:2,baseline:1});
  }
  function renderPerformance() {
    $('purchaseModelScores').innerHTML=data.validation.map((r,i)=>`<tr class="${i===0?'purchase-selected':''}"><th scope="row">${modelLabel(r.Model)}${i===0?' <span class="purchase-best">Selected by MAE</span>':''}</th><td>${num(r.MAE)}</td><td>${num(r.RMSE)}</td><td>${num(r['MAPE (%)'])}</td></tr>`).join('');
    bars('purchaseErrorChart',data.validation.map(r=>({label:modelLabel(r.Model),value:r.MAE,note:'RMSE '+num(r.RMSE)+' MWh · MAPE '+num(r['MAPE (%)'])+'%',color:colors[r.Model]})),{unit:'MWh MAE'});
    $('purchaseValidationRows').innerHTML=data.validationByYear.filter(r=>r.Scenario==='climatology').sort((a,b)=>a['Forecast Year']-b['Forecast Year']||a.MAE-b.MAE).map(r=>`<tr><th scope="row">${r['Forecast Year']}</th><td>${modelLabel(r.Model)}</td><td>${num(r.MAE)}</td><td>${num(r.RMSE)}</td><td>${num(r['MAPE (%)'])}</td></tr>`).join('');
    $('purchaseScenarioRows').innerHTML=data.scenarioScores2026.map(r=>`<tr><th scope="row">${esc(r.Scenario)}</th><td>${num(r.MAE_MWh)}</td><td>${num(r.RMSE_MWh)}</td><td>${num(r['MAPE (%)'])}</td></tr>`).join('');
  }
  function bars(id,items,settings={}) {
    const {c,w,h,el}=canvas(id),L=88,R=20,T=34,B=56,pw=w-L-R,ph=h-T-B;
    const upper=Math.max(...items.map(r=>r.value+(r.error||0)),settings.baseline||0)*1.18||1;
    const low=Math.min(0,...items.map(r=>r.value-(r.error||0)))*1.15;
    const y=v=>T+(upper-v)/(upper-low)*ph,step=pw/items.length;
    c.font='18px Segoe UI, Arial'; c.fillStyle=chartColor('#43516a'); c.textAlign='left'; c.fillText(settings.unit||'MWh',L,14);
    for(let i=0;i<=4;i++){const value=upper-(upper-low)*i/4,yy=y(value);c.strokeStyle=chartColor('#e8ecf2');c.beginPath();c.moveTo(L,yy);c.lineTo(w-R,yy);c.stroke();c.fillStyle=chartColor('#43516a');c.textAlign='right';c.fillText(num(value,settings.decimals||0),L-8,yy+4);}
    if(settings.baseline!=null){c.strokeStyle='#8b8290';c.setLineDash([4,4]);c.beginPath();c.moveTo(L,y(settings.baseline));c.lineTo(w-R,y(settings.baseline));c.stroke();c.setLineDash([]);}
    items.forEach((r,i)=>{const x=L+step*(i+.5),width=step*.6;c.fillStyle=r.partial?'#9baebe':r.color||colors[SARIMA];c.fillRect(x-width/2,Math.min(y(0),y(r.value)),width,Math.abs(y(0)-y(r.value)));if(r.error){c.strokeStyle=colors.Actual;c.beginPath();c.moveTo(x,y(r.value-r.error));c.lineTo(x,y(r.value+r.error));c.moveTo(x-4,y(r.value-r.error));c.lineTo(x+4,y(r.value-r.error));c.moveTo(x-4,y(r.value+r.error));c.lineTo(x+4,y(r.value+r.error));c.stroke();}c.fillStyle=chartColor('#43516a');c.textAlign='center';if(items.length<=3||w>650||i%2===0)c.fillText(w<500?({'Log-SARIMAX':'Weather','Log-Linear':'Trend','Seasonal Naive':'Naive'}[r.label]||r.label):r.label,x,h-24);if(r.partial)c.fillText('11 months',x,h-5);});
    installChartInspector(el,{count:items.length,index:px=>px<L||px>w-R?-1:Math.min(items.length-1,Math.floor((px-L)/step)),x:i=>L+step*(i+.5),content:i=>'<strong>'+esc(items[i].label)+'</strong><div>'+num(items[i].value,settings.decimals||2)+' '+esc(settings.unit||'MWh')+'</div><div>'+esc(items[i].note||'')+'</div>'});
  }
  function exportCsv() {
    let rows,filename;
    if(demandMode==='weather'){
      rows=[['Date',...Object.keys(variables),'Observed_days','Complete_month'],...data.weather.map(r=>[r.date,...Object.keys(variables).map(v=>r[v]),r.observedDays,r.complete])];filename='ILECO_I_monthly_weather.csv';
    }else if(demandMode==='performance'){
      rows=[['Scenario','Forecast_year','Model','MAE_MWh','RMSE_MWh','MAPE_percent'],...data.validationByYear.map(r=>[r.Scenario,r['Forecast Year'],r.Model,r.MAE,r.RMSE,r['MAPE (%)']])];filename='ILECO_I_model_validation.csv';
    }else{
      rows=[['Date','Series','Model','Scenario','Energy_MWh','Lower_empirical_MWh','Upper_empirical_MWh','Training_cutoff','Calendar_corrected'],...data.history.map(r=>[r.date,'Actual','','',r.mwh,'','','',false])];
      for(const model of selectedModels())for(const year of [2024,2025,2026,2027])for(const r of rowsFor(year,model,year===2026?$('purchaseScenario').value:'climatology'))rows.push([r.Date,'Forecast',model,r.Scenario,r.Forecast_MWh,r.Lower_95_MWh,r.Upper_95_MWh,year===2027?'2026-11-01':(year-1)+'-12-01',year===2027]);
      filename='ILECO_I_monthly_energy_forecasts.csv';
    }
    const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
    const blob=new Blob(['\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return {markup,bind,render,exportCsv,rowsFor,annualForecast,supplySummary};
})();
