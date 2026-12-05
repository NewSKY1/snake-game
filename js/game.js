import {
    COLS, ROWS, START_LENGTH, START_LIVES, PLAYER_RESPAWN_MS, COUNTDOWN_MS, SPAWN_GHOST_MS,
    SHIELD_GRACE_MS, ENEMY_RESPAWN_MS, KILL_POINTS, DROP_LIFETIME, STAR_LIFETIME, COMBO,
    FOOD, POWERS, POWERUP, BOSS, ARENA, DIFFS, PLAYER_NAME, ENEMIES, SKINS,
} from './config.js';
import {
    DIRS, RIGHT, B, resetBounds, boundsW, boundsH, idx, inBounds, isOpposite, same,
    manhattan, randIn, pick, randCell, tailLen,
} from './utils.js';
import { world, makeSnake, isGhost } from './state.js';
import { buildGrids, aiDecide } from './ai.js';
import { sfx } from './audio.js';
import { emit } from './events.js';
import { burst, floater } from './effects.js';
import { getMaxEver, setMaxEver } from './storage.js';

/* =========================================================
   SETUP
   ========================================================= */
export function newGame(diffKey, arena, skin) {
    resetBounds();
    const D = DIFFS[diffKey];
    const S = world.S = {
        diffKey, D, arena, skin,
        snakes: [],
        food: new Map(),
        powerups: new Map(),
        tick: 0,
        time: 0,                    // game clock (ms); frozen while paused or counting down
        acc: 0,
        running: true,
        paused: false,
        over: false,
        victory: false,
        score: 0,
        foodPoints: 0,
        kills: 0,
        lives: START_LIVES,
        maxLength: START_LENGTH,
        countdown: COUNTDOWN_MS,
        goAt: -1e9,
        ghostUntil: 0,
        playerRespawnAt: 0,
        cause: '',
        enemyRespawns: [],
        nextStarAt: randIn(D.starEvery),
        nextPowerAt: randIn(POWERUP.every),
        power: { speed: 0, magnet: 0, slow: 0 },
        shield: false,
        combo: 0,
        comboUntil: 0,
        nextShrinkAt: arena ? ARENA.everyMs : Infinity,
        shrinkWarned: false,
        particles: [],
        floaters: [],
        shake: 0,
    };

    const px = 8, py = Math.floor(ROWS / 2);
    const body = [];
    for (let i = 0; i < START_LENGTH; i++) body.push({ x: px - i, y: py });
    S.player = makeSnake(body, RIGHT, { name: PLAYER_NAME, color: skin.base }, true, -1);
    S.snakes.push(S.player);
    emit('newgame');

    for (let i = 0; i < D.enemies; i++) {
        if (!spawnEnemy(i)) S.enemyRespawns.push({ slot: i, at: 0 });
    }
    if (D.boss && !spawnEnemy(BOSS.slot)) S.enemyRespawns.push({ slot: BOSS.slot, at: 0 });

    topUpFood();
    sfx.beep();
    emit('hud');
}

function occupancySet() {
    const set = new Set();
    for (const s of world.S.snakes) if (s.alive) for (const b of s.body) set.add(idx(b.x, b.y));
    return set;
}

function freeCell(occ) {
    const S = world.S;
    for (let t = 0; t < 80; t++) {
        const c = randCell();
        const k = idx(c.x, c.y);
        if (occ.has(k) || S.food.has(k) || S.powerups.has(k)) continue;
        return c;
    }
    return null;
}

function spawnFood(type, occ, expires = 0) {
    const c = freeCell(occ);
    if (!c) return false;
    world.S.food.set(idx(c.x, c.y), { x: c.x, y: c.y, type, born: world.S.time, expires });
    return true;
}

