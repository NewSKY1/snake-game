import { CELL } from './config.js';
import { world } from './state.js';

export function burst(gx, gy, color, count, speed) {
    const S = world.S;
    const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.4 + Math.random()) * speed;
        const life = 350 + Math.random() * 450;
        S.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, r: 1.2 + Math.random() * 1.8 });
    }
}

export function floater(gx, gy, text, color, size = 13) {
    world.S.floaters.push({ x: gx * CELL + CELL / 2, y: gy * CELL, text, color, size, life: 1000, max: 1000 });
}

export function updateEffects(dt) {
    const S = world.S;
    const f = dt / 16.67;
    for (const p of S.particles) {
        p.x += p.vx * f; p.y += p.vy * f;
        p.vx *= 0.94; p.vy *= 0.94;
        p.life -= dt;
    }
    S.particles = S.particles.filter(p => p.life > 0);
    for (const t of S.floaters) { t.y -= 0.6 * f; t.life -= dt; }
    S.floaters = S.floaters.filter(t => t.life > 0);
    S.shake = Math.max(0, S.shake - dt * 0.03);
}
