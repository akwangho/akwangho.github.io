/* Veggie Voice Quest — local acoustic shadowing comparison, no uploads or libraries. */
(() => {
  'use strict';

  const SAMPLE_RATE = 16000;
  const FRAME = 512;
  const HOP = 160;
  const MAX_SECONDS = 20;
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  let audioContext;

  function resampleLinear(input, fromRate, toRate = SAMPLE_RATE) {
    if (fromRate === toRate) return new Float32Array(input);
    const length = Math.max(1, Math.round(input.length * toRate / fromRate));
    const output = new Float32Array(length);
    const scale = fromRate / toRate;
    for (let i = 0; i < length; i++) {
      const pos = i * scale;
      const left = Math.floor(pos);
      const frac = pos - left;
      output[i] = input[left] * (1 - frac) + (input[Math.min(left + 1, input.length - 1)] || 0) * frac;
    }
    return output;
  }

  async function decodeBlob(blob) {
    if (!blob || !blob.size) throw new Error('這次沒有錄到聲音，請再試一次。');
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) throw new Error('這個瀏覽器不支援 Web Audio，請改用 Chrome 或 Edge。');
    audioContext ||= new AudioCtor();
    try {
      const buffer = await blob.arrayBuffer();
      const decoded = await audioContext.decodeAudioData(buffer.slice(0));
      const mono = new Float32Array(decoded.length);
      for (let c = 0; c < decoded.numberOfChannels; c++) {
        const channel = decoded.getChannelData(c);
        for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / decoded.numberOfChannels;
      }
      return resampleLinear(mono, decoded.sampleRate);
    } catch (error) {
      console.warn('Audio decode failed:', error);
      throw new Error('聲音格式無法讀取，請改用 Chrome 或 Edge，並重新錄一次。');
    }
  }

  function percentile(values, p) {
    if (!values.length) return 0;
    const sorted = Array.from(values).sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) * p)];
  }

  function frameRMS(samples, start, length) {
    let sum = 0;
    const end = Math.min(samples.length, start + length);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / Math.max(1, end - start));
  }

  function trimSilence(samples, isReference = false) {
    const rms = [];
    for (let i = 0; i < samples.length; i += HOP) rms.push(frameRMS(samples, i, 400));
    const noise = percentile(rms, .2);
    const peak = percentile(rms, .95);
    const threshold = Math.max(.0035, noise * 2.6, peak * .055);
    const active = rms.map(v => v > threshold);
    const first = active.indexOf(true);
    const last = active.lastIndexOf(true);
    if (first < 0 || peak < .008) throw new Error('沒有聽到清楚的聲音，請靠近麥克風，用自然音量再說一次。');
    let start = Math.max(0, (first - 4) * HOP);
    let end = Math.min(samples.length, (last + 7) * HOP + 400);

    // A quiet click, breath or room-tone bump can sit above the broad gate and
    // make the clip look much longer than the sentence.  A second pass at a
    // louder gate finds the actual speech core; keep a short pad around it.
    const coreThreshold = Math.max(threshold, peak * .12);
    let coreFirst = -1, coreLast = -1;
    let run = 0;
    for (let i = first; i <= last; i++) {
      if (rms[i] > coreThreshold) { if (++run >= 3) { coreFirst = i - 2; break; } }
      else run = 0;
    }
    run = 0;
    for (let i = last; i >= first; i--) {
      if (rms[i] > coreThreshold) { if (++run >= 3) { coreLast = i + 2; break; } }
      else run = 0;
    }
    if (coreFirst >= 0 && coreLast > coreFirst) {
      const coreStart = Math.max(0, (coreFirst - 4) * HOP);
      const coreEnd = Math.min(samples.length, (coreLast + 7) * HOP + 400);
      if (coreEnd - coreStart >= SAMPLE_RATE * .35) { start = coreStart; end = coreEnd; }
    }
    const trimmed = samples.slice(start, end);
    if (trimmed.length < SAMPLE_RATE * .3) throw new Error('這次聲音太短了，請把完整句子說完。');
    if (!isReference && trimmed.length > SAMPLE_RATE * MAX_SECONDS) {
      throw new Error('這次錄音超過 20 秒，請只說這一句，說完就按停止。');
    }
    return trimmed;
  }

  function fft(real, imag, tables) {
    const n = real.length;
    for (let i = 0; i < n; i++) {
      const j = tables.reverse[i];
      if (j > i) {
        [real[i], real[j]] = [real[j], real[i]];
        [imag[i], imag[j]] = [imag[j], imag[i]];
      }
    }
    for (let size = 2, stage = 0; size <= n; size <<= 1, stage++) {
      const half = size >> 1;
      const cos = tables.cos[stage], sin = tables.sin[stage];
      for (let i = 0; i < n; i += size) {
        for (let j = 0; j < half; j++) {
          const k = i + j, l = k + half;
          const tr = real[l] * cos[j] + imag[l] * sin[j];
          const ti = imag[l] * cos[j] - real[l] * sin[j];
          real[l] = real[k] - tr; imag[l] = imag[k] - ti;
          real[k] += tr; imag[k] += ti;
        }
      }
    }
  }

  function makeTables() {
    const reverse = new Uint16Array(FRAME);
    const bits = Math.log2(FRAME);
    for (let i = 0; i < FRAME; i++) {
      let x = i, r = 0;
      for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      reverse[i] = r;
    }
    const cos = [], sin = [];
    for (let size = 2; size <= FRAME; size <<= 1) {
      const c = [], s = [];
      for (let j = 0; j < size / 2; j++) {
        c.push(Math.cos(-2 * Math.PI * j / size));
        s.push(Math.sin(-2 * Math.PI * j / size));
      }
      cos.push(c); sin.push(s);
    }
    return { reverse, cos, sin };
  }

  const fftTables = makeTables();
  const window512 = Float32Array.from({ length: FRAME }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (FRAME - 1)));
  const hzToMel = hz => 2595 * Math.log10(1 + hz / 700);
  const melToHz = mel => 700 * (10 ** (mel / 2595) - 1);

  function makeMelFilters(count = 18) {
    const low = hzToMel(80), high = hzToMel(7600);
    const points = Array.from({ length: count + 2 }, (_, i) => melToHz(low + (high - low) * i / (count + 1)));
    return Array.from({ length: count }, (_, band) => {
      const weights = new Float32Array(FRAME / 2 + 1);
      for (let bin = 1; bin < weights.length; bin++) {
        const hz = bin * SAMPLE_RATE / FRAME;
        if (hz >= points[band] && hz <= points[band + 1]) weights[bin] = (hz - points[band]) / (points[band + 1] - points[band]);
        else if (hz > points[band + 1] && hz <= points[band + 2]) weights[bin] = (points[band + 2] - hz) / (points[band + 2] - points[band + 1]);
      }
      return weights;
    });
  }
  const melFilters = makeMelFilters();

  function detectPitch(samples, center, rms) {
    // 40 ms at 16 kHz, reduced to 8 kHz. Normalized autocorrelation tracks
    // contour; per-utterance median removal later handles adult/child registers.
    if (rms < .006) return 0;
    const start = Math.max(0, Math.min(samples.length - 640, center - 320));
    const x = new Float32Array(320);
    let avg = 0;
    for (let i = 0; i < 320; i++) x[i] = (samples[start + i * 2] + samples[start + i * 2 + 1]) * .5;
    for (const v of x) avg += v;
    avg /= x.length;
    let energy = 0, crossings = 0;
    for (let i = 0; i < x.length; i++) {
      x[i] -= avg; energy += x[i] * x[i];
      if (i && ((x[i] >= 0) !== (x[i - 1] >= 0))) crossings++;
    }
    if (energy / x.length < .000015 || crossings / x.length > .28) return 0;
    let bestLag = 0, best = 0;
    for (let lag = 20; lag <= 134; lag += 2) {
      let corr = 0, e0 = 0, e1 = 0;
      for (let i = 0; i + lag < x.length; i++) {
        corr += x[i] * x[i + lag]; e0 += x[i] * x[i]; e1 += x[i + lag] * x[i + lag];
      }
      const value = corr / Math.sqrt(e0 * e1 + 1e-12);
      if (value > best) { best = value; bestLag = lag; }
    }
    // Prefer the fundamental over a strong octave harmonic.
    if (bestLag >= 40 && bestLag % 2 === 0) {
      const lag = bestLag / 2;
      let corr = 0, e0 = 0, e1 = 0;
      for (let i = 0; i + lag < x.length; i++) {
        corr += x[i] * x[i + lag]; e0 += x[i] * x[i]; e1 += x[i + lag] * x[i + lag];
      }
      if (corr / Math.sqrt(e0 * e1 + 1e-12) > best * .88) bestLag = lag;
    }
    return best > .34 && bestLag ? 8000 / bestLag : 0;
  }

  function normalizeDimensions(matrix, active) {
    const rows = matrix.length, cols = matrix[0].length;
    for (let c = 0; c < cols; c++) {
      const values = [];
      for (let r = 0; r < rows; r++) if (active[r]) values.push(matrix[r][c]);
      const mu = mean(values.length ? values : matrix.map(row => row[c]));
      const variance = mean((values.length ? values : matrix.map(row => row[c])).map(v => (v - mu) ** 2));
      const sd = Math.sqrt(variance) + .35;
      for (let r = 0; r < rows; r++) matrix[r][c] = clamp((matrix[r][c] - mu) / sd, -4, 4);
    }
  }

  function fillPitch(pitch, voiced) {
    const valid = pitch.map((v, i) => v > 0 ? i : -1).filter(i => i >= 0);
    if (!valid.length) return pitch.map(() => 0);
    const logs = valid.map(i => Math.log2(pitch[i]));
    const med = percentile(logs, .5);
    const normalized = new Float32Array(pitch.length);
    for (let i = 0; i < pitch.length; i++) {
      let left = -1, right = -1;
      for (const v of valid) { if (v <= i) left = v; if (v >= i) { right = v; break; } }
      if (left < 0) left = right;
      if (right < 0) right = left;
      const t = right === left ? 0 : (i - left) / (right - left);
      const log = Math.log2(pitch[left]) * (1 - t) + Math.log2(pitch[right]) * t;
      normalized[i] = clamp(log - med, -1.5, 1.5);
      if (!voiced[i]) voiced[i] = false;
    }
    return normalized;
  }

  function extractFeatures(samples) {
    const count = Math.max(2, Math.ceil((samples.length - FRAME) / HOP) + 1);
    const spectral = [], energy = new Float32Array(count), active = new Array(count);
    const rawRMS = new Float32Array(count), pitches = new Float32Array(count), voiced = new Array(count).fill(false);
    for (let f = 0; f < count; f++) {
      const start = f * HOP;
      const real = new Float32Array(FRAME), imag = new Float32Array(FRAME);
      for (let i = 0; i < FRAME; i++) real[i] = (samples[start + i] || 0) * window512[i];
      const rms = frameRMS(samples, start, FRAME);
      rawRMS[f] = rms; energy[f] = Math.log(rms + .002);
      fft(real, imag, fftTables);
      const power = new Float32Array(FRAME / 2 + 1);
      for (let b = 0; b < power.length; b++) power[b] = real[b] * real[b] + imag[b] * imag[b];
      spectral[f] = melFilters.map(weights => {
        let value = 0;
        for (let b = 1; b < power.length; b++) if (weights[b]) value += power[b] * weights[b];
        return Math.log(value + 1e-7);
      });
    }
    const threshold = Math.max(.005, percentile(rawRMS, .2) * 2.3, percentile(rawRMS, .95) * .06);
    for (let f = 0; f < count; f++) {
      active[f] = rawRMS[f] > threshold;
      if (f % 2 === 0 && active[f]) {
        pitches[f] = detectPitch(samples, f * HOP + FRAME / 2, rawRMS[f]);
        if (f + 1 < count) pitches[f + 1] = pitches[f];
      }
    }
    for (let f = 0; f < count; f++) voiced[f] = pitches[f] > 0;
    normalizeDimensions(spectral, active);
    const mu = mean(Array.from(energy));
    const sd = Math.sqrt(mean(Array.from(energy).map(v => (v - mu) ** 2))) + .2;
    for (let f = 0; f < count; f++) energy[f] = clamp((energy[f] - mu) / sd, -3, 3);
    return { spectral, energy, active, pitch: fillPitch(pitches, voiced), voiced };
  }

  function compressFeatures(features, maxFrames = 650) {
    const n = features.spectral.length;
    if (n <= maxFrames) return features;
    const factor = Math.ceil(n / maxFrames);
    const result = { spectral: [], energy: [], active: [], pitch: [], voiced: [] };
    for (let i = 0; i < n; i += factor) {
      const end = Math.min(n, i + factor), bands = features.spectral[0].length;
      const row = new Array(bands).fill(0);
      let energy = 0, pitch = 0, active = 0, voiced = 0;
      for (let j = i; j < end; j++) {
        for (let b = 0; b < bands; b++) row[b] += features.spectral[j][b] / (end - i);
        energy += features.energy[j] / (end - i); pitch += features.pitch[j] / (end - i);
        active += features.active[j] ? 1 : 0; voiced += features.voiced[j] ? 1 : 0;
      }
      result.spectral.push(row); result.energy.push(energy); result.pitch.push(pitch);
      result.active.push(active >= (end - i) / 2); result.voiced.push(voiced >= (end - i) / 2);
    }
    return result;
  }

  function localCost(a, b, energyA, energyB) {
    let sum = 0;
    for (let k = 0; k < a.length; k++) sum += (a[k] - b[k]) ** 2;
    return Math.sqrt(sum / a.length) + Math.abs(energyA - energyB) * .08;
  }

  function dtw(ref, attempt) {
    const n = ref.spectral.length, m = attempt.spectral.length;
    const costs = new Float64Array(n * m); costs.fill(Infinity);
    const band = Math.max(28, Math.abs(n - m) + 22);
    costs[0] = localCost(ref.spectral[0], attempt.spectral[0], ref.energy[0], attempt.energy[0]);
    for (let i = 0; i < n; i++) {
      const center = Math.round(i * m / n);
      const from = Math.max(0, center - band), to = Math.min(m - 1, center + band);
      for (let j = from; j <= to; j++) {
        if (!i && !j) continue;
        const diagonal = i && j ? costs[(i - 1) * m + j - 1] : Infinity;
        const up = i ? costs[(i - 1) * m + j] + .10 : Infinity;
        const left = j ? costs[i * m + j - 1] + .10 : Infinity;
        const previous = Math.min(diagonal, up, left);
        if (Number.isFinite(previous)) costs[i * m + j] = previous + localCost(ref.spectral[i], attempt.spectral[j], ref.energy[i], attempt.energy[j]);
      }
    }
    const path = [];
    let i = n - 1, j = m - 1;
    if (!Number.isFinite(costs[i * m + j])) throw new Error('聲音長度差異太大，請跟著原音只說這一句。');
    while (i > 0 || j > 0) {
      path.push([i, j]);
      const choices = [];
      if (i && j) choices.push([costs[(i - 1) * m + j - 1], i - 1, j - 1]);
      if (i) choices.push([costs[(i - 1) * m + j] + .10, i - 1, j]);
      if (j) choices.push([costs[i * m + j - 1] + .10, i, j - 1]);
      choices.sort((a, b) => a[0] - b[0]);
      if (!choices.length || !Number.isFinite(choices[0][0])) break;
      i = choices[0][1]; j = choices[0][2];
    }
    path.push([0, 0]); path.reverse();
    return { cost: costs[(n - 1) * m + m - 1] / path.length, path };
  }

  function correlation(a, b) {
    if (a.length < 2 || a.length !== b.length) return 0;
    const ma = mean(a), mb = mean(b);
    let numerator = 0, da = 0, db = 0;
    for (let i = 0; i < a.length; i++) {
      numerator += (a[i] - ma) * (b[i] - mb);
      da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2;
    }
    return numerator / (Math.sqrt(da * db) + 1e-9);
  }

  function sampleCurve(values, length = 72) {
    return Array.from({ length }, (_, i) => {
      const pos = i * (values.length - 1) / Math.max(1, length - 1);
      const left = Math.floor(pos), t = pos - left;
      return values[left] * (1 - t) + values[Math.min(left + 1, values.length - 1)] * t;
    });
  }

  function words(text) {
    return (text || '').toLowerCase().replace(/[’]/g, "'").match(/[a-z0-9]+(?:'[a-z0-9]+)?/g) || [];
  }

  function textSimilarity(targetText, recognizedText) {
    const a = words(targetText), b = words(recognizedText);
    if (!a.length || !b.length) return null;
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      previous = current;
    }
    return Math.round(100 * clamp(1 - previous[b.length] / Math.max(a.length, b.length)));
  }

  function calculateScores(ref, attempt, alignment, duration, targetText, recognizedText) {
    const clarity = Math.round(100 * Math.exp(-.85 * Math.max(0, alignment.cost - .08)));
    const refE = [], attemptE = [], pitchDiffs = [], refP = [], attemptP = [];
    let activityError = 0;
    for (const [i, j] of alignment.path) {
      refE.push(ref.energy[i]); attemptE.push(attempt.energy[j]);
      refP.push(ref.pitch[i]); attemptP.push(attempt.pitch[j]);
      activityError += Math.abs((ref.active[i] ? 1 : 0) - (attempt.active[j] ? 1 : 0));
      if (ref.voiced[i] && attempt.voiced[j]) pitchDiffs.push(Math.abs(ref.pitch[i] - attempt.pitch[j]));
    }
    const refCurve = sampleCurve(refP), attemptCurve = sampleCurve(attemptP);
    const refDirection = refCurve.slice(1).map((v, i) => v - refCurve[i]);
    const attemptDirection = attemptCurve.slice(1).map((v, i) => v - attemptCurve[i]);
    const direction = correlation(refDirection, attemptDirection);
    const contour = pitchDiffs.length ? mean(pitchDiffs) : 1;
    const pitch = Math.round(clamp(.72 * Math.exp(-2.15 * contour) + .28 * ((direction + 1) / 2)) * 100);
    const envelope = correlation(refE, attemptE);
    const durationRatio = Math.min(ref.spectral.length, attempt.spectral.length) / Math.max(ref.spectral.length, attempt.spectral.length);
    const pauseMatch = 1 - activityError / alignment.path.length;
    const rhythm = Math.round(clamp(.45 * ((envelope + .25) / 1.25) + .35 * durationRatio ** 2 + .20 * pauseMatch) * 100);
    const textScore = textSimilarity(targetText, recognizedText);
    const overall = Math.round(textScore === null
      ? clarity * .46 + pitch * .27 + rhythm * .27
      : clarity * .39 + pitch * .24 + rhythm * .24 + textScore * .13);
    const lowest = [['聲音相似度', clarity], ['音調起伏', pitch], ['節奏停頓', rhythm]].sort((a, b) => a[1] - b[1])[0][0];
    const note = overall >= 90 ? '聲音、音調和節奏都很有默契，保持這個感覺！' : `這次可以多留意「${lowest}」，再聽一次原音會更有感覺。`;
    return {
      overall: clamp(overall, 0, 100), clarity: clamp(clarity, 0, 100), pitch: clamp(pitch, 0, 100),
      rhythm: clamp(rhythm, 0, 100), textScore, refCurve, attemptCurve, duration, note
    };
  }

  async function scoreAttempt(referenceBlob, attemptBlob, targetText, recognizedText) {
    const [referenceRaw, attemptRaw] = await Promise.all([decodeBlob(referenceBlob), decodeBlob(attemptBlob)]);
    const referenceSamples = trimSilence(referenceRaw, true);
    const attemptSamples = trimSilence(attemptRaw, false);
    // Yield before the CPU-bound section so the recording UI can paint.
    await new Promise(resolve => setTimeout(resolve, 30));
    const reference = compressFeatures(extractFeatures(referenceSamples));
    const attempt = compressFeatures(extractFeatures(attemptSamples));
    const alignment = dtw(reference, attempt);
    return calculateScores(reference, attempt, alignment, attemptSamples.length / SAMPLE_RATE, targetText, recognizedText);
  }

  window.VeggieScorer = { scoreAttempt, _resample: resampleLinear, _textSimilarity: textSimilarity };
})();