// Keep a fixed amount of each regular food type on the board, so when one
// is eaten another of the same type appears elsewhere. Scales with arena size.
function topUpFood() {
    const S = world.S;
    const counts = { normal: 0, medium: 0, rare: 0 };
    for (const f of S.food.values()) if (!f.bonus && f.type in counts) counts[f.type]++;
    const scale = (boundsW() * boundsH()) / (COLS * ROWS);
    const occ = occupancySet();
    for (const type in S.D.food) {
        const target = Math.max(1, Math.round(S.D.food[type] * scale));
        for (let n = counts[type]; n < target; n++) if (!spawnFood(type, occ)) break;
    }
}

// Find a safe place for a 3-segment snake, as far as possible from danger.
function findSpawn(avoidHeads, minDist) {
    const occ = occupancySet();
    let best = null, bestScore = -1;
    for (let t = 0; t < 250; t++) {
        const dir = DIRS[Math.floor(Math.random() * 4)];
        const x = B.x0 + 4 + Math.floor(Math.random() * Math.max(1, boundsW() - 8));
        const y = B.y0 + 4 + Math.floor(Math.random() * Math.max(1, boundsH() - 8));

        let ok = true;
        const body = [];
        for (let i = 0; i < START_LENGTH && ok; i++) {
            const bx = x - dir.x * i, by = y - dir.y * i;
            if (!inBounds(bx, by) || occ.has(idx(bx, by))) ok = false;
            else body.push({ x: bx, y: by });
        }
        for (let i = 1; i <= 5 && ok; i++) {
            const ax = x + dir.x * i, ay = y + dir.y * i;
            if (!inBounds(ax, ay) || occ.has(idx(ax, ay))) ok = false;
        }
        if (!ok) continue;

        let d = 99;
        for (const h of avoidHeads) d = Math.min(d, manhattan(h, { x, y }));
        if (d < minDist) continue;
        if (d > bestScore) { bestScore = d; best = { body, dir }; }
        if (d >= 99 || t > 60) break;   // good enough
    }
    return best;
}

function clearCells(body) {
    const S = world.S;
    for (const b of body) { const k = idx(b.x, b.y); S.food.delete(k); S.powerups.delete(k); }
}

function spawnEnemy(slot) {
    const S = world.S;
    const isBoss = slot === BOSS.slot;
    const avoid = S.player && S.player.alive ? [S.player.body[0]] : [];
    const spot = findSpawn(avoid, isBoss ? 16 : 12);
    if (!spot) return false;
    clearCells(spot.body);
    const s = makeSnake(spot.body, spot.dir, isBoss ? BOSS : ENEMIES[slot], false, slot);
    s.huntCooldown = S.time + 5000;
    if (isBoss) {
        s.boss = true;
        s.hp = BOSS.hp;
        s.grow = BOSS.length - START_LENGTH;   // grows out to full length over the first moves
        emit('feed', `${BOSS.name} the boss has entered the arena 👑`, 'boss');
    }
    S.snakes.push(s);
    return true;
}

function respawnPlayer() {
    const S = world.S;
    const heads = S.snakes.filter(s => s.alive).map(s => s.body[0]);
    const spot = findSpawn(heads, 6);
    if (!spot) { S.playerRespawnAt = S.time + 200; return; }
    clearCells(spot.body);
    S.player = makeSnake(spot.body, spot.dir, { name: PLAYER_NAME, color: S.skin.base }, true, -1);
    S.snakes.push(S.player);
    S.countdown = COUNTDOWN_MS;   // 3-2-1 before the new life
    S.acc = 0;
    sfx.beep();
    const h = spot.body[0];
    burst(h.x, h.y, S.skin.base, 20, 2.5);
    emit('hud');
}

/* =========================================================
   FRAME UPDATE
   ========================================================= */
export function update(dt) {
    const S = world.S;

    if (S.countdown > 0) {
        const before = Math.ceil(S.countdown / 1000);
        S.countdown -= dt;
        if (S.countdown <= 0) {
            S.countdown = 0;
            S.goAt = S.time;
            S.ghostUntil = S.time + SPAWN_GHOST_MS;
            S.acc = 0;
            sfx.go();
        } else if (Math.ceil(S.countdown / 1000) !== before) {
            sfx.beep();
        }
        return;
    }

    S.time += dt;
    S.acc += dt;

    if (!S.player.alive && S.lives > 0 && S.time >= S.playerRespawnAt) {
        respawnPlayer();
        return;
    }

    let iv = tickInterval();
    while (S.acc >= iv && S.running && S.countdown <= 0) {
        S.acc -= iv;
        step(iv);
        iv = tickInterval();
    }
}

