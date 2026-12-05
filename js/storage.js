import { DIFFS } from './config.js';

const PREFIX = 'snakeArena.';

function get(key, fallback) {
    try {
        const v = localStorage.getItem(PREFIX + key);
        return v === null ? fallback : v;
    } catch (e) {
        return fallback;
    }
}

function set(key, value) {
    try { localStorage.setItem(PREFIX + key, String(value)); } catch (e) { /* storage unavailable */ }
}

/* ---------- Settings ---------- */
export function loadSettings() {
    const diff = get('diff', 'medium');
    return {
        diff: DIFFS[diff] ? diff : 'medium',
        arena: get('arena', '0') === '1',
        skin: get('skin', 'classic'),
        muted: get('muted', '0') === '1',
    };
}

export function saveSettings(s) {
    set('diff', s.diff);
    set('arena', s.arena ? 1 : 0);
    set('skin', s.skin);
    set('muted', s.muted ? 1 : 0);
}

/* ---------- Leaderboard (top 5 per difficulty and mode) ---------- */
const topKey = (diff, arena) => `top.${diff}${arena ? '.arena' : ''}`;

export function getTop(diff, arena) {
    try {
        const list = JSON.parse(get(topKey(diff, arena), '[]'));
        return Array.isArray(list) ? list : [];
    } catch (e) {
        return [];
    }
}

// Returns the updated top 5 and where the new entry landed (-1 if it didn't make it).
export function recordScore(diff, arena, entry) {
    const list = getTop(diff, arena);
    list.push(entry);
    list.sort((a, b) => b.score - a.score || a.date - b.date);
    const top = list.slice(0, 5);
    set(topKey(diff, arena), JSON.stringify(top));
    return { top, rank: top.indexOf(entry) };
}

export const bestFor = (diff, arena) => (getTop(diff, arena)[0] || {}).score || 0;

/* ---------- Skin unlocks (best single-game score ever) ---------- */
export const getMaxEver = () => parseInt(get('maxScore', '0'), 10) || 0;
export const setMaxEver = v => set('maxScore', v);
