// All tunable numbers for the game live here.

// Upright phones get a tall board (same number of cells), so each cell is bigger.
const TALL = globalThis.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches;
export const COLS = TALL ? 36 : 48;
export const ROWS = TALL ? 48 : 36;
export const CELL = 16;
export const W = COLS * CELL;
export const H = ROWS * CELL;

export const START_LENGTH = 3;
export const START_LIVES = 3;
export const PLAYER_RESPAWN_MS = 2000;   // wait after a death before the next life
export const COUNTDOWN_MS = 3000;        // 3-2-1 before each life
export const SPAWN_GHOST_MS = 2000;      // spawn protection after "GO!"
export const SHIELD_GRACE_MS = 1000;     // pass-through time after the shield pops
export const ENEMY_RESPAWN_MS = 4000;
export const KILL_POINTS = 5;
export const DROP_LIFETIME = 20000;      // food from dead bodies fades after this
export const STAR_LIFETIME = 9000;

export const COMBO = { windowMs: 3000, min: 3, mult: 2 };

// Points = how many segments the snake grows.
export const FOOD = {
    normal:  { points: 1,  color: '#4ade80' },
    medium:  { points: 3,  color: '#facc15' },
    rare:    { points: 5,  color: '#ef4444' },
    special: { points: 10, color: '#fbbf24' },
    drop:    { points: 1 },
};

export const POWERS = {
    speed:  { icon: '⚡', label: 'Speed boost', color: '#facc15', ms: 5000 },
    shield: { icon: '🛡️', label: 'Shield',      color: '#60a5fa', ms: 0 },      // lasts until it absorbs a hit
    magnet: { icon: '🧲', label: 'Food magnet', color: '#f472b6', ms: 6000, radius: 6 },
    slow:   { icon: '🐢', label: 'Enemy slow',  color: '#67e8f9', ms: 5000 },
};
export const POWERUP = {
    lifetimeMs: 10000,        // how long an uncollected power-up stays
    every: [8000, 15000],     // gap between power-ups
    speedFactor: 0.65,        // player tick interval while boosted
    slowFactor: 2,            // AI move interval while slowed
};

export const BOSS = {
    slot: 99,
    name: 'Titan',
    color: '#b91c1c',
    length: 32,
    hp: 3,                    // tail bites needed to kill it
    chunk: 6,                 // segments torn off per bite
    invulnMs: 1500,           // after a bite, the tail can't be bitten again for this long
    hitPoints: 5,
    killPoints: 50,
    respawnMs: 30000,
    slowness: 1.5,            // moves 1.5x slower than other snakes
};

export const ARENA = {
    everyMs: 12000,           // walls close in one cell this often
    warnMs: 3000,
    minW: 18,
    minH: 14,
    victoryPoints: 50,
};

export const DIFFS = {
    easy: {
        label: 'Easy', mult: 1, enemies: 5, ai: 'wander', boss: false,
        base: 150, min: 95, perSeg: 0.6,
        food: { normal: 26, medium: 7, rare: 3 },
        starEvery: [9000, 16000],
        desc: 'Slow pace · rivals wander around · extra food on the board',
    },
    medium: {
        label: 'Medium', mult: 2, enemies: 7, ai: 'food', boss: false,
        base: 120, min: 72, perSeg: 0.7,
        food: { normal: 18, medium: 5, rare: 2 },
        starEvery: [13000, 22000],
        desc: 'Moderate pace · rivals chase food smartly',
    },
    hard: {
        label: 'Hard', mult: 3, enemies: 10, ai: 'hunt', boss: true,
        base: 95, min: 55, perSeg: 0.7,
        food: { normal: 18, medium: 4, rare: 2 },
        starEvery: [15000, 26000],
        desc: 'Fast pace · rivals sometimes hunt your tail · boss snake',
    },
};

export const PLAYER_NAME = 'You';

export const ENEMIES = [
    { name: 'Viper',  color: '#c084fc' },
    { name: 'Cobra',  color: '#3b82f6' },
    { name: 'Mamba',  color: '#f472b6' },
    { name: 'Python', color: '#fb923c' },
    { name: 'Krait',  color: '#818cf8' },
    { name: 'Adder',  color: '#e879f9' },
    { name: 'Boa',    color: '#94a3b8' },
    { name: 'Taipan', color: '#f5f5f4' },
    { name: 'Racer',  color: '#93c5fd' },
    { name: 'Asp',    color: '#a78bfa' },
];

// Unlocked by your best single-game score (any difficulty).
export const SKINS = [
    { id: 'classic', name: 'Classic', need: 0,    base: '#22d3ee', pattern: 'solid',    colors: ['#22d3ee'] },
    { id: 'ember',   name: 'Ember',   need: 500,  base: '#fb923c', pattern: 'gradient', colors: ['#f97316', '#ec4899'] },
    { id: 'tiger',   name: 'Tiger',   need: 1000, base: '#fbbf24', pattern: 'stripes',  colors: ['#fbbf24', '#b45309'] },
    { id: 'aurora',  name: 'Aurora',  need: 2000, base: '#a78bfa', pattern: 'rainbow',  colors: [] },
];