export function queueDir(d) {
    const S = world.S;
    if (!S || !S.running || S.paused || !S.player.alive) return;
    const p = S.player;
    const last = p.queue.length ? p.queue[p.queue.length - 1] : p.dir;
    if (d === last || isOpposite(d, last)) return;
    if (p.queue.length < 3) p.queue.push(d);
}

function baseInterval() {
    // Speeds up slightly as the player grows.
    const S = world.S, D = S.D;
    const len = S.player.alive ? S.player.body.length : START_LENGTH;
    return Math.max(D.min, D.base - (len - START_LENGTH) * D.perSeg);
}

function tickInterval() {
    const S = world.S;
    const boosted = S.player.alive && S.time < S.power.speed;
    return baseInterval() * (boosted ? POWERUP.speedFactor : 1);
}

/* =========================================================
   GAME TICK
   ========================================================= */
const possessive = s => (s.isPlayer ? 'your' : `${s.name}'s`);
const objectName = s => (s.isPlayer ? 'you' : s.name);

function step(iv) {
    const S = world.S;
    S.tick++;

    if (S.arena) {
        if (!S.shrinkWarned && S.time >= S.nextShrinkAt - ARENA.warnMs) {
            S.shrinkWarned = true;
            sfx.alert();
            emit('feed', '⚠️ The walls are closing in!', 'danger');
        }
        if (S.time >= S.nextShrinkAt) shrinkArena();
        if (!S.running) return;
    }

    const snakes = S.snakes.filter(s => s.alive);

    // 1. Who moves this tick? The player moves every tick; AI snakes move at
    //    their own pace (the boss is slower, the slow power-up halves them).
    const base = baseInterval();
    const slowed = S.time < S.power.slow;
    const movers = [];
    for (const s of snakes) {
        if (s.isPlayer) { movers.push(s); continue; }
        const eiv = base * (s.boss ? BOSS.slowness : 1) * (slowed ? POWERUP.slowFactor : 1);
        s.budget = Math.min(1.5, s.budget + iv / eiv);
        if (s.budget >= 0.999) { s.budget -= 1; movers.push(s); }
    }
    const moved = new Set(movers);

    // 2. Decide directions
    buildGrids(snakes);
    for (const s of movers) {
        if (s.isPlayer) {
            while (s.queue.length) {
                const d = s.queue.shift();
                if (!isOpposite(d, s.dir)) { s.dir = d; break; }
            }
        } else {
            aiDecide(s, snakes);
        }
    }

    // 3. Move
    const P = moved.has(S.player) ? S.player : null;
    const prevBody = P ? P.body.slice() : null;
    const prevGrow = P ? P.grow : 0;
    for (const s of movers) {
        const h = s.body[0];
        s.body.unshift({ x: h.x + s.dir.x, y: h.y + s.dir.y });
        if (s.grow > 0) s.grow--;
        else s.body.pop();
    }
    if (P && S.time < S.power.speed && S.tick % 2 === 0) {
        const t = P.body[P.body.length - 1];
        burst(t.x, t.y, S.skin.base, 2, 0.8);
    }

    // 4. Resolve collisions
    const dead = new Set();
    const killer = new Map();   // victim -> killer
    const causes = new Map();   // player death message
    const feed = new Map();     // kill feed message per victim
    const bossHits = [];
    const kill = (s, cause, msg) => {
        dead.add(s);
        if (!causes.has(s)) causes.set(s, cause);
        if (!feed.has(s)) feed.set(s, msg);
    };

    for (const s of movers) {
        const h = s.body[0];

        if (!inBounds(h.x, h.y)) {
            kill(s, 'You crashed into the wall.', `${s.name} hit the wall`);
            continue;
        }
        let selfHit = false;
        for (let i = 1; i < s.body.length; i++) {
            if (same(h, s.body[i])) { selfHit = true; break; }
        }
        if (selfHit) {
            kill(s, 'You bit your own body.', `${s.name} bit ${s.isPlayer ? 'yourself' : 'itself'}`);
            continue;
        }

        for (const o of snakes) {
            if (o === s || isGhost(s) || isGhost(o)) continue;
            if (same(h, o.body[0])) {
                if (moved.has(o)) {
                    kill(s, `Head-on collision with ${o.name}.`, `${s.name} and ${objectName(o)} collided head-on`);
                    kill(o, `Head-on collision with ${s.name}.`, `${s.name} and ${objectName(o)} collided head-on`);
                } else {
                    kill(s, `You hit ${o.name}'s head.`, `${s.name} crashed into ${objectName(o)}`);
                }
                continue;
            }
            const n = o.body.length, tl = tailLen(o);
            for (let i = 1; i < n; i++) {
                if (!same(h, o.body[i])) continue;
                if (i >= n - tl) {
                    // Bit the tail: the other snake dies (the boss takes several bites).
                    if (o.boss) {
                        if (S.time >= o.invulnUntil) bossHits.push({ boss: o, biter: s });
                    } else {
                        kill(o, `${s.name} bit your tail.`, `${s.name} bit ${possessive(o)} tail`);
                        if (!killer.has(o)) killer.set(o, s);
                    }
                } else {
                    // Bit the middle of the body: the biter dies.
                    kill(s, `You hit ${o.name}'s body. Only tails are safe to bite.`, `${s.name} crashed into ${objectName(o)}`);
                }
                break;
            }
        }
    }

    // 5. Shield bubble: absorbs one lethal hit
    if (dead.has(S.player) && S.shield && S.player.alive) {
        const p = S.player;
        dead.delete(p); killer.delete(p); causes.delete(p); feed.delete(p);
        S.shield = false;
        S.ghostUntil = S.time + SHIELD_GRACE_MS;
        const h = p.body[0];
        const selfHit = p.body.some((b, i) => i > 0 && same(b, h));
        if (prevBody && (!inBounds(h.x, h.y) || selfHit)) {
            // Undo the move and turn away from the wall / own body.
            p.body = prevBody;
            p.grow = prevGrow;
            const ph = p.body[0];
            const opts = DIRS.filter(d => d !== p.dir && !isOpposite(d, p.dir) &&
                inBounds(ph.x + d.x, ph.y + d.y) &&
                !p.body.some(b => b.x === ph.x + d.x && b.y === ph.y + d.y));
            if (opts.length) p.dir = pick(opts);
            p.queue = [];
        }
        const hh = p.body[0];
        burst(hh.x, hh.y, POWERS.shield.color, 24, 3);
        floater(hh.x, hh.y, 'SHIELD!', POWERS.shield.color, 15);
        sfx.shieldPop();
        emit('feed', 'Your shield absorbed a hit 🛡️', 'you');
    }

    // 6. Boss bites: tear off a chunk of tail; the last bite kills it
    const bitten = new Set();
    for (const { boss, biter } of bossHits) {
        if (bitten.has(boss) || dead.has(boss) || dead.has(biter)) continue;
        bitten.add(boss);
        boss.hp--;
        boss.invulnUntil = S.time + BOSS.invulnMs;
        boss.hitFlash = S.time;
        const cut = Math.min(BOSS.chunk, boss.body.length - START_LENGTH);
        const removed = cut > 0 ? boss.body.splice(boss.body.length - cut, cut) : [];
        dropFood(removed, 'medium', new Set());
        const at = biter.body[0];
        burst(at.x, at.y, BOSS.color, 22, 3);
        S.shake = Math.max(S.shake, 4);
        sfx.bossHit();
        if (biter.isPlayer) addScore(BOSS.hitPoints, at.x, at.y, '#ffffff', ' HIT');
        if (boss.hp <= 0) {
            dead.add(boss);
            killer.set(boss, biter);
            feed.set(boss, `${biter.name} slew ${boss.name} 👑`);
        } else {
            emit('feed', `${biter.name} bit ${boss.name}'s tail (${BOSS.hp - boss.hp}/${BOSS.hp}) 🩸`, biter.isPlayer ? 'you' : '');
        }
    }

    // 7. Eat food and grab power-ups (only snakes that survived)
    for (const s of movers) {
        if (dead.has(s)) continue;
        const h = s.body[0];
        const k = idx(h.x, h.y);

        if (s.isPlayer && S.powerups.has(k)) {
            const pu = S.powerups.get(k);
            S.powerups.delete(k);
            activatePower(pu.type, h);
        }

        const f = S.food.get(k);
        if (!f) continue;
        S.food.delete(k);
        const pts = FOOD[f.type].points;
        const color = f.color || FOOD[f.type].color;
        s.grow += pts;
        burst(h.x, h.y, color, f.type === 'special' ? 30 : 4 + pts * 2, f.type === 'special' ? 3.5 : 1.6);
        if (f.type === 'special' && !f.bonus) S.nextStarAt = S.time + randIn(S.D.starEvery);
        if (s.isPlayer) {
            S.combo = S.time <= S.comboUntil ? S.combo + 1 : 1;
            S.comboUntil = S.time + COMBO.windowMs;
            if (S.combo >= 2) sfx.combo(S.combo);
            if (S.combo === COMBO.min) floater(h.x, h.y - 1, `COMBO ×${COMBO.mult}!`, '#fde047', 16);
            S.foodPoints += pts;
            addScore(pts, h.x, h.y, color, f.type === 'special' ? ' ⭐' : '', true);
            sfx.eat(f.type);
            if (f.type === 'special') S.shake = Math.max(S.shake, 6);
        }
    }

    // 8. Dead snakes turn into food
    processDeaths(dead, killer, causes, feed);
    if (!S.running) return;

    // 9. Magnet pulls nearby food toward the player
    if (S.player.alive && S.time < S.power.magnet) applyMagnet(S.player);

    // 10. Upkeep: expire old items, refill food, maybe drop a star or power-up
    if (S.combo && S.time > S.comboUntil) S.combo = 0;
    let hasStar = false;
    for (const [k, f] of S.food) {
        if (f.expires && S.time >= f.expires) {
            S.food.delete(k);
            if (f.type === 'special' && !f.bonus) S.nextStarAt = S.time + randIn(S.D.starEvery);
        } else if (f.type === 'special' && !f.bonus) hasStar = true;
    }
    topUpFood();
    if (!hasStar && S.time >= S.nextStarAt) {
        if (spawnFood('special', occupancySet(), S.time + STAR_LIFETIME)) S.nextStarAt = Infinity;
    }
    for (const [k, pu] of S.powerups) {
        if (S.time >= pu.expires) { S.powerups.delete(k); S.nextPowerAt = S.time + randIn(POWERUP.every); }
    }
    if (!S.powerups.size && S.time >= S.nextPowerAt) spawnPowerup();

    // 11. Respawn enemies (in arena mode only the ones that never got placed)
    S.enemyRespawns = S.enemyRespawns.filter(r => {
        if (S.time < r.at) return true;
        if (spawnEnemy(r.slot)) return false;
        r.at = S.time + 500;
        return true;
    });

    checkVictory();
    if (S.player.alive) S.maxLength = Math.max(S.maxLength, S.player.body.length + S.player.grow);
    emit('hud');
}

