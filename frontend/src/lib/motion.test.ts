import { describe, expect, it } from 'vitest';
import { nearestAngle, Spring } from './motion';

function run(spring: Spring, seconds: number, fps: number): number[] {
  return Array.from({ length: Math.round(seconds * fps) }, () => spring.step(1 / fps));
}

describe('Spring', () => {
  it('reaches the target without overshooting and then rests', () => {
    const spring = new Spring(0, 6);
    spring.target = 1;
    const path = run(spring, 3, 60);
    expect(Math.max(...path)).toBeLessThanOrEqual(1);
    expect(path).toEqual([...path].sort((a, b) => a - b));
    expect(spring.value).toBe(1);
    expect(spring.settled).toBe(true);
  });

  it('moves the same way at any frame rate', () => {
    const [slow, fast] = [30, 120].map((fps) => {
      const spring = new Spring(0, 5);
      spring.target = 10;
      run(spring, 0.5, fps);
      return spring.value;
    });
    expect(slow).toBeCloseTo(fast, 6);
  });

  it('keeps its speed when the target changes on the way', () => {
    const spring = new Spring(0, 5);
    spring.target = 1;
    run(spring, 0.2, 60);
    const before = spring.velocity;
    spring.target = 2;
    spring.step(0.0001);
    expect(spring.velocity).toBeCloseTo(before, 1);
  });

  it('jumps when there must be no movement', () => {
    const spring = new Spring(0, 5);
    spring.snap(3);
    expect(spring.value).toBe(3);
    expect(spring.settled).toBe(true);
  });
});

it('nearestAngle takes the short way around', () => {
  const full = Math.PI * 2;
  expect(nearestAngle(0, full * 0.9)).toBeCloseTo(full);
  expect(nearestAngle(full * 0.9, 0)).toBeCloseTo(-full * 0.1);
  expect(nearestAngle(1, 1.2)).toBeCloseTo(1);
});
