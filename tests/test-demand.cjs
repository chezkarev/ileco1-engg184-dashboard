/* Checks the published monthly snapshot and user-facing data calculations. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const fields={purchaseModel:{value:'Log-SARIMA Weather'},purchaseScenario:{value:'climatology'}};
let blob,download;
class CapturedBlob extends Blob {constructor(parts,options){super(parts,options);blob=this;}}
const context=vm.createContext({window:{},console,Blob:CapturedBlob,Number,Date,
  document:{getElementById:id=>fields[id],createElement:()=>({click(){download=this.download;}})},
  URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout:fn=>fn()});
vm.runInContext('const $=id=>document.getElementById(id);let demandMode="annual",activeView="demand";',context);
for(const file of ['demand-data.js','demand.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context);
const evaluate=code=>vm.runInContext(code,context);
const data=context.window.ILECO_DEMAND_DATA;
assert.equal(data.history.length,71);
assert.equal(data.history[0].date,'2021-01-01');
assert.equal(data.history.at(-1).date,'2026-11-01');
assert.equal(data.history.at(-1).mwh,42168.69815);
assert.ok(!data.history.some(r=>r.date==='2026-12-01'));
for(const annual of data.annualHistory){
  const months=data.history.filter(r=>r.date.startsWith(String(annual.Year)));
  assert.equal(months.length,annual.Months_Reported);
  assert.ok(Math.abs(months.reduce((s,r)=>s+r.mwh,0)-annual.Annual_Energy_Purchased_MWh)<.006);
}
assert.equal(data.weather.length,72);
assert.equal(data.weather.at(-1).observedDays,19);
assert.equal(data.weather.at(-1).complete,false);
assert.ok(data.seasonality.every(r=>r.Years_Represented===5));
assert.equal(data.validation[0].Model,'Log-SARIMA Weather');
assert.equal(data.validation[0].MAE,1878.56);
assert.equal(data.scenarioScores2026[0].MAE_MWh,1111.37);
assert.equal(evaluate("MonthlyDemand.rowsFor(2026,'Log-SARIMA Weather','climatology').at(-1).Forecast_MWh"),42029.99);
assert.equal(evaluate("MonthlyDemand.rowsFor(2026,'Log-SARIMA Weather','actual').at(-1).Forecast_MWh"),41743.53);
assert.equal(data.correction.bridgeMonth,'2026-12-01');
assert.equal(data.correction.converged,true);
for(const model of ['Log-SARIMA Weather','Log-Linear Trend']){
  const rows=data.forecasts.filter(r=>r.Year===2027&&r.Model===model);
  assert.equal(rows.length,12);
  assert.deepEqual(Array.from(rows,r=>r.Date),Array.from({length:12},(_,i)=>`2027-${String(i+1).padStart(2,'0')}-01`));
  assert.ok(rows.every(r=>r.Actual_MWh===null&&r.Lower_95_MWh<r.Forecast_MWh&&r.Upper_95_MWh>r.Forecast_MWh));
  const total=rows.reduce((s,r)=>s+r.Forecast_MWh,0);
  assert.ok(Math.abs(total-data.correction.models[model].correctedAnnualMWh)<.00002);
}
// Supplier amounts retain signed source shares and never substitute zero for an unknown.
context.supplyFixture=[{mwh:100,shares:{WESM:-6.12}},{mwh:300,shares:{WESM:null}}];
const result=evaluate('MonthlyDemand.supplySummary(supplyFixture).find(r=>r.name==="WESM")');
assert.equal(result.mwh,-6.12);assert.equal(result.share,-1.53);assert.equal(result.months,1);assert.equal(result.totalMonths,2);
assert.equal(evaluate('MonthlyDemand.supplySummary(supplyFixture).find(r=>r.name==="Sual Power Inc.").mwh'),null);
assert.ok(evaluate('MonthlyDemand.markup()').includes('Model Performance &amp; Configuration'));
(async()=>{
  evaluate('MonthlyDemand.exportCsv()');
  let text=await blob.text();assert.equal(text.trim().split(/\r?\n/).length,120);assert.equal(download,'ILECO_I_monthly_energy_forecasts.csv');assert.ok(text.includes('Calendar_corrected'));
  fields.purchaseModel.value='both';evaluate('MonthlyDemand.exportCsv()');text=await blob.text();assert.equal(text.trim().split(/\r?\n/).length,168);
  evaluate('demandMode="weather";MonthlyDemand.exportCsv()');text=await blob.text();assert.equal(text.trim().split(/\r?\n/).length,73);assert.ok(text.includes('Observed_days'));
  evaluate('demandMode="performance";MonthlyDemand.exportCsv()');text=await blob.text();assert.equal(text.trim().split(/\r?\n/).length,19);assert.ok(text.includes('climatology'));
  console.log('Passed: monthly observations, partial periods, corrected forecast calendar, interval bounds, supplier signs and missing values, scenario separation and all CSV exports.');
})().catch(error=>{console.error(error);process.exitCode=1;});
