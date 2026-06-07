/** 0-25mi=100, 25-75=80, 75-150=60, 150-250=30, >250=0 */
export function normalizeDeadhead(miles: number): number {
  if (miles <= 25) return 100;
  if (miles <= 75) return 80;
  if (miles <= 150) return 60;
  if (miles <= 250) return 30;
  return 0;
}

/** clamp(slackMinutes, 0, 240) / 240 * 100 */
export function normalizeFeasibilitySlack(slackMinutes: number): number {
  const clamped = Math.min(Math.max(slackMinutes, 0), 240);
  return (clamped / 240) * 100;
}

/** (rpm - min) / (max - min) * 100, clamped 0-100 */
export function normalizeRatePerMile(
  rpm: number,
  minRpm: number,
  maxRpm: number,
): number {
  if (maxRpm <= minRpm) return 50;
  const raw = ((rpm - minRpm) / (maxRpm - minRpm)) * 100;
  return Math.min(100, Math.max(0, raw));
}

/**
 * Ideal window is 60-360 min (1-6h) from availableAt.
 * Peak score=100 in that window. Drops linearly outside.
 */
export function normalizePickupTiming(minutesFromNow: number): number {
  if (minutesFromNow < 0) return 0;
  if (minutesFromNow < 60) {
    // < 1h: scale 0→100
    return (minutesFromNow / 60) * 100;
  }
  if (minutesFromNow <= 360) {
    // 1-6h: peak
    return 100;
  }
  // > 6h: decay, reaches 0 at 24h
  const decay = Math.max(0, 1 - (minutesFromNow - 360) / (24 * 60 - 360));
  return decay * 100;
}

/**
 * Urgency: less time until pickup window end = higher score.
 * 0-120 min remaining → 100→50; >120 min → 50→0 (asymptotic)
 */
export function normalizeUrgency(minutesToPickupWindowEnd: number): number {
  if (minutesToPickupWindowEnd <= 0) return 0;
  if (minutesToPickupWindowEnd <= 120) {
    // 0-120min: interpolate 100 down to 50
    return 100 - (minutesToPickupWindowEnd / 120) * 50;
  }
  // >120 min: decay from 50 toward 0, floor at 0 after 720 min
  const extra = minutesToPickupWindowEnd - 120;
  return Math.max(0, 50 - (extra / 600) * 50);
}

/**
 * rating 0-5 → 0-70; avgResponseMinutes <5=30, 5-20=15, >20=0
 * Total max 100.
 */
export function normalizeBrokerQuality(
  rating: number | null,
  avgResponseMinutes: number | null,
): number {
  const ratingScore = rating !== null ? (rating / 5) * 70 : 35; // default mid
  let speedScore = 15;
  if (avgResponseMinutes !== null) {
    if (avgResponseMinutes < 5) speedScore = 30;
    else if (avgResponseMinutes <= 20) speedScore = 15;
    else speedScore = 0;
  }
  return Math.min(100, ratingScore + speedScore);
}
