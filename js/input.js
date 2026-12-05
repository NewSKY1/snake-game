import { UP, DOWN, LEFT, RIGHT } from './utils.js';

const KEYMAP = {
    ArrowUp: UP, KeyW: UP,
    ArrowDown: DOWN, KeyS: DOWN,
    ArrowLeft: LEFT, KeyA: LEFT,
    ArrowRight: RIGHT, KeyD: RIGHT,
};
const DIFF_KEYS = {
    Digit1: 'easy', Digit2: 'medium', Digit3: 'hard',
    Numpad1: 'easy', Numpad2: 'medium', Numpad3: 'hard',
};
const NAMED = { up: UP, down: DOWN, left: LEFT, right: RIGHT };
const SWIPE_MIN = 22;

export function initInput(h) {
    document.addEventListener('keydown', e => {
        h.onAnyInput();
        const d = KEYMAP[e.code];
        if (d) {
            e.preventDefault();
            h.onDir(d);
            return;
        }
        if (e.code === 'KeyP' || e.code === 'Escape') {
            e.preventDefault();
            h.onPause();
            return;
        }
        if (e.code === 'KeyM') { h.onMute(); return; }

        if (!h.inMenu()) return;
        if (DIFF_KEYS[e.code]) { h.onDiff(DIFF_KEYS[e.code]); return; }
        if (e.code === 'Enter' || e.code === 'Space') {
            // Let Enter/Space activate a focused button or checkbox normally.
            const tag = document.activeElement && document.activeElement.tagName;
            if (tag === 'BUTTON' || tag === 'INPUT') return;
            e.preventDefault();
            h.onStart();
        }
    });

    document.addEventListener('pointerdown', h.onAnyInput);

    // Swipe anywhere on the board. Turns fire mid-swipe so you can chain them.
    const board = document.getElementById('boardWrap');
    let start = null;
    board.addEventListener('touchstart', e => {
        const t = e.changedTouches[0];
        start = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    board.addEventListener('touchmove', e => {
        if (!start) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.x, dy = t.clientY - start.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
        if (Math.abs(dx) > Math.abs(dy)) h.onDir(dx > 0 ? RIGHT : LEFT);
        else h.onDir(dy > 0 ? DOWN : UP);
        start = { x: t.clientX, y: t.clientY };
        if (h.isPlaying()) e.preventDefault();
    }, { passive: false });
    board.addEventListener('touchend', () => { start = null; }, { passive: true });

    // On-screen arrow buttons
    document.querySelectorAll('#dpad [data-dir]').forEach(btn => {
        btn.addEventListener('pointerdown', e => {
            e.preventDefault();
            h.onAnyInput();
            h.onDir(NAMED[btn.dataset.dir]);
            btn.classList.add('pressed');
        });
        const release = () => btn.classList.remove('pressed');
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointerleave', release);
    });

    // Pause automatically when the tab is hidden.
    document.addEventListener('visibilitychange', () => { if (document.hidden) h.onHidden(); });
}
