import { DIFFS, SKINS, START_LIVES, BOSS, ENEMIES, PLAYER_NAME, COLS, ROWS } from './config.js';
import { bestFor, getMaxEver } from './storage.js';

const $ = id => document.getElementById(id);

const overlay = $('overlay');
const cards = { start: $('startCard'), pause: $('pauseCard'), over: $('overCard') };
let screen = 'start';

export const getScreen = () => screen;

export function showScreen(name) {
    screen = name;
    overlay.classList.toggle('hidden', !name);
    for (const key in cards) cards[key].classList.toggle('hidden', key !== name);
    const btn = name && cards[name].querySelector('.btn');
    if (btn) btn.focus({ preventScroll: true });
    document.body.classList.toggle('playing', !name);
    window.scrollTo(0, 0);
}

export function initUI(h) {
    // Match the canvas shape to the board, and keep the phone menu short.
    document.documentElement.style.setProperty('--ratio', COLS / ROWS);
    if (matchMedia('(max-width: 640px)').matches) $('howto').open = false;
    $('startBtn').addEventListener('click', h.onStart);
    $('restartBtn').addEventListener('click', h.onStart);
    $('menuBtn').addEventListener('click', () => showScreen('start'));
    $('resumeBtn').addEventListener('click', h.onPause);
    $('quitBtn').addEventListener('click', h.onQuit);
    $('pauseBtn').addEventListener('click', h.onPause);
    $('muteBtn').addEventListener('click', h.onMute);
    $('arenaToggle').addEventListener('change', e => h.onArena(e.target.checked));
    document.querySelectorAll('.diff').forEach(b => {
        b.addEventListener('click', () => h.onDiff(b.dataset.diff));
        b.addEventListener('dblclick', h.onStart);
    });
}

/* ---------- Start screen ---------- */
export function renderMenu(settings) {
    const { diff, arena } = settings;
    document.querySelectorAll('.diff').forEach(b => {
        const on = b.dataset.diff === diff;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on);
    });
    $('arenaToggle').checked = arena;
    const best = bestFor(diff, arena);
    const D = DIFFS[diff];
    $('diffDesc').textContent = D.desc + (best ? ` · Best: ${best}` : '');
    $('hudBest').textContent = best;
    $('hudMode').textContent = `${D.label} ×${D.mult}`;
    $('hudMode').className = 'value mode-' + diff;
}

export function renderSkins(selectedId, onPick) {
    const maxEver = getMaxEver();
    const wrap = $('skins');
    wrap.innerHTML = '';
    for (const skin of SKINS) {
        const locked = maxEver < skin.need;
        const b = document.createElement('button');
        b.className = 'skin' + (skin.id === selectedId && !locked ? ' active' : '') + (locked ? ' locked' : '');
        b.disabled = locked;
        b.title = locked ? `Score ${skin.need} in one game to unlock` : skin.name;
        b.innerHTML = `<span class="skin-preview skin-${skin.id}"></span>
            <span class="skin-name">${skin.name}</span>
            <span class="skin-need">${locked ? `🔒 ${skin.need}` : skin.need ? 'Unlocked' : 'Default'}</span>`;
        if (!locked) b.addEventListener('click', () => onPick(skin.id));
        wrap.appendChild(b);
    }
}

export function setMuteIcon(muted) {
    const b = $('muteBtn');
    b.textContent = muted ? '🔇' : '🔊';
    b.setAttribute('aria-pressed', muted);
}

/* ---------- HUD ---------- */
let legendEls = new Map();
let lastLives = -1;

export function onNewGame(S) {
    lastLives = -1;
    $('feed').innerHTML = '';
    const legend = $('legend');
    legend.innerHTML = '';
    legendEls = new Map();
    const infos = [{ slot: -1, name: PLAYER_NAME, color: S.skin.base }];
    ENEMIES.slice(0, S.D.enemies).forEach((e, i) => infos.push({ slot: i, ...e }));
    if (S.D.boss) infos.push({ slot: BOSS.slot, name: `${BOSS.name} 👑`, color: BOSS.color });
    for (const info of infos) {
        const chip = document.createElement('div');
        chip.className = 'chip' + (info.slot === BOSS.slot ? ' boss' : '');
        chip.innerHTML = `<span class="swatch" style="background:${info.color}"></span><span class="name">${info.name}</span><span class="len">–</span>`;
        legend.appendChild(chip);
        legendEls.set(info.slot, { chip, len: chip.querySelector('.len') });
    }
    $('hudBest').textContent = bestFor(S.diffKey, S.arena);
    updateHud(S);
}

