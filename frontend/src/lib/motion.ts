/**
 * Movement that does not depend on the frame rate: the same path on a 60 Hz laptop, a 120 Hz
 * phone and a busy page that skips frames.
 */

/** Critically damped spring: starts and stops smoothly, never overshoots, can be retargeted any time. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  private readonly speed: number;

  /** `speed`: higher is snappier; 90 % of the way takes about 3.9 / speed seconds. */
  constructor(value: number, speed: number) {
    this.value = value;
    this.target = value;
    this.speed = speed;
  }

  step(dt: number): number {
    const offset = this.value - this.target;
    const drive = this.velocity + this.speed * offset;
    const decay = Math.exp(-this.speed * dt);
    this.value = this.target + (offset + drive * dt) * decay;
    this.velocity = (this.velocity - this.speed * drive * dt) * decay;
    if (this.settled) this.snap();
    return this.value;
  }

  get settled(): boolean {
    return Math.abs(this.value - this.target) < 1e-4 && Math.abs(this.velocity) < 1e-3;
  }

  /** Jumps to the target (reduced motion). */
  snap(target = this.target): void {
    this.target = target;
    this.value = target;
    this.velocity = 0;
  }
}

/** The multiple-of-`turn` copy of `angle` closest to `near`: the short way around. */
export function nearestAngle(angle: number, near: number, turn = Math.PI * 2): number {
  return angle + Math.round((near - angle) / turn) * turn;
}