/* =========================================================
   DEATHS, SCORE, LIVES
   ========================================================= */
function dropFood(cells, type, occ, color) {
    const S = world.S;
    if (!occ.size) for (const k of occupancySet()) occ.add(k);
    for (const b of cells) {
        if (!inBounds(b.x, b.y)) continue;
        const k = idx(b.x, b.y);
        if (S.food.has(k) || occ.has(k)) continue;
        S.food.set(k, { x: b.x, y: b.y, type, color, bonus: true, born: S.time, expires: S.time + DROP_LIFETIME });
    }
}

function processDeaths(dead, killer, causes, feed) {
    const S = world.S;
    if (!dead.size) return;

    const occ = new Set();
    for (const s of S.snakes) if (s.alive && !dead.has(s)) for (const b of s.body) occ.add(idx(b.x, b.y));
    const messages = new Map();

    for (const s of dead) {
        s.alive = false;
        s.hunting = false;
        if (s.boss) {
            // A big pile: medium food along the body, rare every few cells, a star at the head.
            const rares = s.body.filter((_, i) => i % 4 === 0);
            const mediums = s.body.filter((_, i) => i % 4 !== 0);
            const h = s.body[0];
            if (inBounds(h.x, h.y) && !occ.has(idx(h.x, h.y))) {
                S.food.set(idx(h.x, h.y), { x: h.x, y: h.y, type: 'special', bonus: true, born: S.time, expires: S.time + DROP_LIFETIME });
            }
            dropFood(rares, 'rare', occ);
            dropFood(mediums, 'medium', occ);
        } else {
            dropFood(s.body, 'drop', occ, s.color);
        }
        const h = s.body[0];
        const hx = Math.max(B.x0, Math.min(B.x1, h.x)), hy = Math.max(B.y0, Math.min(B.y1, h.y));
        burst(hx, hy, s.color, s.boss ? 60 : 28, s.boss ? 5 : 3.5);

        const k = killer.get(s);
        const msg = feed.get(s);
        if (msg) {
            const involved = s.isPlayer || (k && k.isPlayer);
            messages.set(msg, s.isPlayer ? 'danger' : involved ? 'you' : s.boss ? 'boss' : '');
        }

        if (k && k.isPlayer && !dead.has(k)) {
            S.kills++;
            addScore(s.boss ? BOSS.killPoints : KILL_POINTS, hx, hy, '#ffffff', s.boss ? ' BOSS' : ' KILL');
            sfx.kill();
            if (s.boss) S.shake = Math.max(S.shake, 10);
        } else if (!s.isPlayer) {
            sfx.pop();
        }

        if (s.isPlayer) playerDied(causes.get(s) || 'You died.', hx, hy);
        else if (!S.arena) S.enemyRespawns.push({ slot: s.slot, at: S.time + (s.boss ? BOSS.respawnMs : ENEMY_RESPAWN_MS) });
    }
    S.snakes = S.snakes.filter(s => s.alive);
    for (const [msg, kind] of messages) emit('feed', `${msg} ☠️`, kind);
    emit('hud');
}