function renderHearts(lives) {
    let html = '';
    for (let i = 0; i < START_LIVES; i++) html += i < lives ? '<span>❤️</span>' : '<span class="lost">❤️</span>';
    $('hudLives').innerHTML = html;
}

export function shakeHearts() {
    const el = $('hudLives');
    el.classList.remove('hit');
    void el.offsetWidth;   // restart the animation
    el.classList.add('hit');
}

export function updateHud(S) {
    $('hudScore').textContent = S.score;
    $('hudKills').textContent = S.kills;
    $('hudLength').textContent = S.player.alive ? S.player.body.length : '–';
    if (S.lives !== lastLives) { renderHearts(S.lives); lastLives = S.lives; }

    const mode = $('hudMode');
    mode.textContent = `${S.D.label} ×${S.D.mult}${S.arena ? ' · Arena' : ''}`;
    mode.className = 'value mode-' + S.diffKey;

    for (const [slot, el] of legendEls) {
        if (slot === -1) {
            el.len.textContent = S.player.alive ? S.player.body.length : (S.lives > 0 ? 'respawning…' : 'dead');
            el.chip.classList.toggle('dead', !S.player.alive);
            continue;
        }
        const e = S.snakes.find(s => s.slot === slot);
        const gone = S.arena && !e && !S.enemyRespawns.some(r => r.slot === slot);
        el.len.textContent = e ? (e.boss ? `${e.body.length} · ${'♥'.repeat(e.hp)}` : e.body.length) : gone ? 'out' : 'respawning…';
        el.chip.classList.toggle('dead', !e);
        el.chip.classList.toggle('hunting', !!(e && e.hunting));
    }
}

/* ---------- Kill feed ---------- */
export function addFeed(textContent, kind = '') {
    const feed = $('feed');
    const item = document.createElement('div');
    item.className = 'feed-item' + (kind ? ' ' + kind : '');
    item.textContent = textContent;
    feed.prepend(item);
    while (feed.children.length > 5) feed.lastChild.remove();
    setTimeout(() => item.classList.add('fade'), 3800);
    setTimeout(() => item.remove(), 4400);
}

/* ---------- Game over ---------- */
const fmtDate = ts => new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export function fillGameOver(S, { top, rank }) {
    const title = $('overTitle');
    title.textContent = S.victory ? 'Victory!' : 'Game Over';
    title.classList.toggle('win', S.victory);
    $('causeText').textContent = S.victory
        ? `Last snake standing! · ${S.D.label} arena`
        : `${S.cause} No lives left · ${S.D.label}${S.arena ? ' arena' : ''}`;
    $('finalScore').textContent = S.score;
    $('finalFood').textContent = S.foodPoints;
    $('finalKills').textContent = S.kills;
    $('finalLength').textContent = S.maxLength;
    $('newBest').classList.toggle('hidden', rank !== 0);
    $('hudBest').textContent = top[0] ? top[0].score : 0;

    $('topTitle').textContent = `Top 5 · ${S.D.label}${S.arena ? ' · Arena' : ''}`;
    const list = $('topList');
    list.innerHTML = '';
    if (!top.length) list.innerHTML = '<li class="empty">No scores yet</li>';
    top.forEach((e, i) => {
        const li = document.createElement('li');
        if (i === rank) li.className = 'me';
        li.innerHTML = `<span class="rank">${i + 1}</span>
            <span class="sc">${e.score}</span>
            <span class="meta">${e.kills} kill${e.kills === 1 ? '' : 's'}${e.victory ? ' · 🏆' : ''}</span>
            <span class="date">${fmtDate(e.date)}</span>`;
        list.appendChild(li);
    });
}
