"""Adapt the reviewed standalone study to the site's native routed workspace.

The checked-in source snapshot is frozen; Sheets sync does not recompute research.
Use --source only when deliberately replacing that reviewed study snapshot.
"""
import argparse, hashlib, json, re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--source',type=Path)
args=parser.parse_args()
source_path=ROOT/'data/market-study-source.html'
if args.source:
    source=args.source.read_text(encoding='utf8')
    # The working Google Doc is not a public site source.
    source=re.sub(r'<li><a href="https://docs.google.com/document/[^>]*>Full working report and figures</a></li>','',source)
    source_path.write_text(source,encoding='utf8')
source=source_path.read_text(encoding='utf8')
data=json.loads(re.search(r'<script id="story-data" type="application/json">(.*?)</script>',source,re.S).group(1))
assert len(data['hourly'])==2160 and len(data['extensions']['days'])==90
main=re.search(r'<main>(.*?)</main>',source,re.S).group(1)
methods=re.search(r'(<details id="evidence".*?</details>)\s*<script id="story-data"',source,re.S).group(1)
actions='''<div class="study-toolbar"><span>Historical study: 23 August–20 November 2026</span><div><button id="notes">Study methods</button><button id="print-top">Print study</button></div></div>
<nav class="study-contents" aria-label="Market Study contents"><a href="#history">90-day evidence</a><a href="#peak-times">Peak timing</a><a href="#case-days">Example days</a><a href="#reports">Market reports</a><a href="#weather">Weather check</a><a href="#ending">Conclusion</a></nav>'''
guide='''<p class="study-primer">Generation is power produced across the Visayas. The node price is the wholesale price at one selected Sta. Barbara market location. This study compares <strong>when their daily peaks occur</strong>.</p>
<details class="study-glossary"><summary>A quick guide to the terms</summary><dl><dt>Market node</dt><dd>An electrical connection represented by a WESM resource code. It is not automatically an ILECO I settlement point.</dd><dt>Generation (MW)</dt><dd>Reported regional power production. MW measures power, not total energy over a day.</dd><dt>Node price (PHP/kWh)</dt><dd>The wholesale price at the selected connection, rather than a retail bill rate.</dd><dt>Peak gap</dt><dd>The number of hours between the generation maximum and the price maximum on the same trading day.</dd><dt>Market requirement</dt><dd>The regional requirement reported by the market. It is not ILECO I's metered consumption.</dd><dt>Correlation</dt><dd>How closely paired observations move together. It does not measure forecast accuracy or prove causation.</dd><dt>Calendar adjustment</dt><dd>Removing typical hour and weekday patterns before comparing the remaining variation.</dd><dt>ERA5 temperature</dt><dd>A historical weather estimate combining models and observations, rather than a local weather-station reading.</dd></dl></details>'''
main=main.replace('<p class="intro">',guide+'<p class="intro">',1)
main=main.replace('Generation maxima occurred','Generation peaks occurred').replace('price maxima between','price peaks between').replace('paired daily maxima','paired daily peaks')
main=main.replace('The small gap is not a measure of reliability, affordability or forecast accuracy.', 'A small gap does not measure reliability, affordability or forecast accuracy.')
main=main.replace('No dashboard or Google Doc changes.', 'Frozen historical analysis; the Market filters do not change this study.')
markup='<div class="ms-story">'+actions+main+methods+'</div>'
ids=set(re.findall(r'\bid="([^"]+)"',markup))
markup=re.sub(r'\bid="([^"]+)"',lambda m:'id="ms-'+m.group(1)+'"',markup)
markup=re.sub(r'href="#([^"]+)"',lambda m:'href="#ms-'+m.group(1)+'"' if m.group(1) in ids else m.group(0),markup)
markup=re.sub(r'aria-labelledby="([^"]+)"',lambda m:'aria-labelledby="ms-'+m.group(1)+'"' if m.group(1) in ids else m.group(0),markup)
script=re.findall(r'<script(?: [^>]*)?>(.*?)</script>',source,re.S)[-1]
script=script.replace("'use strict';",'',1)
script=script.replace("JSON.parse(document.getElementById('story-data').textContent)",'window.MARKET_STUDY_DATA')
script=script.replace('document.getElementById(id)',"root.querySelector('#ms-'+id)")
script=script.replace('document.querySelectorAll(', 'root.querySelectorAll(')
script=script.replace('window.print()', 'window.print()')
for old,new in {'#123442':'#172d46','#195775':'#16476b','#ba5b0b':'#a95510','#ba5b0b':'#a95510'}.items():
    script=script.replace(old,new)
data['_study']={'node':'08STBAR_SS1','start':'2026-08-23','end':'2026-11-20','completeDays':89,
 'completeHours':2159,'sourceHtmlSha256':hashlib.sha256(source.encode()).hexdigest(),
 'description':'Reviewed frozen study; not recomputed by live market filters or hourly sync.'}
(ROOT/'market-study-data.js').write_text('/* Reviewed frozen Market Study data. */\nwindow.MARKET_STUDY_DATA='+json.dumps(data,separators=(',',':'),ensure_ascii=False)+';\n',encoding='utf8')
module='''/* Native Market Study. Its data and calculations are isolated from live filters. */
window.MarketStudy=(()=>{
let ready=false;
const markup=()=>'''+json.dumps(markup,ensure_ascii=False)+''';
function bind(){
 if(ready)return;
 const root=document.getElementById('studyView');
 if(!root||!window.MARKET_STUDY_DATA)throw Error('Market Study assets are missing');
 ready=true;
 root.addEventListener('click',event=>{const a=event.target.closest('a[href^="#ms-"]');if(!a)return;event.preventDefault();root.querySelector(a.getAttribute('href'))?.scrollIntoView({behavior:'smooth',block:'start'});});
'''+script+'''
 // Each figure scrolls inside its own frame on small screens.
 root.querySelectorAll('.case-figure svg,.weather-figures svg').forEach(svg=>{const frame=document.createElement('div');frame.className='study-figure-scroll';svg.before(frame);frame.append(svg);});
}
return {markup,bind};
})();
'''
(ROOT/'market-study.js').write_text(module,encoding='utf8')
print('Market Study generated:',len(markup),'markup characters;',len(data['hourly']),'hour slots; source',data['_study']['sourceHtmlSha256'][:12])