function addScore(base, gx, gy, color, suffix, isFood = false) {
    const S = world.S;
    const comboMult = isFood && S.combo >= COMBO.min ? COMBO.mult : 1;
    const gained = base * S.D.mult * comboMult;
    S.score += gained;
    floater(gx, gy, `+${gained}${suffix}`, color);

    // Skin unlocks
    const prev = getMaxEver();
    if (S.score > prev) {
        for (const skin of SKINS) {
            if (skin.need > prev && skin.need <= S.score) {
                sfx.unlock();
                emit('unlock', skin);
            }
        }
        setMaxEver(S.score);
    }
}

function playerDied(cause, gx, gy) {
    const S = world.S;
    S.lives--;
    S.cause = cause;
    S.shake = 10;
    S.player.queue = [];
    S.power = { speed: 0, magnet: 0, slow: 0 };
    S.shield = false;
    S.combo = 0;
    sfx.death();
    emit('lifelost');
    if (S.lives <= 0) {
        endGame(false);
    } else {
        floater(gx, gy, '-1 ❤️', '#f87171', 15);
        S.playerRespawnAt = S.time + PLAYER_RESPAWN_MS;
    }
}

function checkVictory() {
    const S = world.S;
    if (!S.arena || !S.running) return;
    if (S.snakes.some(s => !s.isPlayer) || S.enemyRespawns.length) return;
    const h = S.player.alive ? S.player.body[0] : { x: COLS / 2, y: ROWS / 2 };
    addScore(ARENA.victoryPoints, h.x, h.y, '#fde047', ' WIN');
    S.cause = 'Last snake standing!';
    endGame(true);
}

