export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface Callout {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ArcFlash {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

export class ParticleSystem {
  particles: Particle[] = [];
  rings: ShockRing[] = [];
  callouts: Callout[] = [];
  arcs: ArcFlash[] = [];

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.callouts.length = 0;
    this.arcs.length = 0;
  }

  burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin = 60,
    speedMax = 240,
    life = 0.45,
    size = 3,
  ): void {
    if (this.particles.length > 520) {
      this.particles.splice(0, count);
    }
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life,
        maxLife: life * (0.65 + Math.random() * 0.55),
        size: size * (0.6 + Math.random() * 0.8),
        color,
      });
    }
  }

  ring(x: number, y: number, maxR: number, color: string, life = 0.42, lineWidth = 3): void {
    this.rings.push({ x, y, r: 8, maxR, life, maxLife: life, color, lineWidth });
  }

  callout(text: string, x: number, y: number, color = '#00e5ff', life = 1.15): void {
    this.callouts.push({ text, x, y, vy: -42, life, maxLife: life, color });
  }

  arc(x1: number, y1: number, x2: number, y2: number, color = '#a855f7'): void {
    this.arcs.push({ x1, y1, x2, y2, life: 0.16, maxLife: 0.16, color });
  }

  step(dt: number): void {
    const drag = Math.pow(0.08, dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      r.r = 6 + (r.maxR - 6) * eased;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= 0.94;
    }

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].life -= dt;
      if (this.arcs[i].life <= 0) this.arcs.splice(i, 1);
    }
  }
}
