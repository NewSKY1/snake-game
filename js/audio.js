// All sounds are synthesized with the Web Audio API — no audio files.

let ac = null;
let master = null;
let muted = false;

export function setMuted(v) { muted = v; }
export const isMuted = () => muted;

// Browsers only allow audio after a user gesture, so call this from input handlers.
export function unlockAudio() {
    if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.7;
        master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
}

function tone(freq, dur, { type = 'sine', vol = 0.1, slide = 0, delay = 0 } = {}) {
    if (muted || !ac) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
}

function noise(dur, { vol = 0.08, delay = 0, cutoff = 1500 } = {}) {
    if (muted || !ac) return;
    const t = ac.currentTime + delay;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
}

const arp = (notes, step, opts) => notes.forEach((f, i) => tone(f, opts.dur || 0.1, { ...opts, delay: i * step }));

export const sfx = {
    // A different tone for each food type.
    eat(type) {
        switch (type) {
            case 'normal':  tone(660, 0.06, { type: 'square', vol: 0.045 }); break;
            case 'medium':  arp([587, 880], 0.055, { type: 'square', vol: 0.05, dur: 0.08 }); break;
            case 'rare':    arp([659, 880, 1175], 0.05, { type: 'triangle', vol: 0.09, dur: 0.09 }); break;
            case 'special': arp([784, 988, 1175, 1568, 1976], 0.045, { type: 'triangle', vol: 0.1, dur: 0.14 }); break;
            default:        tone(440, 0.05, { type: 'triangle', vol: 0.045 });   // body drops
        }
    },
    kill() {
        tone(220, 0.22, { type: 'sawtooth', vol: 0.08, slide: 880 });
        noise(0.12, { vol: 0.09, delay: 0.02, cutoff: 3500 });
        tone(1320, 0.14, { type: 'square', vol: 0.045, delay: 0.17 });
    },
    death() {
        tone(440, 0.65, { type: 'sawtooth', vol: 0.1, slide: 50 });
        noise(0.4, { vol: 0.13, cutoff: 700 });
    },
    pop()      { tone(300, 0.08, { type: 'triangle', vol: 0.025, slide: 120 }); },
    beep()     { tone(523, 0.12, { type: 'square', vol: 0.06 }); },
    go()       { tone(1047, 0.3, { type: 'square', vol: 0.07 }); },
    power()    { arp([523, 659, 784, 1047], 0.05, { type: 'triangle', vol: 0.08, dur: 0.1 }); },
    shieldPop() {
        noise(0.15, { vol: 0.1, cutoff: 4000 });
        tone(900, 0.22, { type: 'sine', vol: 0.09, slide: 200 });
    },
    combo(n)   { tone(600 + Math.min(n, 12) * 70, 0.09, { type: 'triangle', vol: 0.07 }); },
    alert() {
        tone(330, 0.1, { type: 'square', vol: 0.05 });
        tone(247, 0.14, { type: 'square', vol: 0.05, delay: 0.12 });
    },
    rumble() {
        tone(80, 0.5, { type: 'sawtooth', vol: 0.09, slide: 40 });
        noise(0.45, { vol: 0.07, cutoff: 300 });
    },
    bossHit() {
        tone(160, 0.2, { type: 'square', vol: 0.09, slide: 80 });
        noise(0.12, { vol: 0.08, cutoff: 2000 });
    },
    unlock()   { arp([523, 659, 784, 1047, 1319], 0.07, { type: 'triangle', vol: 0.08, dur: 0.16 }); },
    victory()  { arp([523, 659, 784, 1047, 784, 1047, 1319], 0.11, { type: 'square', vol: 0.06, dur: 0.18 }); },
};