function endGame(victory) {
    const S = world.S;
    S.running = false;
    S.over = true;
    S.victory = victory;
    if (victory) sfx.victory();
    emit('gameover');
}

/* =========================================================
   POWER-UPS
   ========================================================= */
function spawnPowerup() {
    const S = world.S;
    const c = freeCell(occupancySet());
    if (!c) return;
    const type = pick(Object.keys(POWERS));
    S.powerups.set(idx(c.x, c.y), { x: c.x, y: c.y, type, born: S.time, expires: S.time + POWERUP.lifetimeMs });
    S.nextPowerAt = Infinity;
}

function activatePower(type, at) {
    const S = world.S;
    const def = POWERS[type];
    if (type === 'shield') S.shield = true;
    else S.power[type] = S.time + def.ms;
    S.nextPowerAt = S.time + randIn(POWERUP.every);
    burst(at.x, at.y, def.color, 24, 2.5);
    floater(at.x, at.y, `${def.icon} ${def.label.toUpperCase()}`, def.color, 14);
    sfx.power();
    emit('feed', `You grabbed ${def.label} ${def.icon}`, 'you');
}

function applyMagnet(p) {
    const S = world.S;
    const h = p.body[0];
    const occ = occupancySet();
    const near = [...S.food.values()]
        .filter(f => { const d = manhattan(f, h); return d > 1 && d <= POWERS.magnet.radius; })
        .sort((a, b) => manhattan(a, h) - manhattan(b, h));
    for (const f of near) {
        const dx = Math.sign(h.x - f.x), dy = Math.sign(h.y - f.y);
        const opts = [];
        if (dx) opts.push({ x: f.x + dx, y: f.y });
        if (dy) opts.push({ x: f.x, y: f.y + dy });
        if (Math.abs(h.y - f.y) > Math.abs(h.x - f.x)) opts.reverse();
        for (const o of opts) {
            const k2 = idx(o.x, o.y);
            if (S.food.has(k2) || occ.has(k2)) continue;
            S.food.delete(idx(f.x, f.y));
            f.x = o.x; f.y = o.y;
            S.food.set(k2, f);
            break;
        }
    }
}

