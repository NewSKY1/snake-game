// Entry point: wires the game, renderer, UI, input and audio together.
import { SKINS } from './config.js';
import { world } from './state.js';
import { newGame, update, queueDir } from './game.js';
import { initRenderer, render } from './render.js';
import { updateEffects } from './effects.js';
import { on } from './events.js';
import { sfx, unlockAudio, setMuted } from './audio.js';
import { loadSettings, saveSettings, recordScore, getMaxEver } from './storage.js';
import * as ui from './ui.js';
import { initInput } from './input.js';

const settings = loadSettings();
setMuted(settings.muted);

function currentSkin() {
    const skin = SKINS.find(s => s.id === settings.skin);
    return skin && skin.need <= getMaxEver() ? skin : SKINS[0];
}

function refreshMenu() {
    ui.renderMenu(settings);
    ui.renderSkins(currentSkin().id, id => {
        settings.skin = id;
        saveSettings(settings);
        refreshMenu();
    });
}

function startGame() {
    unlockAudio();
    newGame(settings.diff, settings.arena, currentSkin());
    ui.showScreen(null);
}

function togglePause() {
    const S = world.S;
    if (!S || !S.running) return;
    S.paused = !S.paused;
    ui.showScreen(S.paused ? 'pause' : null);
}

function quitToMenu() {
    const S = world.S;
    if (S) { S.running = false; S.over = true; }
    refreshMenu();
    ui.showScreen('start');
}

function toggleMute() {
    settings.muted = !settings.muted;
    setMuted(settings.muted);
    saveSettings(settings);
    ui.setMuteIcon(settings.muted);
    if (!settings.muted) { unlockAudio(); sfx.beep(); }
}

/* ---------- game events ---------- */
on('newgame', () => ui.onNewGame(world.S));
on('hud', () => ui.updateHud(world.S));
on('feed', (text, kind) => ui.addFeed(text, kind));
on('lifelost', () => ui.shakeHearts());
on('unlock', skin => ui.addFeed(`🎨 New skin unlocked: ${skin.name}!`, 'unlock'));
on('gameover', () => {
    const S = world.S;
    ui.updateHud(S);
    const result = recordScore(S.diffKey, S.arena, {
        score: S.score, kills: S.kills, date: Date.now(), victory: S.victory,
    });
    ui.fillGameOver(S, result);
    refreshMenu();
    setTimeout(() => {
        if (world.S === S && ui.getScreen() === null) ui.showScreen('over');
    }, 1000);
});

/* ---------- wiring ---------- */
ui.initUI({
    onStart: startGame,
    onPause: togglePause,
    onQuit: quitToMenu,
    onMute: toggleMute,
    onArena: v => { settings.arena = v; saveSettings(settings); refreshMenu(); },
    onDiff: d => { settings.diff = d; saveSettings(settings); refreshMenu(); },
});

initInput({
    onAnyInput: unlockAudio,
    onDir: queueDir,
    onPause: togglePause,
    onMute: toggleMute,
    onDiff: d => { settings.diff = d; saveSettings(settings); refreshMenu(); },
    onStart: startGame,
    onHidden: () => { const S = world.S; if (S && S.running && !S.paused) togglePause(); },
    inMenu: () => ui.getScreen() === 'start' || ui.getScreen() === 'over',
    isPlaying: () => ui.getScreen() === null,
});

initRenderer(document.getElementById('board'));
ui.setMuteIcon(settings.muted);
refreshMenu();
ui.showScreen('start');

/* ---------- main loop ---------- */
let last = performance.now();
function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(100, now - last);
    last = now;
    const S = world.S;
    if (S) {
        if (S.running && !S.paused) update(dt);
        if (!S.paused) updateEffects(dt);
    }
    render(now);
}
requestAnimationFrame(loop);
