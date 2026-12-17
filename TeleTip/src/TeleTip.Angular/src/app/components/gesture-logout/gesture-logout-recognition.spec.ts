import { describe, expect, it } from 'vitest';
import { isDownwardHandMovement, isThumbDownGesture } from './gesture-logout-recognition';

describe('gesture logout recognition', () => {
  it('accepts a confident thumbs-down classification only', () => {
    expect(isThumbDownGesture('Thumb_Down', 0.8)).toBe(true);
    expect(isThumbDownGesture('Thumb_Down', 0.79)).toBe(false);
    expect(isThumbDownGesture('Thumb_Up', 0.99)).toBe(false);
  });

  it('requires a sustained downward wrist movement', () => {
    expect(isDownwardHandMovement([
      { timestamp: 100, y: 0.3 },
      { timestamp: 450, y: 0.51 }
    ], 450)).toBe(true);
    expect(isDownwardHandMovement([
      { timestamp: 100, y: 0.3 },
      { timestamp: 450, y: 0.49 }
    ], 450)).toBe(false);
  });
});
