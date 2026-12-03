// effects.js — skid marks, sparks, dust, speed streaks and the GO banner.
// The skid layer is a persistent offscreen canvas the size of the world.
import { makeRng } from './rng.js';

export function makeEffects(worldW, worldH, ox = 0, oy = 0) {
  const skid = document.createElement('canvas');
  skid.width = worldW;
  skid.height = worldH;
  const skidCtx = skid.getContext('2d');
  // ox/oy shift world coordinates into this canvas's space (the same
  // offset the prerendered track canvas uses), so the skid layer lines up.
  const offX = ox;
  const offY = oy;
  return {
    skidCanvas: skid, skidCtx,
    particles: [],
    goUntil: 0,
    goAt: 0,
    lastWheel: new Map(),
    tick: 0,
    rng: makeRng(1234),
    reset() {
      skidCtx.clearRect(0, 0, worldW, worldH);
      this.particles = [];
      this.lastWheel.clear();
      this.goUntil = 0;
      this.tick = 0;
      this.shakeAmount = 0;
      this.rng = makeRng(1234);
    },
    spark(x, y, power) {
      for (let i = 0; i < Math.ceil(power * 3); i++) {
        const a = this.rng() * Math.PI * 2;
        const sp = 60 + this.rng() * 140;
        this.particles.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3, max: 0.3 });
      }
      if (this.particles.length > 300) this.particles.splice(0, this.particles.length - 300);
    },
    shake(amount) {
      // The camera reads this through the shared shake value; stored here.
      this.shakeAmount = Math.max(this.shakeAmount || 0, amount);
    },
    dust(car) {
      const fx = Math.cos(car.heading);
      const fy = Math.sin(car.heading);
      this.particles.push({
        kind: 'dust', x: car.x - fx * 14, y: car.y - fy * 14,
        vx: -fx * 20 + (this.rng() - 0.5) * 40, vy: -fy * 20 + (this.rng() - 0.5) * 40,
        life: 0.8, max: 0.8,
      });
      if (this.particles.length > 300) this.particles.splice(0, this.particles.length - 300);
    },
    skid(car) {
      const fx = Math.cos(car.heading);
      const fy = Math.sin(car.heading);
      const rx = -fy;
      const ry = fx;
      const rearX = car.x - fx * car.spec.len * 0.25;
      const rearY = car.y - fy * car.spec.len * 0.25;
      const last = this.lastWheel.get(car);
      const prev = last && this.tick - last.tick <= 2 ? last.points : null;
      const w = car.spec.wid * 0.32;
      const ctx = this.skidCtx;
      ctx.strokeStyle = 'rgba(20,16,12,0.35)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const x = rearX + rx * w * side + offX;
        const y = rearY + ry * w * side + offY;
        const point = prev?.[(side + 1) / 2];
        if (point && Math.hypot(point.x - x, point.y - y) < 40) {
          ctx.beginPath();
          ctx.moveTo(prev[side === -1 ? 0 : 1].x, prev[side === -1 ? 0 : 1].y);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
      }
      this.lastWheel.set(car, { tick: this.tick, points: [
        { x: rearX + rx * -w + offX, y: rearY + ry * -w + offY },
        { x: rearX + rx * w + offX, y: rearY + ry * w + offY },
      ] });
    },
    plume(car, kind, speed, spread, life) {
      const dx = Math.cos(car.heading);
      const dy = Math.sin(car.heading);
      const rear = car.spec.len / 2 + 2;
      this.particles.push({
        kind, x: car.x - rear * dx, y: car.y - rear * dy,
        vx: -dx * speed + spread * (this.rng() - 0.5),
        vy: -dy * speed + spread * (this.rng() - 0.5), life, max: life,
      });
    },
    flame(car) {
      this.plume(car, 'flame', 120, 60, 0.22);
    },
    boostKick(car) {
      for (let i = 0; i < 8; i++) this.plume(car, 'flame', 140, 180, 0.22);
      this.shake(1.5);
    },
    exhaust(car) {
      this.plume(car, 'puff', 30, 24, 0.9);
    },
    go(now) {
      this.goAt = now;
      this.goUntil = now + 0.8;
    },
    step(dt) {
      this.tick++;
      for (const p of this.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0);
    },
    draw(ctx) {
      for (const p of this.particles) {
        const a = Math.max(0, p.life / p.max);
        if (p.kind === 'spark') {
          ctx.strokeStyle = `rgba(255,${Math.floor(140 + 80 * a)},30,${a})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
        } else {
          const flame = p.kind === 'flame';
          ctx.globalCompositeOperation = flame ? 'lighter' : 'source-over';
          const color = flame ? (a > 0.72 ? '255,211,107' : a > 0.38 ? '255,122,26' : '90,168,255')
            : p.kind === 'puff' ? '200,200,200' : '190,170,130';
          ctx.fillStyle = `rgba(${color},${a * (flame ? 0.45 : 0.35)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, flame ? 3 + a * 5 : 4 + (1 - a) * 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    },
    drawStreaks(ctx, viewW, viewH, ratio, heading, boost, tick) {
      if (!boost && ratio <= 0.7) return;
      const strength = boost ? 1 : (ratio - 0.7) / 0.3;
      const dx = Math.cos(heading);
      const dy = Math.sin(heading);
      const rng = makeRng(104729 * Math.floor(tick / 5) + 197);
      ctx.strokeStyle = `rgba(${boost ? '184,221,255' : '255,255,255'},${0.10 + 0.25 * strength})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < (boost ? 34 : 22); i++) {
        const horizontal = i % 4 < 2;
        const fromFarEdge = i % 2;
        const inset = 150 * rng();
        const x = horizontal ? rng() * viewW : fromFarEdge ? viewW - inset : inset;
        const y = horizontal ? (fromFarEdge ? viewH - inset : inset) : rng() * viewH;
        const len = 40 + strength * 140 * rng();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * len, y - dy * len);
        ctx.stroke();
      }
    },
  };
}
