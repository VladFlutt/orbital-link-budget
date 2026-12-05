import './style.css';
import { calculate, defaultState, presets, rainSweep, validate } from './engine.js';
import { languages, t, tr, hints } from './i18n.js';
import { lessons, terms } from './content.js';

const root = document.querySelector('#app');
const storage = { get(key) { try { return localStorage.getItem(key); } catch { return null; } }, set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } } };
let lang = storage.get('orbital-language') || 'ru';
if (!languages.includes(lang)) lang = 'ru';
let state = structuredClone(defaultState);
try { const stored = JSON.parse(storage.get('orbital-scenario')); if (stored && !validate(stored).length) state = stored; } catch { /* Invalid persisted data is ignored. */ }
let active = 0;
let scenario = 'custom';
let page = ['calculator', 'learn', 'glossary', 'privacy'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'calculator';
let category = 'all';
let query = '';
let probeRain = 3;
let deferredInstall;
let offlineState = 'offlineLoading';
const $ = key => t(key, lang);
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, digits = 2) => Number.isFinite(n) ? new Intl.NumberFormat(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n) : '—';
const icons = {
  satellite: '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="m25 24 15 15M35 14l15 15-12 12-15-15zM12 37l15 15-9 9L3 46zM43 4l16 16-8 8-16-16z" stroke="currentColor" stroke-width="2"/><path d="M31 39c-7 0-12-5-12-12M37 45c-13 0-24-11-24-24M25 47l-7 10M32 22l9-9" stroke="currentColor" stroke-width="2"/></svg>',
  dish: '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M12 15c-3 17 10 30 27 27L12 15Z" stroke="currentColor" stroke-width="2"/><path d="m25 29 20-20M39 10h7v7M23 41l-4 16M30 43l9 14M12 58h34M42 25c7 0 12 5 12 12" stroke="currentColor" stroke-width="2"/></svg>',
  download: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v10m-4-4 4 4 4-4M3 13v4h14v-4" stroke="currentColor" stroke-width="1.5"/></svg>',
};
function notify(message) { const el = document.querySelector('#toast'); el.textContent = message; el.hidden = false; clearTimeout(notify.timer); notify.timer = setTimeout(() => { el.hidden = true; }, 5000); }
function persist() { if (!storage.set('orbital-scenario', JSON.stringify(state))) notify($('storageError')); }
function field(key, unit = '', global = false) {
  const value = (global ? state : state.segments[active])[key];
  const id = `input-${key}`;
  const hint = hints[key] ? tr(hints[key], lang) : '';
  return `<div class="field" data-field="${key}"><label for="${id}">${$(key)}${hint ? `<span class="help" tabindex="0" role="note" aria-label="${escape(hint)}">?<span class="tooltip">${hint}</span></span>` : ''}</label><div class="input-wrap"><input id="${id}" name="${key}" type="number" step="any" value="${Number.isFinite(value) ? value : ''}" data-global="${global}" aria-describedby="error-${key}" inputmode="decimal"><span>${unit}</span></div><small class="error" id="error-${key}"></small></div>`;
}
function selectField(key, options, global = false) {
  const value = (global ? state : state.segments[active])[key];
  return `<div class="field"><label for="input-${key}">${$(key)}</label><select id="input-${key}" name="${key}" data-global="${global}">${options.map(([v, label]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${label}</option>`).join('')}</select><small class="error" id="error-${key}"></small></div>`;
}
function header() {
  return `<a class="skip" href="#main">${$('calculator')}</a><header><a class="brand" href="#calculator" aria-label="Orbital"><span class="brand-mark">${icons.satellite}</span><span>orbital<span class="brand-sub">LINK BUDGET</span></span></a><nav aria-label="Navigation">${['calculator', 'learn', 'glossary'].map(p => `<a href="#${p}" ${page === p ? 'aria-current="page"' : ''}>${$(p)}</a>`).join('')}</nav><div class="header-actions"><select id="language" aria-label="Language"><option value="ru" ${lang === 'ru' ? 'selected' : ''}>RU</option><option value="en" ${lang === 'en' ? 'selected' : ''}>EN</option><option value="el" ${lang === 'el' ? 'selected' : ''}>EL</option></select><button class="install secondary" id="install">${icons.download}${$('install')}</button></div></header>`;
}
function schematic() {
  return `<section class="schematic" aria-label="${$('path')}"><div class="schematic-top"><span class="eyebrow">${$('live')}</span><span class="signal-label">${state.mode === 'single' ? 'SAT → GROUND' : 'GROUND → SAT → GROUND'}</span></div><div class="link-diagram"><button class="endpoint" data-focus="powerW">${icons.satellite}<strong>${$('transmitter')}</strong><span id="diagram-eirp">EIRP —</span></button><div class="beam"><div class="beam-line"><span class="pulse"></span></div><span class="path-distance" id="diagram-range"></span><span class="path-loss" id="diagram-fspl"></span></div><button class="endpoint" data-focus="rxGainDbi">${icons.dish}<strong>${$('receiver')}</strong><span id="diagram-gt">G/T —</span></button></div><div class="schematic-bottom"><span id="diagram-frequency"></span><span>λ = c / f</span><span id="diagram-rain"></span></div></section>`;
}
function calculator() {
  const s = state.segments[active];
  return `<div class="hero"><div><p class="eyebrow blue">${$('tagline')}</p><h1>${$('title')}</h1><p>${$('intro')}</p></div><span class="version">ENGINE v1.0<br>ITU-R P.525 / P.838</span></div><section class="toolbar" aria-label="${$('scenario')}"><div class="scenario"><label for="preset">${$('scenario')}</label><select id="preset"><option value="custom">${$('custom')}</option>${Object.keys(presets).map(p => `<option value="${p}" ${scenario === p ? 'selected' : ''}>${$(p)}</option>`).join('')}</select></div><div class="file-actions"><button class="secondary" id="open">${$('open')}</button><button class="secondary" id="save">${icons.download}${$('save')}</button><button class="secondary" id="csv">CSV</button><input id="file" type="file" accept="application/json,.json" hidden></div></section><div class="workspace"><div class="editor"><div class="mode-switch" role="group" aria-label="Mode"><button data-mode="single" aria-pressed="${state.mode === 'single'}">${$('single')}</button><button data-mode="relay" aria-pressed="${state.mode === 'relay'}">${$('relay')}</button></div>${state.mode === 'relay' ? `<div class="segments" role="group" aria-label="Segment"><button data-segment="0" aria-pressed="${active === 0}">${$('downlink')}</button><button data-segment="1" aria-pressed="${active === 1}">${$('uplink')}</button></div>` : ''}${schematic()}<form id="parameters" novalidate><section class="panel"><div class="section-heading"><span class="section-icon">TX</span><h2>${$('transmitter')}</h2></div><div class="fields three">${field('frequencyGHz','GHz')}${field('powerW','W')}${field('txGainDbi','dBi')}${field('distanceKm','km')}${field('txLossDb','dB')}</div></section><section class="panel"><div class="section-heading"><span class="section-icon">ATM</span><h2>${$('path')}</h2></div><div class="fields three">${selectField('rainMode', [['manual',$('manual')],['model',$('model')]])}${s.rainMode === 'manual' ? field('rainDb','dB') : `${field('rainRate','mm/h')}${field('rainLengthKm','km')}${field('elevationDeg','°')}${field('tiltDeg','°')}`}${field('rainTempK','K')}</div>${s.rainMode === 'model' ? `<p class="note">A = kRᵅL<sub>eff</sub> · ${$('sensitivityHint')}</p>` : ''}</section><section class="panel"><div class="section-heading"><span class="section-icon">RX</span><h2>${$('receiver')}</h2></div><div class="fields three">${selectField('rxGainMode',[['gain',$('gain')],['dish',$('dish')]])}${s.rxGainMode === 'gain' ? field('rxGainDbi','dBi') : `${field('diameterM','m')}${field('efficiency','0–1')}`}${field('skyTempK','K')}${field('lnaTempK','K')}</div><details class="advanced"><summary>${$('advanced')}</summary><div class="fields three">${field('feederLossDb','dB')}${field('feederTempK','K')}${field('gasLossDb','dB')}${field('pointingLossDb','dB')}${field('polarizationLossDb','dB')}${field('otherLossDb','dB')}</div></details></section><section class="panel"><div class="section-heading"><span class="section-icon">RF</span><h2>${$('waveform')}</h2></div><div class="fields three">${field('bitRateMbps','Mbit/s',true)}${selectField('modulation',[[2,'BPSK · 2'],[4,'QPSK · 4'],[8,'8PSK · 8'],[16,'16QAM · 16'],[32,'32QAM · 32'],[64,'64QAM · 64'],[128,'128QAM · 128'],[256,'256QAM · 256']],true)}${field('codeRate','0–1',true)}${field('rolloff','0–1',true)}${field('noiseBandwidthMHz','MHz',true)}${field('requiredEbN0Db','dB',true)}${field('implementationLossDb','dB',true)}</div></section></form></div><aside class="results-column" aria-label="${$('results')}"><div id="results"></div></aside></div><section class="panel sensitivity"><div><p class="eyebrow blue">FADE LAB</p><h2>${$('sensitivity')}</h2><p>${$('sensitivityHint')}</p><label for="probe">${$('selectedRain')} <strong id="probe-value">3 dB</strong></label><input id="probe" type="range" min="0" max="20" step="0.5" value="${probeRain}"><div class="probe-bottom"><span id="probe-margin"></span><button id="apply-rain" class="primary">${$('applyRain')}</button></div></div><div id="sweep"></div></section>${assumptions()}`;
}
function metric(label, value, unit, cls = '') { return `<div class="metric ${cls}"><span>${label}</span><strong>${fmt(value)} <small>${unit}</small></strong></div>`; }
function assumptions() { return `<details class="panel assumptions"><summary>${$('assumptions')}</summary><p>${$('modelLimits')}</p><p><a href="https://www.itu.int/rec/R-REC-P.525/en" target="_blank" rel="noopener">ITU-R P.525</a> · <a href="https://www.itu.int/rec/R-REC-P.838/en" target="_blank" rel="noopener">ITU-R P.838-3</a> · <a href="https://www.itu.int/rec/R-REC-P.618/en" target="_blank" rel="noopener">ITU-R P.618</a></p></details>`; }
function updateResults() {
  const r = calculate(state);
  document.querySelector('#mobile-result').textContent = r.errors.length ? $('invalid') : `${$('margin')}: ${fmt(r.marginDb,1)} dB · ${$('results')}`;
  document.querySelectorAll('.error').forEach(el => { el.textContent = ''; });
  document.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  document.querySelector('#csv').disabled = !!r.errors.length;
  document.querySelector('#save').disabled = !!r.errors.length;
  document.querySelector('#probe').disabled = !!r.errors.length;
  document.querySelector('#apply-rain').disabled = !!r.errors.length;
  if (r.errors.length) {
    for (const e of r.errors) {
      const key = e.path.split('.').at(-1);
      const input = document.querySelector(`#input-${key}`);
      if (input) { input.setAttribute('aria-invalid', 'true'); document.querySelector(`#error-${key}`).textContent = `${$('rangeError')}: ${e.min ?? '—'} … ${e.max ?? '—'}`; }
    }
    document.querySelector('#results').innerHTML = `<section class="result-card invalid"><h2>${$('invalid')}</h2><strong>—</strong></section>`;
    document.querySelectorAll('#diagram-eirp,#diagram-range,#diagram-fspl,#diagram-gt,#diagram-frequency,#diagram-rain,#probe-margin').forEach(el => { el.textContent = '—'; });
    document.querySelector('#sweep').innerHTML = '';
    return;
  }
  const s = r.segments[active];
  const input = state.segments[active];
  document.querySelector('#diagram-eirp').textContent = `EIRP ${fmt(s.eirpDbw,1)} dBW`;
  document.querySelector('#diagram-gt').textContent = `G/T ${fmt(s.gtDbK,1)} dB/K`;
  document.querySelector('#diagram-range').textContent = `${fmt(input.distanceKm,0)} km`;
  document.querySelector('#diagram-fspl').textContent = `FSPL ${fmt(s.fsplDb,1)} dB`;
  document.querySelector('#diagram-frequency').textContent = `${fmt(input.frequencyGHz,3)} GHz`;
  document.querySelector('#diagram-rain').textContent = `${$('rainDb')} ${fmt(s.rainDb,1)} dB`;
  document.querySelector('#results').innerHTML = `<section class="result-card ${r.marginDb >= 0 ? 'positive' : 'negative'}"><div class="eyebrow">${$('margin')}</div><div class="margin-number" data-testid="margin">${r.marginDb > 0 ? '+' : ''}${fmt(r.marginDb,1)}<small>dB</small></div><div class="result-status">${r.marginDb >= 0 ? '✓' : '!'} ${r.marginDb >= 0 ? $('pass') : $('fail')}</div><div class="criterion">${fmt(r.ebn0Db,1)} − ${fmt(state.requiredEbN0Db,1)} − ${fmt(state.implementationLossDb,1)}</div></section><section class="panel result-metrics"><h2>${$('results')} ${state.mode === 'relay' ? '· Σ' : ''}</h2>${metric('C/N₀',r.cn0DbHz,'dBHz')}${metric('Eb/N₀',r.ebn0Db,'dB')}${metric('Es/N₀',r.esn0Db,'dB')}${metric('C/N',r.cnDb,'dB')}<hr>${metric($('bandwidth'),r.bandwidthMHz,'MHz')}${metric($('symbolRate'),r.symbolRateMbaud,'Mbaud')}${metric($('efficiencyResult'),r.spectralEfficiency,'bit/s/Hz')}<details><summary>${$('detail')}</summary>${metric($('shannon'),r.shannonMbps,'Mbit/s')}${metric($('maxRate'),r.maxBitRateMbps,'Mbit/s')}${metric('G/T',s.gtDbK,'dB/K')}${metric($('temp'),s.systemTempK,'K')}${metric($('antennaTemp'),s.antennaTempK,'K')}${metric($('received'),s.receivedDbm,'dBm')}${metric('PFD',s.pfdDbwm2,'dBW/m²')}${state.mode === 'relay' ? r.segments.map((seg,i) => metric(`${$(i === 0 ? 'downlink' : 'uplink')} C/N₀`,seg.cn0DbHz,'dBHz')).join('') : ''}</details></section><section class="panel budget"><h2>${$('budget')}</h2>${budgetBar('EIRP', s.eirpDbw, 'blue')}${budgetBar('FSPL', -s.fsplDb, 'gray')}${budgetBar($('rainDb'), -s.rainDb, 'orange')}${budgetBar('RX gain', s.rxGainDbi, 'blue')}${budgetBar('Other path losses', -(s.excessLossDb - s.rainDb), 'gray')}<div class="budget-total">Pr <strong>${fmt(s.receivedDbw,1)} dBW</strong></div></section>${r.warnings.map(w=>`<div class="warning" role="note">${$({bandwidth:'warningBandwidth',shannon:'warningShannon',relay:'warningRelay'}[w])}</div>`).join('')}`;
  updateSweep();
}
function budgetBar(label, value, color) { return `<div class="budget-row"><div><span>${label === 'RX gain' ? $('rxGainDbi') : label === 'Other path losses' ? $('otherLossDb') : label}</span><strong>${value > 0 ? '+' : ''}${fmt(value,1)}</strong></div><div class="budget-track"><i class="${color}" style="width:${Math.max(1,Math.min(100,Math.abs(value)/220*100))}%"></i></div></div>`; }
function updateSweep() {
  if (validate(state).length) return;
  const points = rainSweep(state, active);
  const min = Math.floor(Math.min(-2,...points.map(p=>p.margin))/5)*5;
  const max = Math.ceil(Math.max(2,...points.map(p=>p.margin))/5)*5;
  const x = n => 56 + n / 20 * 450;
  const y = n => 190 - (n-min)/(max-min)*160;
  const probe = points.find(p=>p.rain === Number(probeRain));
  document.querySelector('#probe-value').textContent = `${fmt(Number(probeRain),1)} dB`;
  document.querySelector('#probe-margin').textContent = `${$('margin')}: ${fmt(probe.margin,1)} dB`;
  document.querySelector('#sweep').innerHTML = `<svg viewBox="0 0 540 240" role="img" aria-label="${$('sensitivity')}"><title>${$('margin')} / ${$('rainDb')}</title>${[min,0,max].map(v=>`<line x1="56" x2="506" y1="${y(v)}" y2="${y(v)}" stroke="${v===0?'#9ca8b6':'#e0e5ea'}" stroke-dasharray="${v===0?'4 4':'0'}"/><text x="45" y="${y(v)+4}" text-anchor="end">${fmt(v,0)}</text>`).join('')}<text x="15" y="18">dB</text><path d="${points.map((p,i)=>`${i?'L':'M'}${x(p.rain)},${y(p.margin)}`).join(' ')}" fill="none" stroke="#345cee" stroke-width="3"/><line x1="${x(probe.rain)}" x2="${x(probe.rain)}" y1="30" y2="190" stroke="#345cee" stroke-dasharray="3 4"/><circle cx="${x(probe.rain)}" cy="${y(probe.margin)}" r="6" fill="#345cee" stroke="white" stroke-width="3"/>${[0,5,10,15,20].map(v=>`<text x="${x(v)}" y="215" text-anchor="middle">${v}</text>`).join('')}<text x="506" y="236" text-anchor="end">${$('rainDb')} · dB</text></svg>`;
}
function learn() {
  return `<div class="hero"><div><p class="eyebrow blue">LINK BUDGET ACADEMY</p><h1>${$('learnTitle')}</h1><p>${$('learnIntro')}</p></div></div><div class="lesson-grid">${lessons.map((lesson,i)=>`<article class="panel lesson"><span class="lesson-count">${String(i+1).padStart(2,'0')}</span><h2>${tr(lesson.title,lang)}</h2><code>${escape(lesson.formula)}</code><p>${tr(lesson.body,lang)}</p></article>`).join('')}</div><section class="worked panel"><p class="eyebrow blue">Ku · 12 GHz</p><h2>${$('exampleTitle')}</h2><div class="example-grid"><div><p>1 W · Gtx 42 dBi · Grx 55 dBi · 38 000 km<br>Rain 3 dB · Tclear 90 K · TLNA 75 K<br>Rb 10 Mbit/s · QPSK · Rc ½ · α 0.2</p><button class="primary" id="try-example">${$('tryExample')}</button></div><div class="example-values">EIRP = 42.00 dBW<br>FSPL ≈ 205.63 dB<br>Tsys ≈ 264.76 K · G/T ≈ 30.77 dB/K<br>C/N₀ ≈ 92.74 dBHz · Eb/N₀ ≈ 22.74 dB</div></div></section>${assumptions()}`;
}
function glossary() { return `<div class="hero"><div><p class="eyebrow blue">RF KNOWLEDGE BASE</p><h1>${$('glossaryTitle')}</h1><p>${$('glossaryIntro')}</p></div><span class="term-count">${terms.length}<span>${$('glossary')}</span></span></div><div class="glossary-tools"><input type="search" id="term-search" placeholder="${$('search')}" aria-label="${$('search')}" value="${escape(query)}"><div class="filters">${['all','radio','noise','signal'].map(c=>`<button data-category="${c}" aria-pressed="${c===category}">${$(c)}</button>`).join('')}</div></div><div class="term-grid" id="terms">${termCards()}</div>`; }
function termCards() { const selected = terms.filter(term => (category==='all'||category===term.category)&&`${tr(term.name,lang)} ${term.formula} ${tr(term.body,lang)} ${term.id}`.toLocaleLowerCase(lang).includes(query.toLocaleLowerCase(lang))); return selected.length ? selected.map(term=>`<article class="panel term" id="term-${term.id}"><span class="eyebrow blue">${$(term.category)}</span><h2>${tr(term.name,lang)}</h2><code>${escape(term.formula)}</code><p>${tr(term.body,lang)}</p></article>`).join('') : `<p>${$('noTerms')}</p>`; }
function render() {
  document.documentElement.lang = lang;
  root.innerHTML = `${header()}<main id="main">${page === 'calculator' ? calculator() : page === 'learn' ? learn() : page === 'privacy' ? `<section class="panel privacy-page"><h1>${$('privacy')}</h1><p>${$('privacyText')}</p><a href="#calculator">${$('calculator')}</a></section>` : glossary()}</main><footer><div><span class="online-dot ${navigator.onLine?'':'offline'}"></span><span id="network">${$(navigator.onLine?'online':'offline')}</span> · <span id="offline-state">${$(offlineState)}</span></div><p>${$('localOnly')}</p><button class="text-button" id="privacy">${$('privacy')}</button><span>orbital / 1.0</span></footer><div id="toast" role="status" hidden></div><dialog id="privacy-dialog"><h2>${$('privacy')}</h2><p>${$('privacyText')}</p><button id="close-dialog" class="primary">${$('close')}</button></dialog>`;
  if(page==='calculator') { root.insertAdjacentHTML('beforeend', `<button id="mobile-result" aria-label="${$('results')}"></button>`); updateResults(); }
  bind();
}
function download(name, content, type) { const url=URL.createObjectURL(new Blob([content],{type})); const a=document.createElement('a'); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
function exportCsv() {
  const r=calculate(state); if(r.errors.length) return;
  const rows=[['metric','value','unit'],['C/N0',r.cn0DbHz,'dBHz'],['Eb/N0',r.ebn0Db,'dB'],['Es/N0',r.esn0Db,'dB'],['C/N',r.cnDb,'dB'],['margin',r.marginDb,'dB'],['symbol_rate',r.symbolRateMbaud,'Mbaud'],['occupied_bandwidth',r.bandwidthMHz,'MHz'],['shannon_limit',r.shannonMbps,'Mbit/s'],['power_limited_rate',r.maxBitRateMbps,'Mbit/s']];
  r.segments.forEach((s,i)=>Object.entries(s).forEach(([key,value])=>rows.push([`segment_${i}_${key}`,value,''])));
  download('orbital-results.csv',rows.map(row=>row.join(',')).join('\n'),'text/csv;charset=utf-8');
}
function bind() {
  document.querySelector('#language').onchange=e=>{lang=e.target.value;storage.set('orbital-language',lang);render();};
  document.querySelector('#install').onclick=async()=>{if(deferredInstall){await deferredInstall.prompt();deferredInstall=null;}else notify($('installHelp'));};
  document.querySelector('#privacy').onclick=()=>{location.hash='privacy';};
  document.querySelector('#close-dialog').onclick=()=>document.querySelector('#privacy-dialog').close();
  if(page==='glossary') {
    document.querySelector('#term-search').oninput=e=>{query=e.target.value;document.querySelector('#terms').innerHTML=termCards();};
    document.querySelectorAll('[data-category]').forEach(el=>{el.onclick=()=>{category=el.dataset.category;render();};});
  }
  if(page==='learn') document.querySelector('#try-example').onclick=()=>{state=structuredClone(presets.reference);scenario='reference';active=0;persist();location.hash='calculator';};
  if(page!=='calculator') return;
  document.querySelector('#mobile-result').onclick=()=>document.querySelector('.results-column').scrollIntoView({behavior:'smooth',block:'start'});
  document.querySelector('#parameters').onsubmit=e=>e.preventDefault();
  document.querySelector('#parameters').addEventListener('input',e=>{
    const el=e.target;if(el.tagName!=='INPUT')return;
    const target=el.dataset.global==='true'?state:state.segments[active];
    target[el.name]=el.value===''?NaN:Number(el.value);
    scenario='custom';document.querySelector('#preset').value='custom';updateResults();if(!validate(state).length)persist();
  });
  document.querySelector('#parameters').addEventListener('change',e=>{
    const el=e.target;if(el.tagName!=='SELECT')return;
    (el.dataset.global==='true'?state:state.segments[active])[el.name]=el.name==='modulation'?Number(el.value):el.value;
    scenario='custom';persist();render();
  });
  document.querySelectorAll('[data-mode]').forEach(el=>{el.onclick=()=>{state.mode=el.dataset.mode;active=0;scenario='custom';persist();render();};});
  document.querySelectorAll('[data-segment]').forEach(el=>{el.onclick=()=>{active=Number(el.dataset.segment);render();};});
  document.querySelectorAll('[data-focus]').forEach(el=>{el.onclick=()=>{const input=document.querySelector(`#input-${el.dataset.focus}`)||document.querySelector('#input-diameterM');input.focus();input.scrollIntoView({block:'center',behavior:'smooth'});};});
  document.querySelector('#preset').onchange=e=>{if(e.target.value==='custom')return;scenario=e.target.value;state=structuredClone(presets[scenario]);active=0;persist();render();};
  document.querySelector('#save').onclick=()=>{download('orbital-scenario.json',JSON.stringify(state,null,2),'application/json');notify($('saved'));};
  document.querySelector('#csv').onclick=exportCsv;
  document.querySelector('#open').onclick=()=>document.querySelector('#file').click();
  document.querySelector('#file').onchange=async e=>{
    try {const file=e.target.files[0];if(!file)return;if(file.size>100000)throw Error('size');const imported=JSON.parse(await file.text());
      const complete={...imported,mode:'relay'};if(validate(complete).length||validate(imported).length)throw Error('schema');
      state=imported;scenario='custom';active=0;persist();render();notify($('restored'));
    }catch{notify($('importError'));}
  };
  document.querySelector('#probe').oninput=e=>{probeRain=Number(e.target.value);updateSweep();};
  document.querySelector('#apply-rain').onclick=()=>{state.segments[active].rainMode='manual';state.segments[active].rainDb=Number(probeRain);scenario='custom';persist();render();};
}
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1);page=['calculator','learn','glossary','privacy'].includes(next)?next:'calculator';render();window.scrollTo(0,0);});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;});
for(const event of ['online','offline'])window.addEventListener(event,()=>{document.querySelector('#network').textContent=$(navigator.onLine?'online':'offline');document.querySelector('.online-dot').classList.toggle('offline',!navigator.onLine);});
render();
if('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').then(async registration=>{
    const worker=registration.installing||registration.waiting||registration.active;
    if(worker?.state==='activated')offlineState='offlineReady';
    else worker?.addEventListener('statechange',()=>{if(worker.state==='activated'){offlineState='offlineReady';document.querySelector('#offline-state').textContent=$(offlineState);}});
    document.querySelector('#offline-state').textContent=$(offlineState);
  }).catch(()=>{offlineState='offlineFailed';document.querySelector('#offline-state').textContent=$(offlineState);});
}
