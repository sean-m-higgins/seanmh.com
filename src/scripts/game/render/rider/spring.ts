// Damped springs stepped with the closed-form solution instead of an
// integrator: stable at any frame rate and identical at every one of them.

export class SpringStep {
  private e = 1;
  private c = 1;
  private s = 0;

  /** `omega` in rad/s; `zeta` below 1 overshoots a little. */
  constructor(
    private readonly omega: number,
    private readonly zeta: number
  ) {}

  /** Work out this frame's coefficients once, then `apply` to any number of values. */
  prepare(dt: number): void {
    const wd = this.omega * Math.sqrt(1 - this.zeta * this.zeta);
    this.e = Math.exp(-this.zeta * this.omega * dt);
    this.c = Math.cos(wd * dt);
    this.s = Math.sin(wd * dt) / wd;
  }

  position(x: number, v: number, to: number): number {
    const d = x - to;
    return to + this.e * (d * this.c + (v + this.zeta * this.omega * d) * this.s);
  }

  velocity(x: number, v: number, to: number): number {
    const d = x - to;
    return this.e * (v * this.c - (this.omega * this.omega * d + this.zeta * this.omega * v) * this.s);
  }
}
