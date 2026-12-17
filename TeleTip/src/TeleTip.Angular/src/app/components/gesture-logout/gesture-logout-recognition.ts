export interface WristSample {
  timestamp: number;
  y: number;
}

export function isThumbDownGesture(categoryName: string | undefined, score: number | undefined): boolean {
  return categoryName === 'Thumb_Down' && score !== undefined && score >= 0.8;
}

export function isDownwardHandMovement(samples: readonly WristSample[], now: number): boolean {
  const recent = samples.filter(sample => now - sample.timestamp <= 750);
  if (recent.length < 2) return false;
  const first = recent[0];
  const last = recent[recent.length - 1];
  return last.timestamp - first.timestamp >= 250 && last.y - first.y >= 0.2;
}
