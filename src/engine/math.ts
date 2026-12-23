import type { GateDef, MirrorSeg, Rect } from '../types';

export interface RayHit {
  t: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  kind: 'bound' | 'wall' | 'gate' | 'mirror' | 'shield' | 'boss_armor';
  mirrorId?: string;
  operativeId?: number;
}

export interface TraceSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bounced: boolean;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function angleDiff(a: number, b: number): number {
  return normAngle(a - b);
}

export function distSq(x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function normalize(dx: number, dy: number): { x: number; y: number; len: number } {
  const len = Math.hypot(dx, dy);
  if (len < 1e-8) return { x: 1, y: 0, len: 0 };
  return { x: dx / len, y: dy / len, len };
}

export function reflectVec(
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): { x: number; y: number } {
  const dot = dx * nx + dy * ny;
  return {
    x: dx - 2 * dot * nx,
    y: dy - 2 * dot * ny,
  };
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { d2: number; cx: number; cy: number; t: number } {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const len2 = sx * sx + sy * sy;
  if (len2 < 1e-8) {
    return { d2: distSq(px, py, x1, y1), cx: x1, cy: y1, t: 0 };
  }
  const t = clamp(((px - x1) * sx + (py - y1) * sy) / len2, 0, 1);
  const cx = x1 + t * sx;
  const cy = y1 + t * sy;
  return { d2: distSq(px, py, cx, cy), cx, cy, t };
}

export function resolveCircleAABB(
  cx: number,
  cy: number,
  r: number,
  rect: Rect,
): { x: number; y: number; collided: boolean } {
  const nearestX = clamp(cx, rect.x, rect.x + rect.w);
  const nearestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  const d2 = dx * dx + dy * dy;

  if (d2 >= r * r) {
    return { x: cx, y: cy, collided: false };
  }

  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    const push = r - d;
    return {
      x: cx + (dx / d) * push,
      y: cy + (dy / d) * push,
      collided: true,
    };
  }

  // Center is inside rect — push out via shallowest side
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const minPen = Math.min(left, right, top, bottom);
  if (minPen === left) return { x: rect.x - r, y: cy, collided: true };
  if (minPen === right) return { x: rect.x + rect.w + r, y: cy, collided: true };
  if (minPen === top) return { x: cx, y: rect.y - r, collided: true };
  return { x: cx, y: rect.y + rect.h + r, collided: true };
}

export function resolveCircleSegment(
  cx: number,
  cy: number,
  r: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness = 5,
): { x: number; y: number; collided: boolean } {
  const minDist = r + thickness;
  const closest = pointToSegmentDistSq(cx, cy, x1, y1, x2, y2);
  if (closest.d2 >= minDist * minDist) {
    return { x: cx, y: cy, collided: false };
  }
  const d = Math.sqrt(closest.d2);
  if (d > 1e-6) {
    const push = minDist - d;
    return {
      x: cx + ((cx - closest.cx) / d) * push,
      y: cy + ((cy - closest.cy) / d) * push,
      collided: true,
    };
  }
  const n = normalize(-(y2 - y1), x2 - x1);
  return {
    x: cx + n.x * minDist,
    y: cy + n.y * minDist,
    collided: true,
  };
}

export function raySegmentIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { t: number; nx: number; ny: number } | null {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-9) return null;

  const qpx = x1 - ox;
  const qpy = y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;

  if (t < 0 || t > maxDist || u < -0.001 || u > 1.001) return null;

  const len = Math.hypot(sx, sy);
  if (len < 1e-8) return null;
  let nx = -sy / len;
  let ny = sx / len;
  // Double-sided normal: always oppose incoming ray
  if (dx * nx + dy * ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { t, nx, ny };
}

export function rayAABBIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  rect: Rect,
): { t: number; nx: number; ny: number } | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let hitNx = 0;
  let hitNy = 0;

  if (Math.abs(dx) < 1e-9) {
    if (ox < rect.x || ox > rect.x + rect.w) return null;
  } else {
    const invDx = 1 / dx;
    let t1 = (rect.x - ox) * invDx;
    let t2 = (rect.x + rect.w - ox) * invDx;
    let nx = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nx = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitNx = nx;
      hitNy = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-9) {
    if (oy < rect.y || oy > rect.y + rect.h) return null;
  } else {
    const invDy = 1 / dy;
    let t1 = (rect.y - oy) * invDy;
    let t2 = (rect.y + rect.h - oy) * invDy;
    let ny = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      ny = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitNx = 0;
      hitNy = ny;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (tmax < 0 || tmin > maxDist) return null;
  if (tmin < 0) {
    // If tmax <= 1e-6, origin is on the boundary pointing outward; otherwise origin is inside rect!
    if (tmax <= 1e-6) return null;
    return { t: 0, nx: -dx, ny: -dy };
  }
  return { t: tmin, nx: hitNx, ny: hitNy };
}

