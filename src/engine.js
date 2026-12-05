// SI constants are exact. All logarithms in budget equations use base ten.
export const C = 299792458;
export const K = 1.380649e-23;
export const K_DB = 10 * Math.log10(K);
export const db = (linear) => 10 * Math.log10(linear);
export const linear = (decibels) => 10 ** (decibels / 10);
export const fspl = (frequencyGHz, distanceKm) => 20 * Math.log10(4 * Math.PI * distanceKm * 1000 * frequencyGHz * 1e9 / C);
export const dishGain = (frequencyGHz, diameterM, efficiency) => db(efficiency * (Math.PI * diameterM * frequencyGHz * 1e9 / C) ** 2);

// ITU-R P.838-3, Tables 1–4, equations 2–5. No frequency interpolation.
const fits = {
  kh: { a: [-5.3398, -0.35351, -0.23789, -0.94158], b: [-0.10008, 1.2697, 0.86036, 0.64552], c: [1.13098, 0.454, 0.15354, 0.16817], m: -0.18961, n: 0.71147 },
  kv: { a: [-3.80595, -3.44965, -0.39902, 0.50167], b: [0.56934, -0.22911, 0.73042, 1.07319], c: [0.81061, 0.51059, 0.11899, 0.27195], m: -0.16398, n: 0.63297 },
  ah: { a: [-0.14318, 0.29591, 0.32177, -5.3761, 16.1721], b: [1.82442, 0.77564, 0.63773, -0.9623, -3.2998], c: [-0.55187, 0.19822, 0.13164, 1.47828, 3.4399], m: 0.67849, n: -1.95537 },
  av: { a: [-0.07771, 0.56727, -0.20238, -48.2991, 48.5833], b: [2.3384, 0.95545, 1.1452, 0.791669, 0.791459], c: [-0.76284, 0.54039, 0.26809, 0.116226, 0.116479], m: -0.053739, n: 0.83433 },
};
function fit(name, frequencyGHz) {
  const { a, b, c, m, n } = fits[name];
  const x = Math.log10(frequencyGHz);
  return a.reduce((sum, v, i) => sum + v * Math.exp(-(((x - b[i]) / c[i]) ** 2)), m * x + n);
}
export function rainCoefficients(frequencyGHz, elevationDeg, tiltDeg) {
  const kh = linear(10 * fit('kh', frequencyGHz));
  const kv = linear(10 * fit('kv', frequencyGHz));
  const ah = fit('ah', frequencyGHz);
  const av = fit('av', frequencyGHz);
  const geometry = Math.cos(elevationDeg * Math.PI / 180) ** 2 * Math.cos(2 * tiltDeg * Math.PI / 180);
  const k = (kh + kv + (kh - kv) * geometry) / 2;
  const alpha = (kh * ah + kv * av + (kh * ah - kv * av) * geometry) / (2 * k);
  return { k, alpha };
}
export function rainAttenuation(s) {
  if (s.rainMode === 'manual') return s.rainDb;
  const { k, alpha } = rainCoefficients(s.frequencyGHz, s.elevationDeg, s.tiltDeg);
  return k * s.rainRate ** alpha * s.rainLengthKm;
}
export const defaultSegment = {
  frequencyGHz: 12, distanceKm: 38000, powerW: 1, txGainDbi: 42, txLossDb: 0,
  rxGainMode: 'gain', rxGainDbi: 55, diameterM: 5.3, efficiency: 0.71,
  skyTempK: 90, lnaTempK: 75, feederLossDb: 0, feederTempK: 290,
  rainMode: 'manual', rainDb: 3, rainRate: 25, rainLengthKm: 2,
  elevationDeg: 30, tiltDeg: 45, rainTempK: 290,
  gasLossDb: 0, pointingLossDb: 0, polarizationLossDb: 0, otherLossDb: 0,
};
export const defaultState = {
  version: 1, mode: 'single', bitRateMbps: 10, modulation: 4, codeRate: 0.5,
  rolloff: 0.2, noiseBandwidthMHz: 12, requiredEbN0Db: 5, implementationLossDb: 1,
  segments: [{ ...defaultSegment }, { ...defaultSegment, frequencyGHz: 14, powerW: 10, txGainDbi: 48, rxGainDbi: 35, skyTempK: 200, lnaTempK: 300, rainDb: 1 }],
};
export function validate(state) {
  const errors = [];
  if (!state || typeof state !== 'object') return [{ path: 'state', code: 'invalid' }];
  const check = (obj, key, min, max, path = '') => {
    if (typeof obj?.[key] !== 'number' || !Number.isFinite(obj[key]) || obj[key] < min || obj[key] > max) errors.push({ path: `${path}${key}`, code: 'range', min, max });
  };
  if (state.version !== 1) errors.push({ path: 'version', code: 'invalid' });
  if (!['single', 'relay'].includes(state.mode)) errors.push({ path: 'mode', code: 'invalid' });
  check(state, 'bitRateMbps', 0.000001, 100000);
  check(state, 'codeRate', 0.01, 1);
  check(state, 'rolloff', 0, 1);
  check(state, 'noiseBandwidthMHz', 0.000001, 100000);
  check(state, 'requiredEbN0Db', -20, 60);
  check(state, 'implementationLossDb', 0, 30);
  if (![2, 4, 8, 16, 32, 64, 128, 256].includes(state.modulation)) errors.push({ path: 'modulation', code: 'invalid' });
  if (!Array.isArray(state.segments) || state.segments.length !== 2) return [...errors, { path: 'segments', code: 'invalid' }];
  state.segments.slice(0, state.mode === 'relay' ? 2 : 1).forEach((s, i) => {
    const path = `segments.${i}.`;
    if (!s || typeof s !== 'object') { errors.push({ path, code: 'invalid' }); return; }
    const ranges = {
      frequencyGHz: [0.1, 1000], distanceKm: [0.1, 1000000], powerW: [0.000001, 1000000],
      txGainDbi: [-10, 90], txLossDb: [0, 60], skyTempK: [0, 10000], lnaTempK: [0.01, 10000],
      feederLossDb: [0, 30], feederTempK: [0, 1000], rainTempK: [0, 1000],
      gasLossDb: [0, 60], pointingLossDb: [0, 60], polarizationLossDb: [0, 60], otherLossDb: [0, 60],
    };
    for (const [key, [min, max]] of Object.entries(ranges)) check(s, key, min, max, path);
    if (!['gain', 'dish'].includes(s.rxGainMode)) errors.push({ path: `${path}rxGainMode`, code: 'invalid' });
    if (s.rxGainMode === 'dish') { check(s, 'diameterM', 0.001, 1000, path); check(s, 'efficiency', 0.01, 1, path); }
    else check(s, 'rxGainDbi', -10, 90, path);
    if (!['manual', 'model'].includes(s.rainMode)) errors.push({ path: `${path}rainMode`, code: 'invalid' });
    if (s.rainMode === 'model') {
      check(s, 'frequencyGHz', 1, 1000, path); check(s, 'rainRate', 0, 500, path); check(s, 'rainLengthKm', 0, 100, path);
      check(s, 'elevationDeg', 0, 90, path); check(s, 'tiltDeg', 0, 180, path);
    } else check(s, 'rainDb', 0, 100, path);
  });
  return errors;
}
export function segmentBudget(s, rainOverride) {
  const rainDb = rainOverride ?? rainAttenuation(s);
  const rxGainDbi = s.rxGainMode === 'dish' ? dishGain(s.frequencyGHz, s.diameterM, s.efficiency) : s.rxGainDbi;
  const eirpDbw = db(s.powerW) + s.txGainDbi - s.txLossDb;
  const fsplDb = fspl(s.frequencyGHz, s.distanceKm);
  const excessLossDb = rainDb + s.gasLossDb + s.pointingLossDb + s.polarizationLossDb + s.otherLossDb;
  // Only dissipative atmosphere emits noise. Pointing/polarization losses do not.
  const transmission = linear(-(rainDb + s.gasLossDb));
  const antennaTempK = s.skyTempK * transmission + s.rainTempK * (1 - transmission);
  const feeder = linear(s.feederLossDb);
  // Reference plane: antenna terminals before the receive feeder.
  const systemTempK = antennaTempK + (feeder - 1) * s.feederTempK + feeder * s.lnaTempK;
  const gtDbK = rxGainDbi - db(systemTempK);
  const receivedDbw = eirpDbw - fsplDb - excessLossDb + rxGainDbi;
  const cn0DbHz = eirpDbw - fsplDb - excessLossDb + gtDbK - K_DB;
  const pfdDbwm2 = eirpDbw - db(4 * Math.PI * (s.distanceKm * 1000) ** 2) - excessLossDb;
  return { rainDb, rxGainDbi, eirpDbw, fsplDb, excessLossDb, antennaTempK, systemTempK, gtDbK, receivedDbw, receivedDbm: receivedDbw + 30, cn0DbHz, pfdDbwm2 };
}
export function combineCn0(values) {
  // Normalize to the weakest segment to avoid exponent overflow in deep fades.
  const weakest = Math.min(...values);
  return weakest - db(values.reduce((sum, value) => sum + linear(weakest - value), 0));
}
export function calculate(state) {
  const errors = validate(state);
  if (errors.length) return { errors };
  const segments = state.segments.slice(0, state.mode === 'relay' ? 2 : 1).map(s => segmentBudget(s));
  const cn0DbHz = combineCn0(segments.map(s => s.cn0DbHz));
  const bitRate = state.bitRateMbps * 1e6;
  const bitsPerSymbol = Math.log2(state.modulation);
  const symbolRate = bitRate / (state.codeRate * bitsPerSymbol);
  const bandwidthHz = symbolRate * (1 + state.rolloff);
  const cnDb = cn0DbHz - db(state.noiseBandwidthMHz * 1e6);
  const ebn0Db = cn0DbHz - db(bitRate);
  const esn0Db = cn0DbHz - db(symbolRate);
  const marginDb = ebn0Db - state.requiredEbN0Db - state.implementationLossDb;
  const shannonMbps = state.noiseBandwidthMHz * Math.log2(1 + linear(cnDb));
  const maxBitRateMbps = linear(cn0DbHz - state.requiredEbN0Db - state.implementationLossDb) / 1e6;
  const spectralEfficiency = bitRate / bandwidthHz;
  const warnings = [];
  if (state.noiseBandwidthMHz * 1e6 < bandwidthHz * 0.999) warnings.push('bandwidth');
  if (state.bitRateMbps > shannonMbps) warnings.push('shannon');
  if (state.mode === 'relay') warnings.push('relay');
  return { errors: [], warnings, segments, cn0DbHz, cnDb, ebn0Db, esn0Db, marginDb, bitsPerSymbol, symbolRateMbaud: symbolRate / 1e6, bandwidthMHz: bandwidthHz / 1e6, spectralEfficiency, shannonMbps, maxBitRateMbps };
}
export function rainSweep(state, activeSegment = 0) {
  const points = [];
  for (let rain = 0; rain <= 20; rain += 0.5) {
    const copy = structuredClone(state);
    copy.segments[activeSegment].rainMode = 'manual';
    copy.segments[activeSegment].rainDb = rain;
    points.push({ rain, margin: calculate(copy).marginDb });
  }
  return points;
}
export const presets = {
  reference: structuredClone(defaultState),
  exercise: { ...structuredClone(defaultState), bitRateMbps: 29, modulation: 16, codeRate: 0.75, rolloff: 0.23, noiseBandwidthMHz: 11.89, requiredEbN0Db: 9, implementationLossDb: 0, segments: [{ ...defaultSegment, frequencyGHz: 12.166, distanceKm: 38149, txGainDbi: 34, rxGainDbi: 38, skyTempK: 81, lnaTempK: 120, rainDb: 0 }, { ...defaultState.segments[1] }] },
  leo: { ...structuredClone(defaultState), bitRateMbps: 5, noiseBandwidthMHz: 6, segments: [{ ...defaultSegment, frequencyGHz: 2.2, distanceKm: 1200, powerW: 5, txGainDbi: 6, rxGainDbi: 32, skyTempK: 150, lnaTempK: 80, rainDb: 0.1 }, { ...defaultState.segments[1] }] },
  ka: { ...structuredClone(defaultState), bitRateMbps: 50, modulation: 8, codeRate: 0.75, noiseBandwidthMHz: 27, requiredEbN0Db: 7, segments: [{ ...defaultSegment, frequencyGHz: 20, powerW: 20, txGainDbi: 42, rxGainDbi: 49, rainMode: 'model', rainRate: 25, rainLengthKm: 2 }, { ...defaultState.segments[1] }] },
};
