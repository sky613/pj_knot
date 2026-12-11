export const breathingPattern = { inhaleMs: 4000, exhaleMs: 6000, cycles: 6 };

export function breathingAt(
  start: number,
  pausedMs: number,
  now: number,
  pattern = breathingPattern,
) {
  const cycleMs = pattern.inhaleMs + pattern.exhaleMs;
  const durationMs = cycleMs * pattern.cycles;
  const activeMs = Math.min(durationMs, Math.max(0, now - start - pausedMs));
  const remainingMs = durationMs - activeMs;
  const position = activeMs % cycleMs;
  const inhale = position < pattern.inhaleMs;
  return {
    activeMs,
    remainingMs,
    phase: remainingMs === 0 ? 'done' : inhale ? 'inhale' : 'exhale',
    expansion: remainingMs === 0 ? 0 : inhale
      ? position / pattern.inhaleMs
      : 1 - (position - pattern.inhaleMs) / pattern.exhaleMs,
  } as const;
}
