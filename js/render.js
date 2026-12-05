import { COLS, ROWS, CELL, W, H, FOOD, POWERS, POWERUP, COMBO, BOSS, ARENA, START_LIVES } from './config.js';
import { B, tailLen, mixHex } from './utils.js';
import { world, isGhost } from './state.js';

let ctx = null;
let bg = null;

export function initRenderer(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // Pre-render the background grid once.
    bg = document.createElement('canvas');
    bg.width = W * dpr;
    bg.height = H * dpr;
    const b = bg.getContext('2d');
    b.scale(dpr, dpr);
    b.fillStyle = '#0b0f19';
    b.fillRect(0, 0, W, H);
    b.fillStyle = 'rgba(255,255,255,0.045)';
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            b.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);
        }
    }
}

/* ---------- helpers ---------- */
function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function starPath(cx, cy, outer, inner, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 ? inner : outer;
        const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
}

function text(str, x, y, { size = 14, weight = 800, color = '#fff', align = 'center', alpha = 1 } = {}) {
    ctx.globalAlpha = alpha;
    ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.globalAlpha = 1;
}

function skinColor(skin, i, n, now) {
    switch (skin.pattern) {
        case 'gradient': return mixHex(skin.colors[0], skin.colors[1], n > 1 ? i / (n - 1) : 0);
        case 'stripes':  return Math.floor(i / 2) % 2 ? skin.colors[1] : skin.colors[0];
        case 'rainbow':  return `hsl(${(now / 8 + i * 24) % 360}, 90%, 62%)`;
        default:         return skin.colors[0];
    }
}

/* ---------- arena walls ---------- */
function drawArena(now) {
    const S = world.S;
    const x0 = B.x0 * CELL, y0 = B.y0 * CELL, x1 = (B.x1 + 1) * CELL, y1 = (B.y1 + 1) * CELL;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.38)';
    ctx.fillRect(0, 0, W, y0);
    ctx.fillRect(0, y1, W, H - y1);
    ctx.fillRect(0, y0, x0, y1 - y0);
    ctx.fillRect(x1, y0, W - x1, y1 - y0);

    // Flash the next ring before it closes.
    if (S.nextShrinkAt !== Infinity && S.time >= S.nextShrinkAt - ARENA.warnMs) {
        ctx.globalAlpha = 0.25 + 0.25 * Math.sin(now / 80);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x0, y0, x1 - x0, CELL);
        ctx.fillRect(x0, y1 - CELL, x1 - x0, CELL);
        ctx.fillRect(x0, y0 + CELL, CELL, y1 - y0 - CELL * 2);
        ctx.fillRect(x1 - CELL, y0 + CELL, CELL, y1 - y0 - CELL * 2);
        ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
}