export function rayArenaBoundsIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  width: number,
  height: number,
): { t: number; nx: number; ny: number } | null {
  let bestT = maxDist + 1;
  let nx = 0;
  let ny = 0;

  if (dx < -1e-9) {
    const t = (0 - ox) / dx;
    if (t >= 0 && t < bestT) {
      bestT = t;
      nx = 1;
      ny = 0;
    }
  } else if (dx > 1e-9) {
    const t = (width - ox) / dx;
    if (t >= 0 && t < bestT) {
      bestT = t;
      nx = -1;
      ny = 0;
    }
  }
  if (dy < -1e-9) {
    const t = (0 - oy) / dy;
    if (t >= 0 && t < bestT) {
      bestT = t;
      nx = 0;
      ny = 1;
    }
  } else if (dy > 1e-9) {
    const t = (height - oy) / dy;
    if (t >= 0 && t < bestT) {
      bestT = t;
      nx = 0;
      ny = -1;
    }
  }

  if (bestT > maxDist) return null;
  return { t: bestT, nx, ny };
}

export function rayArcIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  cx: number,
  cy: number,
  arcRadius: number,
  centerAngle: number,
  halfSpan: number,
): { t: number; nx: number; ny: number } | null {
  // Ray direction (dx, dy) assumed unit length or scaled consistently
  const fx = ox - cx;
  const fy = oy - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-9) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - arcRadius * arcRadius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const candidates = [(-b - sqrtD) / (2 * a), (-b + sqrtD) / (2 * a)];

  let bestT = maxDist + 1;
  let bestNx = 0;
  let bestNy = 0;

  for (const t of candidates) {
    if (t < 0 || t > maxDist || t >= bestT) continue;
    const px = ox + dx * t;
    const py = oy + dy * t;
    const ang = Math.atan2(py - cy, px - cx);
    if (Math.abs(angleDiff(ang, centerAngle)) <= halfSpan) {
      const n = normalize(px - cx, py - cy);
      let nx = n.x;
      let ny = n.y;
      if (dx * nx + dy * ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      bestT = t;
      bestNx = nx;
      bestNy = ny;
    }
  }

  if (bestT > maxDist) return null;
  return { t: bestT, nx: bestNx, ny: bestNy };
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  walls: Rect[],
  gates: GateDef[],
  gatesOpen: Record<string, boolean>,
): boolean {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len = Math.hypot(vx, vy);
  if (len < 1e-4) return true;
  const dx = vx / len;
  const dy = vy / len;

  for (const w of walls) {
    if (rayAABBIntersect(x1, y1, dx, dy, len, w)) return false;
  }
  for (const g of gates) {
    if (gatesOpen[g.id]) continue;
    if (rayAABBIntersect(x1, y1, dx, dy, len, g)) return false;
  }
  return true;
}

export function traceAimPreview(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  maxBounces: number,
  arenaW: number,
  arenaH: number,
  walls: Rect[],
  gates: GateDef[],
  gatesOpen: Record<string, boolean>,
  mirrors: MirrorSeg[],
): TraceSegment[] {
  const segs: TraceSegment[] = [];
  let curX = ox;
  let curY = oy;
  const nDir = normalize(dx, dy);
  let curDx = nDir.x;
  let curDy = nDir.y;
  let rem = maxDist;
  let bounced = false;

  for (let b = 0; b <= maxBounces && rem > 1; b++) {
    let bestT = rem;
    let bestNx = 0;
    let bestNy = 0;
    let hitMirror = false;
    let hitSomething = false;

    const boundHit = rayArenaBoundsIntersect(curX, curY, curDx, curDy, bestT, arenaW, arenaH);
    if (boundHit) {
      bestT = boundHit.t;
      bestNx = boundHit.nx;
      bestNy = boundHit.ny;
      hitSomething = true;
      hitMirror = false;
    }

    for (const w of walls) {
      const h = rayAABBIntersect(curX, curY, curDx, curDy, bestT, w);
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitSomething = true;
        hitMirror = false;
      }
    }

    for (const g of gates) {
      if (gatesOpen[g.id]) continue;
      const h = rayAABBIntersect(curX, curY, curDx, curDy, bestT, g);
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitSomething = true;
        hitMirror = false;
      }
    }

    for (const m of mirrors) {
      const h = raySegmentIntersect(curX, curY, curDx, curDy, bestT, m.x1, m.y1, m.x2, m.y2);
      if (h && h.t < bestT) {
        bestT = h.t;
        bestNx = h.nx;
        bestNy = h.ny;
        hitSomething = true;
        hitMirror = true;
      }
    }

    const endX = curX + curDx * bestT;
    const endY = curY + curDy * bestT;
    segs.push({ x1: curX, y1: curY, x2: endX, y2: endY, bounced });

    if (!hitSomething || !hitMirror || b === maxBounces) break;

    const r = reflectVec(curDx, curDy, bestNx, bestNy);
    const rn = normalize(r.x, r.y);
    curDx = rn.x;
    curDy = rn.y;
    curX = endX + curDx * 0.8;
    curY = endY + curDy * 0.8;
    rem -= bestT;
    bounced = true;
  }

  return segs;
}
