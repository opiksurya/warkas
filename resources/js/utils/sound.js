// resources/js/utils/sound.js
// Mesin suara beep kasir untuk scan barcode (kompatibel iPhone iOS Safari + Silent Switch, Android Chrome, & Desktop).

const SOUND_KEY = 'warkas_scan_sound';

let audioCtx = null;
let sharedAudioEl = null;
let audioElUnlocked = false;
let silentWavUri = null;
let okWavUri = null;
let errWavUri = null;

export function isScanSoundEnabled() {
    try {
        return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
        return true;
    }
}

export function setScanSoundEnabled(enabled) {
    try {
        localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
    } catch {
        // abaikan
    }
}

/**
 * Buat Data URI WAV PCM 16-bit mono di memori (tanpa file eksternal / zero network latency).
 */
function buildWavDataUri(segments, sampleRate = 22050) {
    const totalSamples = segments.reduce((sum, s) => sum + Math.floor((s.ms / 1000) * sampleRate), 0);
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 2, true);

    let offset = 44;
    for (const seg of segments) {
        const count = Math.floor((seg.ms / 1000) * sampleRate);
        const fade = Math.min(Math.floor(sampleRate * 0.005), Math.floor(count / 4));
        for (let i = 0; i < count; i++) {
            let env = 1;
            if (fade > 0 && i < fade) env = i / fade;
            else if (fade > 0 && i > count - fade) env = (count - i) / fade;

            let wave = 0;
            if (seg.freq > 0) {
                // Campuran sine + sedikit harmonic agar nyaring dan jelas terdengar di speaker HP
                const t = (2 * Math.PI * seg.freq * i) / sampleRate;
                wave = (0.78 * Math.sin(t) + 0.22 * Math.sin(t * 2)) * (seg.vol ?? 0.85) * env;
            }
            const int16 = Math.max(-32767, Math.min(32767, Math.round(wave * 32767)));
            view.setInt16(offset, int16, true);
            offset += 2;
        }
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(binary);
}

function ensureWavs() {
    if (!silentWavUri) {
        silentWavUri = buildWavDataUri([{ freq: 0, ms: 20, vol: 0 }]);
    }
    if (!okWavUri) {
        // Bunyi "BIP!" nyaring khas scanner supermarket (2400 Hz, 120ms)
        okWavUri = buildWavDataUri([{ freq: 2400, ms: 120, vol: 0.9 }]);
    }
    if (!errWavUri) {
        // Bunyi "TUT-TUT!" 2 nada rendah untuk barcode gagal/tidak ada
        errWavUri = buildWavDataUri([
            { freq: 400, ms: 110, vol: 0.85 },
            { freq: 0, ms: 45, vol: 0 },
            { freq: 280, ms: 160, vol: 0.85 },
        ]);
    }
}

function getSharedAudioElement() {
    if (typeof Audio === 'undefined') return null;
    ensureWavs();
    if (!sharedAudioEl) {
        sharedAudioEl = new Audio();
        sharedAudioEl.preload = 'auto';
        sharedAudioEl.playsInline = true;
    }
    return sharedAudioEl;
}

function configureIosAudioSession() {
    try {
        // iOS Safari 17+: paksa kanal playback agar beep tetap berbunyi meski tombol silent aktif
        if (typeof navigator !== 'undefined' && navigator.audioSession) {
            navigator.audioSession.type = 'playback';
        }
    } catch {
        // abaikan
    }
}

/**
 * Buka kunci HTML5 Audio & Web Audio API secara sinkron di dalam event klik/tap pengguna.
 * Wajib dipanggil saat tap tombol "Scan Kamera" agar iPhone iOS Safari tidak memblokir suara
 * meskipun kamera (getUserMedia) aktif.
 */
export function unlockScanAudio() {
    configureIosAudioSession();
    ensureWavs();

    // 1. Unlock HTML5 Audio element memakai WAV hening (unmuted) agar ter-bless permanen di iOS/Android
    try {
        const el = getSharedAudioElement();
        if (el && !audioElUnlocked) {
            el.src = silentWavUri;
            el.muted = false;
            el.volume = 1.0;
            const p = el.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    el.pause();
                    el.currentTime = 0;
                    audioElUnlocked = true;
                }).catch(() => {});
            } else {
                audioElUnlocked = true;
            }
        }
    } catch {
        // abaikan
    }

    // 2. Unlock Web Audio API juga (sebagai cadangan & desktop)
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state !== 'running') {
                audioCtx.resume().catch(() => {});
            }
            const buf = audioCtx.createBuffer(1, 1, 22050);
            const src = audioCtx.createBufferSource();
            src.buffer = buf;
            src.connect(audioCtx.destination);
            src.start(0);
        }
    } catch {
        // abaikan
    }
}

// Otomatis unlock saat sentuhan / klik / tombol pertama di halaman
if (typeof window !== 'undefined') {
    const autoUnlock = () => {
        unlockScanAudio();
        if (audioElUnlocked && (!audioCtx || audioCtx.state === 'running')) {
            window.removeEventListener('pointerdown', autoUnlock, true);
            window.removeEventListener('touchstart', autoUnlock, true);
            window.removeEventListener('click', autoUnlock, true);
            window.removeEventListener('keydown', autoUnlock, true);
        }
    };
    window.addEventListener('pointerdown', autoUnlock, true);
    window.addEventListener('touchstart', autoUnlock, true);
    window.addEventListener('click', autoUnlock, true);
    window.addEventListener('keydown', autoUnlock, true);
}

function playViaWebAudio(ok) {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return false;
        if (!audioCtx) audioCtx = new Ctx();

        const trigger = () => {
            if (!audioCtx || audioCtx.state !== 'running') return;
            const now = audioCtx.currentTime;
            if (ok) {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(2400, now);

                gain.gain.setValueAtTime(0.001, now);
                gain.gain.exponentialRampToValueAtTime(0.75, now + 0.006);
                gain.gain.setValueAtTime(0.75, now + 0.095);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now);
                osc.stop(now + 0.125);
            } else {
                const playTone = (freq, startOffset, duration) => {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, now + startOffset);

                    gain.gain.setValueAtTime(0.001, now + startOffset);
                    gain.gain.exponentialRampToValueAtTime(0.65, now + startOffset + 0.008);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    osc.start(now + startOffset);
                    osc.stop(now + startOffset + duration + 0.01);
                };

                playTone(400, 0, 0.11);
                playTone(280, 0.145, 0.16);
            }
        };

        if (audioCtx.state !== 'running') {
            audioCtx.resume().then(trigger).catch(() => {});
        } else {
            trigger();
        }
        return true;
    } catch {
        return false;
    }
}

/**
 * Putar bunyi beep kasir supermarket.
 * Menggunakan HTML5 Audio element yang sudah di-unlock (tahan terhadap getUserMedia iOS)
 * dengan fallback otomatis ke Web Audio API.
 */
export function playScanBeep(ok = true) {
    if (!isScanSoundEnabled()) return;

    configureIosAudioSession();
    ensureWavs();

    const el = getSharedAudioElement();
    if (el) {
        try {
            el.pause();
            el.src = ok ? okWavUri : errWavUri;
            el.muted = false;
            el.volume = 1.0;
            el.currentTime = 0;
            const p = el.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => {
                    playViaWebAudio(ok);
                });
            }
        } catch {
            playViaWebAudio(ok);
        }
    } else {
        playViaWebAudio(ok);
    }

    try {
        navigator.vibrate?.(ok ? 55 : [80, 50, 80]);
    } catch {
        // abaikan
    }
}
