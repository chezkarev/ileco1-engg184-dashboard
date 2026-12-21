/* Run after serving this repository locally. Requires Playwright on NODE_PATH. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.STUDY_TEST_URL||'http://127.0.0.1:8771/';
const output=process.env.STUDY_SCREENSHOTS;
(async()=>{const b=await chromium.launch({channel:'msedge',headless:true});try{
const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.goto(base+'#study');await p.waitForSelector('#studyView:not([hidden]) #ms-history-chart svg',{timeout:30000});
assert.equal(await p.locator('nav [data-view=market] + [data-view=study]').count(),1);
assert.equal(await p.locator('nav [data-view=study]').getAttribute('aria-current'),'page');
assert.equal(await p.locator('.connection').isVisible(),false);assert.equal(await p.locator('#marketFilters').isVisible(),false);assert.equal(await p.locator('#refresh').isVisible(),false);
assert.equal(await p.locator('#studyView .source-excerpt:visible').count(),4);
assert.equal(await p.locator('#ms-peak-time-chart circle').count(),178);
assert.equal(await p.locator('#studyView .case-figure').count(),3);
assert.equal(await p.locator('#ms-weather-gap-chart circle').count(),89);
for(const [key,n] of [['b1',30],['b2',29],['b3',30],['all',89]]){await p.locator('#studyView [data-period='+key+']').click();assert.equal(await p.locator('#studyView .market-gap-point').count(),n);}
await p.locator('#studyView .study-glossary summary').click();assert.equal(await p.locator('#studyView .study-glossary dd:visible').count(),8);
await p.locator('#ms-notes').click();assert.equal(await p.locator('#ms-evidence').evaluate(e=>e.open),true);
await p.locator('#ms-evidence').evaluate(e=>e.open=false);
await p.locator('#studyView .study-contents a[href="#ms-case-days"]').click();assert.ok(p.url().endsWith('#study'));
await p.locator('#studyView .study-glossary').evaluate(e=>e.open=false);
await p.evaluate(()=>window.scrollTo(0,0));if(output)await p.screenshot({path:output+'/market-study-native.png'});
const rail=await p.locator('.rail').evaluate(e=>({width:e.getBoundingClientRect().width,color:getComputedStyle(e).backgroundColor}));
for(const route of ['market','dashboard','map','demand','sources','project','study']){
 await p.locator('nav [data-view='+route+']').click();await p.waitForTimeout(100);
 const next=await p.locator('.rail').evaluate(e=>({width:e.getBoundingClientRect().width,color:getComputedStyle(e).backgroundColor}));assert.deepEqual(next,rail);
 assert.equal(await p.locator('#'+route+'View').isVisible(),true);
}
await p.locator('nav [data-view=market]').click();
await p.locator('#node').selectOption('08STBAR_SS3');await p.locator('#resolution [data-resolution=day]').click();await p.locator('[data-days="7"]').click();
const selected=await p.locator('#node').inputValue();await p.locator('nav [data-view=study]').click();await p.locator('nav [data-view=market]').click();assert.equal(await p.locator('#node').inputValue(),selected);
const downloadPromise=p.waitForEvent('download');await p.locator('#export').click();const download=await downloadPromise;assert.ok(download.suggestedFilename().endsWith('.csv'));
await p.locator('nav [data-view=study]').click();await p.locator('#ms-peak-times').scrollIntoViewIfNeeded();if(output)await p.screenshot({path:output+'/market-study-native-peaks.png'});
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>window.scrollTo(0,0));if(output)await p.screenshot({path:output+'/market-study-native-mobile.png'});
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.equal(await p.locator('#studyView .event-scroll').evaluate(e=>e.scrollWidth>e.clientWidth),true);
await p.locator('#studyView .study-contents a[href="#ms-weather"]').click();assert.ok(p.url().endsWith('#study'));await p.waitForTimeout(600);if(output)await p.screenshot({path:output+'/market-study-native-weather-mobile.png'});
assert.deepEqual(errors,[]);
console.log('Passed: native deep link and navigation, fixed rail, frozen-study controls, four periods, source excerpts, glossary, methods, internal reading links, market-filter retention, CSV export and mobile chart scrolling.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
