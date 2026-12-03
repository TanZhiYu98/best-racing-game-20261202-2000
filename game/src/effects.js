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
    rng: makeRng(1234),
    reset() {
      skidCtx.clearRect(0, 0, worldW, worldH);
      this.particles = [];
      this.lastWheel.clear();
      this.goUntil = 0;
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
      const prev = this.lastWheel.get(car);
      const w = car.spec.wid * 0.32;
      const ctx = this.skidCtx;
      ctx.strokeStyle = 'rgba(20,16,12,0.35)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const x = rearX + rx * w * side + offX;
        const y = rearY + ry * w * side + offY;
        if (prev) {
          ctx.beginPath();
          ctx.moveTo(prev[side === -1 ? 0 : 1].x, prev[side === -1 ? 0 : 1].y);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
      }
      this.lastWheel.set(car, [
        { x: rearX + rx * -w + offX, y: rearY + ry * -w + offY },
        { x: rearX + rx * w + offX, y: rearY + ry * w + offY },
      ]);
    },
    go(now) {
      this.goAt = now;
      this.goUntil = now + 0.8;
    },
    step(dt) {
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
          ctx.fillStyle = `rgba(190,170,130,${a * 0.5})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4 + (1 - a) * 10, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    drawStreaks(ctx, viewW, viewH, ratio) {
      if (ratio <= 0.7) return;
      const n = 24;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        const edge = i % 4;
        const t = (i * 97) % 100 / 100;
        const len = 30 + ratio * 90;
        ctx.beginPath();
        if (edge === 0) { ctx.moveTo(t * viewW, 0); ctx.lineTo(t * viewW, len); }
        if (edge === 1) { ctx.moveTo(t * viewW, viewH); ctx.lineTo(t * viewW, viewH - len); }
        if (edge === 2) { ctx.moveTo(0, t * viewH); ctx.lineTo(len, t * viewH); }
        if (edge === 3) { ctx.moveTo(viewW, t * viewH); ctx.lineTo(viewW - len, t * viewH); }
        ctx.stroke();
      }
    },
  };
}
