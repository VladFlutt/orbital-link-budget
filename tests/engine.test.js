import test from 'node:test';
import assert from 'node:assert/strict';
import { C, K, fspl, db, linear, dishGain, rainCoefficients, rainAttenuation, calculate, defaultState, presets, combineCn0, rainSweep, validate } from '../src/engine.js';
const near = (a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
const fresh = ()=>structuredClone(defaultState);

test('FSPL agrees with the SI Friis equation and range/frequency scaling',()=>{
  near(fspl(12,38000),205.6270800751721);
  near(fspl(24,38000)-fspl(12,38000),6.020599913279624);
  near(fspl(12,76000)-fspl(12,38000),6.020599913279624);
});
test('reference example reproduces power, thermal emission, G/T and independent kTB calculation',()=>{
  const r=calculate(fresh());const s=r.segments[0];
  near(s.eirpDbw,42);near(s.receivedDbm,-81.6270800751721);
  near(s.antennaTempK,189.76255327454555);near(s.systemTempK,264.76255327454555);
  near(s.gtDbK,30.77143439384336);
  const watts=1*linear(42)*linear(55)*(C/(12e9)/(4*Math.PI*38e6))**2*linear(-3);
  near(r.cn0DbHz,db(watts/(K*s.systemTempK)));
  near(r.cnDb,db(watts/(K*s.systemTempK*12e6)));
  near(r.ebn0Db,22.743521491888913);near(r.symbolRateMbaud,10);near(r.bandwidthMHz,12);
});
test('no atmosphere leaves clear-sky noise unchanged',()=>{
  const state=fresh();state.segments[0].rainDb=0;const r=calculate(state);near(r.segments[0].systemTempK,165);
});
test('receive feeder uses antenna-input reference plane and worsens G/T',()=>{
  const state=fresh();state.segments[0].rainDb=0;const before=calculate(state);state.segments[0].feederLossDb=3;
  const after=calculate(state);const loss=linear(3);
  near(after.segments[0].systemTempK,90+(loss-1)*290+loss*75);
  assert.ok(after.cn0DbHz<before.cn0DbHz);
});
test('doubling information bit rate loses 3.01 dB Eb/N0 but preserves C/N0',()=>{
  const state=fresh();const before=calculate(state);state.bitRateMbps*=2;const after=calculate(state);
  near(before.ebn0Db-after.ebn0Db,db(2));near(before.cn0DbHz,after.cn0DbHz);near(after.bandwidthMHz,24);
});
test('FEC and modulation use information bits consistently for Es/N0 and occupied bandwidth',()=>{
  const state=structuredClone(presets.exercise);const r=calculate(state);
  near(r.symbolRateMbaud,29/3);near(r.esn0Db-r.ebn0Db,db(3));near(r.bandwidthMHz,29/3*1.23);
});
test('dish efficiency is applied once; gain mode and diameter mode agree',()=>{
  const state=fresh();const s=state.segments[0];s.rxGainMode='dish';const r=calculate(state);
  const expected=db(0.71*(Math.PI*5.3*12e9/C)**2);near(r.segments[0].rxGainDbi,expected);
  s.rxGainMode='gain';s.rxGainDbi=expected;near(calculate(state).cn0DbHz,r.cn0DbHz);
  near(dishGain(12,2,0.5)-dishGain(12,1,0.5),db(4));
});
test('rain coefficients match published P.838-3 Table 5 values, H and V',()=>{
  for(const [f,kh,ah,kv,av] of [[1,0.0000259,0.9691,0.0000308,0.8592],[12,0.02386,1.1825,0.02455,1.1216],[20,0.09164,1.0568,0.09611,0.9847],[30,0.2403,0.9485,0.2291,0.9129],[100,1.3671,0.6815,1.368,0.6765]]) {
    const h=rainCoefficients(f,0,0),v=rainCoefficients(f,0,90);
    near(h.k,kh,0.00006);near(v.k,kv,0.00006);near(h.alpha,ah,0.00006);near(v.alpha,av,0.00006);
  }
});
test('rain geometry has polarization symmetry at zenith and circular tilt',()=>{
  const h=rainCoefficients(20,90,0),v=rainCoefficients(20,90,90);near(h.k,v.k);near(h.alpha,v.alpha);
  const c=rainCoefficients(20,0,45);near(c.k,h.k);near(c.alpha,h.alpha);
});
test('zero rain rate and effective length produce zero attenuation',()=>{
  const s={...defaultState.segments[0],rainMode:'model',rainRate:0};near(rainAttenuation(s),0);
  s.rainRate=25;s.rainLengthKm=0;near(rainAttenuation(s),0);
});
test('relay noise combines reciprocal linear densities, not decibels',()=>{
  near(combineCn0([90,90]),90-db(2));assert.ok(combineCn0([90,100])<90);
  const state=fresh();state.mode='relay';state.segments[1]={...state.segments[0]};near(calculate(state).cn0DbHz,calculate(defaultState).cn0DbHz-db(2));
});
test('margin includes implementation penalty once and Shannon uses linear C/N',()=>{
  const state=fresh();const r=calculate(state);near(r.marginDb,r.ebn0Db-6);
  near(r.shannonMbps,12*Math.log2(1+linear(r.cnDb)));
  state.implementationLossDb=2;near(calculate(state).marginDb,r.marginDb-1);
});
test('invalid inputs never yield plausible results',()=>{
  for(const [key,value] of [['bitRateMbps',0],['codeRate',1.1],['modulation',3],['rolloff',-1],['noiseBandwidthMHz',NaN]]) {const state=fresh();state[key]=value;assert.ok(calculate(state).errors.length);assert.equal(calculate(state).marginDb,undefined);}
  for(const [key,value] of [['powerW',0],['distanceKm',-1],['frequencyGHz',Infinity],['rainDb',-1],['lnaTempK',0]]) {const state=fresh();state.segments[0][key]=value;assert.ok(validate(state).length);}
  assert.ok(validate(null).length);assert.ok(validate({}).length);
});
test('model rain frequency domain is enforced and conditional fields stay conditional',()=>{
  const state=fresh();state.segments[0].frequencyGHz=0.5;assert.equal(validate(state).length,0);
  state.segments[0].rainMode='model';assert.ok(validate(state).some(e=>e.path.endsWith('frequencyGHz')));
});
test('increasing rain degrades both power and noise; sweep is monotone for ordinary skies',()=>{
  const points=rainSweep(fresh());assert.equal(points.length,41);assert.ok(points.every((p,i)=>i===0||p.margin<points[i-1].margin));
});
test('warnings detect bandwidth mismatch and impossible information rate',()=>{
  const state=fresh();state.noiseBandwidthMHz=0.01;assert.ok(calculate(state).warnings.includes('bandwidth'));
  state.bitRateMbps=1000;assert.ok(calculate(state).warnings.includes('shannon'));
});
test('all supplied presets are finite, valid and JSON serializable',()=>{
  for(const preset of Object.values(presets)){const r=calculate(JSON.parse(JSON.stringify(preset)));assert.deepEqual(r.errors,[]);for(const value of Object.values(r))if(typeof value==='number')assert.ok(Number.isFinite(value));}
});
test('very deep modeled fades retain finite logarithmic C/N0 without overflow',()=>{
  near(combineCn0([-7000,-7000]),-7000-db(2));
  const state=fresh();Object.assign(state.segments[0],{frequencyGHz:1000,rainMode:'model',rainRate:500,rainLengthKm:100});
  const result=calculate(state);assert.deepEqual(result.errors,[]);
  assert.ok(Number.isFinite(result.cn0DbHz));assert.ok(Number.isFinite(result.marginDb));
});
