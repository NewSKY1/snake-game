import { COLS, ROWS, FOOD } from './config.js';
import { DIRS, B, idx, inBounds, isOpposite, manhattan, pick, tailLen } from './utils.js';
import { world, isGhost } from './state.js';
import { sfx } from './audio.js';
import { emit } from './events.js';

const blocked = new Uint8Array(COLS * ROWS);   // 1 = deadly cell next tick
const tailOf = new Array(COLS * ROWS);         // snake whose biteable tail is here
const seen = new Uint32Array(COLS * ROWS);
const bfsQueue = new Int32Array(COLS * ROWS);
let stamp = 0;

// Mark every cell that will still be occupied after this tick's move.
export function buildGrids(snakes) {
    blocked.fill(0);
    tailOf.fill(null);
    for (const s of snakes) {
        if (isGhost(s)) continue;   // spawn-protected player can be passed through
        const n = s.body.length;
        const tl = tailLen(s);
        for (let i = 0; i < n; i++) {
            if (i === n - 1 && s.grow === 0) continue; // last segment will vacate
            const b = s.body[i];
            const k = idx(b.x, b.y);
            blocked[k] = 1;
            // After moving, index i becomes i+1, so these cells will be tail cells.
            if (i >= 1 && i >= n - tl - 1) tailOf[k] = s;
        }
    }
}

// How much open space can be reached from (sx, sy)? Stops at `limit`.
function floodCount(sx, sy, limit) {
    stamp++;
    let qh = 0, qt = 0;
    const start = idx(sx, sy);
    bfsQueue[qt++] = start;
    seen[start] = stamp;
    let count = 0;
    while (qh < qt && count < limit) {
        const k = bfsQueue[qh++];
        count++;
        const x = k % COLS, y = (k / COLS) | 0;
        for (const d of DIRS) {
            const nx = x + d.x, ny = y + d.y;
            if (!inBounds(nx, ny)) continue;
            const nk = idx(nx, ny);
            if (seen[nk] === stamp || blocked[nk]) continue;
            seen[nk] = stamp;
            bfsQueue[qt++] = nk;
        }
    }
    return count;
}

// Hard mode only: now and then one snake near the player goes after its tail.
function updateHunt(s, snakes) {
    const S = world.S;
    const p = S.player;
    const target = p.alive && !isGhost(p) ? p : null;
    if (s.hunting && (S.time > s.huntUntil || !target)) {
        s.hunting = false;
        s.huntCooldown = S.time + 12000;
    }
    if (s.hunting || !target || S.time < s.huntCooldown) return;
    if (snakes.some(o => o.hunting)) return;          // one hunter at a time
    const tail = p.body[p.body.length - 1];
    if (manhattan(s.body[0], tail) < 14 && Math.random() < 0.006) {
        s.hunting = true;
        s.huntUntil = S.time + 3500;
        sfx.alert();
        emit('feed', `${s.name} is hunting your tail! 🎯`, 'danger');
    }
}

export function aiDecide(s, snakes) {
    const S = world.S;
    const mode = s.boss ? 'food' : S.D.ai;   // the boss just eats
    const head = s.body[0];
    const len = s.body.length;

    if (mode === 'hunt') updateHunt(s, snakes);
    if (mode === 'wander' && Math.random() < 0.12) {
        s.wander = pick(DIRS.filter(d => !isOpposite(d, s.dir)));
    }

    // Best food: close and valuable.
    let food = null, foodD = Infinity, foodScore = Infinity;
    for (const f of S.food.values()) {
        const d = manhattan(f, head);
        const sc = d - FOOD[f.type].points * 1.2;
        if (sc < foodScore) { foodScore = sc; food = f; foodD = d; }
    }

    let target = null;
    if (mode === 'wander') {
        // Mostly random; only notices food right in front of it.
        if (food && foodD <= 4 && Math.random() < 0.6) target = food;
    } else {
        target = food;
    }
    if (s.hunting && S.player.alive && !(food && foodD <= 2)) {
        const pb = S.player.body;
        target = pb[pb.length - 1];
    }

    let bestDir = s.dir, bestScore = -Infinity;
    for (const d of DIRS) {
        if (isOpposite(d, s.dir)) continue;
        const nx = head.x + d.x, ny = head.y + d.y;
        if (!inBounds(nx, ny)) continue;              // never drive into a wall
        const k = idx(nx, ny);
        const next = { x: nx, y: ny };
        let score = 0;

        const victim = tailOf[k];
        if (victim && victim !== s) {
            // Tail cells are safe. Only Hard snakes go out of their way for them,
            // and they only snipe the player deliberately while hunting.
            if (victim.isPlayer) score += s.hunting ? 80 : -40;
            else if (mode === 'hunt') score += 40;
        } else if (blocked[k]) {
            score -= 10000;                               // certain death
        }

        // Avoid dead ends: prefer moves that leave room to live.
        const need = Math.min(150, len * 2 + 10);
        const space = floodCount(nx, ny, need);
        if (space < len + 2) score -= 3000 - space * 10;
        score += Math.min(space, 40) * 1.5;

        // Avoid cells another head could also move into (head-on crash).
        for (const o of snakes) {
            if (o === s || isGhost(o)) continue;
            if (manhattan(o.body[0], next) <= 1) score -= 200;
        }

        if (target) score -= manhattan(target, next) * (mode === 'wander' ? 3 : 4);
        if (mode === 'wander' && d === s.wander) score += 14;
        if (nx === B.x0 || ny === B.y0 || nx === B.x1 || ny === B.y1) score -= 6;
        if (d === s.dir) score += 2;
        score += Math.random() * (mode === 'wander' ? 10 : 4);

        if (score > bestScore) { bestScore = score; bestDir = d; }
    }
    s.dir = bestDir;
}