/* ---------- food & power-ups ---------- */
function drawFood(now) {
    const S = world.S;
    for (const f of S.food.values()) {
        const cx = f.x * CELL + CELL / 2, cy = f.y * CELL + CELL / 2;
        const appear = Math.min(1, (S.time - f.born) / 250);
        const remain = f.expires ? f.expires - S.time : Infinity;
        let alpha = 1;

        if (f.type === 'drop') {
            if (remain < 3000) alpha = Math.max(0, remain / 3000);
            const s = CELL * 0.4 * appear;
            ctx.globalAlpha = 0.85 * alpha;
            ctx.fillStyle = f.color;
            ctx.shadowColor = f.color;
            ctx.shadowBlur = 6;
            roundRect(cx - s / 2, cy - s / 2, s, s, 2);
            ctx.fill();
            continue;
        }
        if (f.bonus && remain < 3000) alpha = Math.max(0.1, remain / 3000);

        if (f.type === 'special') {
            if (!f.bonus && remain < 3000 && Math.sin(now / 70) < -0.2) alpha = 0.3;   // blink before vanishing
            const pulse = 1 + Math.sin(now / 160) * 0.12;
            const outer = CELL * 0.62 * pulse * appear;
            ctx.globalAlpha = alpha * 0.25;
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(cx, cy, CELL * 1.1 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = alpha;
            ctx.shadowColor = '#fbbf24';
            ctx.shadowBlur = 24;
            ctx.fillStyle = Math.sin(now / 120) > 0 ? '#fde047' : '#f59e0b';
            starPath(cx, cy, outer, outer * 0.45, now / 900);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(255,255,255,0.8)';
            ctx.lineWidth = 1;
            ctx.stroke();
            continue;
        }

        const def = FOOD[f.type];
        const pulse = Math.sin(now / 260 + f.x + f.y);
        const base = f.type === 'normal' ? 0.22 : f.type === 'medium' ? 0.3 : 0.34;
        const r = Math.max(0, (CELL * base + pulse * 0.6) * appear);
        ctx.globalAlpha = alpha;
        ctx.shadowColor = def.color;
        ctx.shadowBlur = f.type === 'normal' ? 6 : f.type === 'medium' ? 12 : 18;
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        if (f.type === 'rare') {
            ctx.shadowBlur = 0;
            ctx.globalAlpha = alpha * (0.5 + pulse * 0.3);
            ctx.strokeStyle = def.color;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(cx, cy, r + 3 + pulse, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (f.type !== 'normal') {
            ctx.shadowBlur = 0;
            ctx.globalAlpha = alpha * 0.7;
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(cx - r * 0.35, cy - r * 0.35, r * 0.28, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
}

function drawPowerups(now) {
    const S = world.S;
    for (const p of S.powerups.values()) {
        const def = POWERS[p.type];
        const cx = p.x * CELL + CELL / 2, cy = p.y * CELL + CELL / 2;
        const remain = p.expires - S.time;
        const alpha = remain < 3000 && Math.sin(now / 70) < -0.2 ? 0.35 : 1;
        const bob = Math.sin(now / 200) * 1.5;
        const r = CELL * 0.62;
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.arc(cx, cy + bob, r * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#0b0f19';
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        ctx.shadowColor = def.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(cx, cy + bob, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        text(def.icon, cx, cy + bob + 1, { size: 11, alpha });
    }
}

/* ---------- snakes ---------- */
function drawSnake(s, now) {
    const S = world.S;
    const n = s.body.length;
    const tl = tailLen(s);
    const ghost = isGhost(s);
    let am = ghost ? (Math.sin(now / 60) > 0 ? 0.75 : 0.3) : 1;
    if (s.boss && S.time < s.invulnUntil) am = Math.sin(now / 50) > 0 ? 1 : 0.55;
    const flash = s.boss && S.time - s.hitFlash < 220;
    const slowed = !s.isPlayer && S.time < S.power.slow;

    for (let i = n - 1; i >= 0; i--) {
        const b = s.body[i];
        const x = b.x * CELL, y = b.y * CELL;
        const isHead = i === 0;
        const isTail = !isHead && i >= n - tl;
        const pad = isHead ? 1 : 1.5;

        let color = s.isPlayer ? skinColor(S.skin, i, n, now) : s.color;
        if (flash) color = '#ffffff';
        if (isHead && s.isPlayer) { ctx.shadowColor = S.skin.base; ctx.shadowBlur = 16; }
        ctx.globalAlpha = (isTail ? 0.5 : 1 - (i / n) * 0.3) * am;
        ctx.fillStyle = color;
        roundRect(x + pad, y + pad, CELL - pad * 2, CELL - pad * 2, isHead ? 6 : 4);
        ctx.fill();
        ctx.shadowBlur = 0;

        if (s.boss && !isTail) {
            ctx.globalAlpha = 0.55 * am;
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        if (isTail) {
            // Dashed outline marks the biteable tail.
            ctx.globalAlpha = 0.9 * am;
            ctx.strokeStyle = 'rgba(255,255,255,0.7)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([3, 2]);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
    ctx.globalAlpha = am;

    // Eyes
    const h = s.body[0], d = s.dir;
    const cx = h.x * CELL + CELL / 2, cy = h.y * CELL + CELL / 2;
    const px = -d.y, py = d.x;
    for (const side of [-1, 1]) {
        const ex = cx + d.x * CELL * 0.15 + px * CELL * 0.23 * side;
        const ey = cy + d.y * CELL * 0.15 + py * CELL * 0.23 * side;
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex, ey, CELL * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = s.hunting || s.boss ? '#dc2626' : '#0b0f19';
        ctx.beginPath(); ctx.arc(ex + d.x, ey + d.y, CELL * 0.08, 0, Math.PI * 2); ctx.fill();
    }

    if (slowed) {
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = POWERS.slow.color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.75, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // A pulsing red ring warns you that this snake is hunting your tail.
    if (s.hunting) {
        ctx.globalAlpha = 0.55 + Math.sin(now / 90) * 0.35;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.95, 0, Math.PI * 2);
        ctx.stroke();
    }

    if (s.boss) drawBossCrown(s, cx, cy);

    if (s.isPlayer && S.shield) {
        const pulse = 1 + Math.sin(now / 150) * 0.08;
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = POWERS.shield.color;
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 1.05 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = POWERS.shield.color;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

function drawBossCrown(s, cx, cy) {
    const top = cy - CELL * 1.05;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx - 7, top + 5);
    ctx.lineTo(cx - 7, top - 2);
    ctx.lineTo(cx - 3.5, top + 1.5);
    ctx.lineTo(cx, top - 4);
    ctx.lineTo(cx + 3.5, top + 1.5);
    ctx.lineTo(cx + 7, top - 2);
    ctx.lineTo(cx + 7, top + 5);
    ctx.closePath();
    ctx.fill();
    // HP pips
    for (let i = 0; i < BOSS.hp; i++) {
        ctx.fillStyle = i < s.hp ? '#ef4444' : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(cx - (BOSS.hp - 1) * 4 + i * 8, top - 9, 2.6, 0, Math.PI * 2);
        ctx.fill();
    }
}

/* ---------- on-board HUD ---------- */
function drawCombo() {
    const S = world.S;
    if (S.combo < 2 || S.time > S.comboUntil) return;
    const left = (S.comboUntil - S.time) / COMBO.windowMs;
    const active = S.combo >= COMBO.min;
    const color = active ? '#fde047' : '#e6ebf5';
    ctx.fillStyle = 'rgba(5, 8, 15, 0.6)';
    roundRect(10, 10, 132, 38, 8);
    ctx.fill();
    text(`COMBO ×${S.combo}`, 20, 24, { size: 15, color, align: 'left' });
    text(active ? `${COMBO.mult}× SCORE` : `${COMBO.min - S.combo} more for ${COMBO.mult}×`, 132, 24, { size: 10, weight: 700, color: active ? '#fde047' : '#8b95ab', align: 'right' });
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(20, 38, 112, 4);
    ctx.fillStyle = color;
    ctx.fillRect(20, 38, 112 * left, 4);
}

function drawActivePowers() {
    const S = world.S;
    const items = [];
    if (S.shield) items.push({ def: POWERS.shield, frac: 1, label: 'ready' });
    for (const key of ['speed', 'magnet', 'slow']) {
        const left = S.power[key] - S.time;
        if (left > 0) items.push({ def: POWERS[key], frac: left / POWERS[key].ms, label: `${(left / 1000).toFixed(1)}s` });
    }
    let x = 10;
    const y = H - 34;
    for (const it of items) {
        ctx.fillStyle = 'rgba(5, 8, 15, 0.65)';
        roundRect(x, y, 92, 24, 12);
        ctx.fill();
        ctx.strokeStyle = it.def.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        text(it.def.icon, x + 14, y + 12.5, { size: 12 });
        text(it.label, x + 30, y + 12, { size: 11, weight: 700, color: '#e6ebf5', align: 'left' });
        ctx.fillStyle = it.def.color;
        ctx.fillRect(x + 62, y + 10, 22 * it.frac, 4);
        x += 100;
    }
}

function drawCenterOverlays(now) {
    const S = world.S;

    if (S.countdown > 0) {
        const n = Math.ceil(S.countdown / 1000);
        const frac = (S.countdown % 1000) / 1000;
        ctx.fillStyle = 'rgba(5, 8, 15, 0.45)';
        ctx.fillRect(0, 0, W, H);
        const lifeNo = START_LIVES - S.lives + 1;
        text(S.lives === START_LIVES ? 'Get ready!' : `Life ${lifeNo} of ${START_LIVES}`, W / 2, H / 2 - 70, { size: 18, weight: 700, color: '#8b95ab' });
        text(String(n), W / 2, H / 2, { size: 72 + frac * 40, color: '#ffffff', alpha: 0.4 + frac * 0.6 });
        return;
    }
    if (S.time - S.goAt < 600) {
        const t = (S.time - S.goAt) / 600;
        text('GO!', W / 2, H / 2, { size: 64 + t * 30, color: S.skin.base, alpha: 1 - t });
    }

    if (S.running && !S.player.alive && S.lives > 0) {
        const left = Math.max(0, (S.playerRespawnAt - S.time) / 1000);
        ctx.fillStyle = 'rgba(5, 8, 15, 0.45)';
        ctx.fillRect(0, H / 2 - 52, W, 96);
        text(S.cause, W / 2, H / 2 - 16, { size: 24, color: '#f87171' });
        text(`Next life in ${left.toFixed(1)}s · ${S.lives} ${S.lives === 1 ? 'life' : 'lives'} left`, W / 2, H / 2 + 18, { size: 17, weight: 700, color: '#e6ebf5' });
    }

    if (S.arena && S.running && S.countdown <= 0) {
        const msg = S.nextShrinkAt === Infinity
            ? 'Arena at minimum size'
            : `Walls close in ${Math.max(0, Math.ceil((S.nextShrinkAt - S.time) / 1000))}s`;
        const rivals = S.snakes.filter(s => !s.isPlayer).length;
        text(`${msg} · ${rivals} rival${rivals === 1 ? '' : 's'} left`, W / 2, B.y0 * CELL + 14, {
            size: 12, weight: 700, color: '#fca5a5', alpha: 0.9,
        });
    }
}

/* ---------- main ---------- */
export function render(now) {
    const S = world.S;
    ctx.save();
    if (S && S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
    ctx.drawImage(bg, 0, 0, W, H);
    if (!S) { ctx.restore(); return; }

    if (S.arena) drawArena(now);
    drawFood(now);
    drawPowerups(now);
    for (const s of S.snakes) if (!s.isPlayer) drawSnake(s, now);
    if (S.player.alive) drawSnake(S.player, now);

    for (const p of S.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const t of S.floaters) {
        text(t.text, t.x, t.y, { size: t.size, color: t.color, alpha: Math.max(0, t.life / t.max) });
    }
    ctx.restore();

    drawCombo();
    drawActivePowers();
    drawCenterOverlays(now);
}
