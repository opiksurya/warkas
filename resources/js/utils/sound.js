// resources/js/utils/sound.js
// Mesin suara beep kasir untuk scan barcode (kompatibel iPhone iOS Safari, Android Chrome, & Desktop).

const SOUND_KEY = 'warkas_scan_sound';

let audioCtx = null;
let audioUnlocked = false;
let okAudioEl = null;
let errAudioEl = null;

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
 * Buat Data URI WAV PCM 16-bit mono di memori (fallback jika WebAudio masih terkunci di iOS).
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
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 2, true);

    let offset = 44;
    for (const seg of segments) {
        const count = Math.floor((seg.ms / 1000) * sampleRate);
        const fade = Math.min(Math.floor(sampleRate * 0.006), Math.floor(count / 4));
        for (let i = 0; i < count; i++) {
            let env = 1;
            if (fade > 0 && i < fade) env = i / fade;
            else if (fade > 0 && i > count - fade) env = (count - i) / fade;

            const sample =
                seg.freq > 0
                    ? Math.sin((2 * Math.PI * seg.freq * i) / sampleRate) * (seg.vol ?? 0.65) * env
                    : 0;
            const int16 = Math.max(-32767, Math.min(32767, Math.round(sample * 32767)));
            view.setInt16(offset, int16, true);
            offset += 2;
        }
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(binary);
}

function getFallbackAudio(ok) {
    if (typeof Audio === 'undefined') return null;
    if (ok) {
        if (!okAudioEl) {
            okAudioEl = new Audio(buildWavDataUri([{ freq: 2350, ms: 110, vol: 0.7 }]));
            okAudioEl.preload = 'auto';
        }
        return okAudioEl;
    }
    if (!errAudioEl) {
        errAudioEl = new Audio(
            buildWavDataUri([
                { freq: 380, ms: 110, vol: 0.65 },
                { freq: 0, ms: 45, vol: 0 },
                { freq: 260, ms: 150, vol: 0.65 },
            ])
        );
        errAudioEl.preload = 'auto';
    }
    return errAudioEl;
}

/**
 * Buka kunci AudioContext & elemen Audio pada interaksi pengguna pertama (wajib untuk iPhone iOS Safari).
 */
export function unlockScanAudio() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => {});
            }
            if (!audioUnlocked) {
                const buf = audioCtx.createBuffer(1, 1, 22050);
                const src = audioCtx.createBufferSource();
                src.buffer = buf;
                src.connect(audioCtx.destination);
                src.start(0);
                audioUnlocked = true;
            }
        }
    } catch {
        // abaikan
    }

    // Siapkan juga fallback WAV element
    try {
        getFallbackAudio(true);
        getFallbackAudio(false);
    } catch {
        // abaikan
    }
}

// Otomatis buka kunci audio pada sentuhan / klik / tombol pertama di halaman
if (typeof window !== 'undefined') {
    const autoUnlock = () => {
        unlockScanAudio();
        if (audioCtx && audioCtx.state === 'running') {
            window.removeEventListener('pointerdown', autoUnlock, true);
            window.removeEventListener('touchstart', autoUnlock, true);
            window.removeEventListener('keydown', autoUnlock, true);
        }
    };
    window.addEventListener('pointerdown', autoUnlock, true);
    window.addEventListener('touchstart', autoUnlock, true);
    window.addEventListener('keydown', autoUnlock, true);
}

/**
 * Putar bunyi beep khas mesin kasir supermarket.
 * ok = true  -> "BIP!" nyaring tinggi (2350 Hz, 110ms)
 * ok = false -> "TUT-TUT!" rendah ganda (380 Hz -> 260 Hz)
 */
export function playScanBeep(ok = true) {
    if (!isScanSoundEnabled()) return;

    let playedWebAudio = false;
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => {});
            }

            if (audioCtx.state === 'running') {
                const now = audioCtx.currentTime;

                if (ok) {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(2350, now);

                    gain.gain.setValueAtTime(0.001, now);
                    gain.gain.exponentialRampToValueAtTime(0.55, now + 0.008);
                    gain.gain.setValueAtTime(0.55, now + 0.09);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    osc.start(now);
                    osc.stop(now + 0.12);
                } else {
                    // Dua nada rendah untuk barcode tidak ditemukan / gagal
                    const playTone = (freq, startOffset, duration) => {
                        const osc = audioCtx.createOscillator();
                        const gain = audioCtx.createGain();
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(freq, now + startOffset);

                        gain.gain.setValueAtTime(0.001, now + startOffset);
                        gain.gain.exponentialRampToValueAtTime(0.5, now + startOffset + 0.01);
                        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

                        osc.connect(gain);
                        gain.connect(audioCtx.destination);
                        osc.start(now + startOffset);
                        osc.stop(now + startOffset + duration + 0.01);
                    };

                    playTone(380, 0, 0.11);
                    playTone(260, 0.14, 0.15);
                }
                playedWebAudio = true;
            }
        }
    } catch {
        // lanjut ke fallback WAV
    }

    if (!playedWebAudio) {
        try {
            const el = getFallbackAudio(ok);
            if (el) {
                el.currentTime = 0;
                el.play().catch(() => {});
            }
        } catch {
            // abaikan
        }
    }

    try {
        navigator.vibrate?.(ok ? 55 : [80, 50, 80]);
    } catch {
        // abaikan
    }
}
