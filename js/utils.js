import { COLS, ROWS } from './config.js';

export const UP = { x: 0, y: -1 };
export const DOWN = { x: 0, y: 1 };
export const LEFT = { x: -1, y: 0 };
export const RIGHT = { x: 1, y: 0 };
export const DIRS = [UP, DOWN, LEFT, RIGHT];

// Playable area. It shrinks in arena mode; cells outside it are walls.
export const B = { x0: 0, y0: 0, x1: COLS - 1, y1: ROWS - 1 };
export function resetBounds() {
    B.x0 = 0; B.y0 = 0; B.x1 = COLS - 1; B.y1 = ROWS - 1;
}
export const boundsW = () => B.x1 - B.x0 + 1;
export const boundsH = () => B.y1 - B.y0 + 1;

export const idx = (x, y) => y * COLS + x;
export const inBounds = (x, y) => x >= B.x0 && y >= B.y0 && x <= B.x1 && y <= B.y1;
export const isOpposite = (a, b) => a.x === -b.x && a.y === -b.y;
export const same = (a, b) => a.x === b.x && a.y === b.y;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const randIn = ([a, b]) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export function randCell() {
    return {
        x: B.x0 + Math.floor(Math.random() * boundsW()),
        y: B.y0 + Math.floor(Math.random() * boundsH()),
    };
}

// The last few segments of a snake are its "tail": the only part
// that can be safely bitten. Longer snakes have longer tails.
export const tailLen = s => Math.max(1, Math.min(4, Math.floor(s.body.length / 3)));

const rgbCache = new Map();
function hexToRgb(hex) {
    if (!rgbCache.has(hex)) {
        const n = parseInt(hex.slice(1), 16);
        rgbCache.set(hex, [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
    }
    return rgbCache.get(hex);
}
export function mixHex(a, b, t) {
    const A = hexToRgb(a), C = hexToRgb(b);
    const m = i => Math.round(A[i] + (C[i] - A[i]) * t);
    return `rgb(${m(0)},${m(1)},${m(2)})`;
}