/* =========================================================
   SHRINKING ARENA
   ========================================================= */
function shrinkArena() {
    const S = world.S;
    if (boundsW() - 2 < ARENA.minW || boundsH() - 2 < ARENA.minH) {
        S.nextShrinkAt = Infinity;
        return;
    }
    B.x0++; B.y0++; B.x1--; B.y1--;
    S.nextShrinkAt = S.time + ARENA.everyMs;
    S.shrinkWarned = false;
    S.shake = Math.max(S.shake, 5);
    sfx.rumble();

    for (const [k, f] of S.food) if (!inBounds(f.x, f.y)) S.food.delete(k);
    for (const [k, p] of S.powerups) if (!inBounds(p.x, p.y)) S.powerups.delete(k);

    // Heads caught in the wall are crushed; bodies caught in it are cut off.
    const dead = new Set(), causes = new Map(), feed = new Map();
    for (const s of S.snakes) {
        if (!s.alive) continue;
        const i = s.body.findIndex(b => !inBounds(b.x, b.y));
        if (i === -1) continue;
        if (i === 0) {
            dead.add(s);
            causes.set(s, 'The closing wall crushed you.');
            feed.set(s, `${s.name} ${s.isPlayer ? 'were' : 'was'} crushed by the wall`);
        } else {
            s.body = s.body.slice(0, i);
        }
    }
    processDeaths(dead, new Map(), causes, feed);
    checkVictory();
}
