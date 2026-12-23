import { ARENA_H, ARENA_W } from '../types';

export class SpringGrid {
  readonly cols = 31;
  readonly rows = 20;
  readonly count: number;
  readonly restX: Float32Array;
  readonly restY: Float32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;

  constructor() {
    this.count = this.cols * this.rows;
    this.restX = new Float32Array(this.count);
    this.restY = new Float32Array(this.count);
    this.x = new Float32Array(this.count);
    this.y = new Float32Array(this.count);
    this.vx = new Float32Array(this.count);
    this.vy = new Float32Array(this.count);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const px = (c / (this.cols - 1)) * ARENA_W;
        const py = (r / (this.rows - 1)) * ARENA_H;
        this.restX[idx] = px;
        this.restY[idx] = py;
        this.x[idx] = px;
        this.y[idx] = py;
      }
    }
  }

  reset(): void {
    this.x.set(this.restX);
    this.y.set(this.restY);
    this.vx.fill(0);
    this.vy.fill(0);
  }

  applyRadialImpulse(cx: number, cy: number, radius: number, force: number): void {
    const r2 = radius * radius;
    for (let i = 0; i < this.count; i++) {
      const col = i % this.cols;
      const row = (i - col) / this.cols;
      if (col === 0 || col === this.cols - 1 || row === 0 || row === this.rows - 1) continue;
      const dx = this.x[i] - cx;
      const dy = this.y[i] - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1e-4) {
        const d = Math.sqrt(d2);
        const falloff = 1 - d / radius;
        const f = force * falloff * falloff;
        this.vx[i] += (dx / d) * f;
        this.vy[i] += (dy / d) * f;
      }
    }
  }

  step(dt: number): void {
    const stiffness = 110;
    const damping = Math.pow(0.06, dt);
    const neighborK = 22;

    for (let r = 1; r < this.rows - 1; r++) {
      for (let c = 1; c < this.cols - 1; c++) {
        const i = r * this.cols + c;
        let ax = (this.restX[i] - this.x[i]) * stiffness;
        let ay = (this.restY[i] - this.y[i]) * stiffness;

        const left = i - 1;
        const right = i + 1;
        const up = i - this.cols;
        const down = i + this.cols;
        const avgX = (this.x[left] + this.x[right] + this.x[up] + this.x[down]) * 0.25;
        const avgY = (this.y[left] + this.y[right] + this.y[up] + this.y[down]) * 0.25;
        ax += (avgX - this.x[i]) * neighborK;
        ay += (avgY - this.y[i]) * neighborK;

        this.vx[i] = (this.vx[i] + ax * dt) * damping;
        this.vy[i] = (this.vy[i] + ay * dt) * damping;
      }
    }

    for (let i = 0; i < this.count; i++) {
      const col = i % this.cols;
      const row = (i - col) / this.cols;
      if (col === 0 || col === this.cols - 1 || row === 0 || row === this.rows - 1) continue;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
    }
  }
}
