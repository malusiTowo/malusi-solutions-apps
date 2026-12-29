// Imported by no test, so every runnable mutant here must be reported as NoCoverage.
export function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min;
  }
  return value > max ? max : value;
}
