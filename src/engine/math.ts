/**
 * Core reproducible numerical & statistical utilities for NATIVA.
 * Every stochastic run uses a deterministic seeded PRNG (Mulberry32) for full auditability.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNormalSampler(rng: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const val = spare;
      spare = null;
      return val;
    }
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = rng();
    while (v <= 1e-12) v = rng();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    spare = mag * Math.sin(2.0 * Math.PI * v);
    return mag * Math.cos(2.0 * Math.PI * v);
  };
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function variance(values: number[], sample = true): number {
  if (values.length < (sample ? 2 : 1)) return 0;
  const m = mean(values);
  const sumSq = values.reduce((acc, v) => acc + (v - m) ** 2, 0);
  return sumSq / (sample ? values.length - 1 : values.length);
}

export function stdDev(values: number[], sample = true): number {
  return Math.sqrt(Math.max(0, variance(values, sample)));
}

export function quantile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const clamped = Math.min(1, Math.max(0, p));
  const idx = clamped * (sortedAsc.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (idx - lo) * (sortedAsc[hi] - sortedAsc[lo]);
}

export function clamp(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1.0 / (1.0 + p * ax);
  const y = 1.0 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-ax * ax);
  return sign * y;
}

export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/**
 * Cholesky decomposition L such that L * L^T = A.
 * Applies minimal diagonal jitter if A is nearly singular due to high correlation.
 */
export function choleskyDecomposition(matrix: number[][]): number[][] {
  const n = matrix.length;
  const L: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const jitterLevels = [0, 1e-6, 1e-4, 1e-2, 0.05];

  for (const jitter of jitterLevels) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = 0;
        for (let k = 0; k < j; k++) {
          sum += L[i][k] * L[j][k];
        }
        if (i === j) {
          const diag = matrix[i][i] + jitter - sum;
          if (diag <= 1e-12) {
            ok = false;
            break;
          }
          L[i][j] = Math.sqrt(diag);
        } else {
          L[i][j] = (matrix[i][j] - sum) / L[j][j];
        }
      }
      if (!ok) break;
    }
    if (ok) return L;
  }

  // Fallback diagonal matrix if degenerate
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? Math.sqrt(Math.max(1e-6, matrix[i][i])) : 0))
  );
}

export function portfolioVariance(weights: number[], covMatrix: number[][]): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    for (let j = 0; j < weights.length; j++) {
      total += weights[i] * weights[j] * covMatrix[i][j];
    }
  }
  return Math.max(0, total);
}

/**
 * Normalized Shannon diversity index (0..100) for portfolio weights.
 */
export function shannonDiversityScore(weights: number[]): number {
  const active = weights.filter((w) => w > 1e-4);
  if (active.length <= 1) return active.length === 1 ? 15 : 0;
  const h = -active.reduce((acc, w) => acc + w * Math.log(w), 0);
  const maxH = Math.log(Math.max(active.length, 2));
  return clamp((h / maxH) * 100, 0, 100);
}
