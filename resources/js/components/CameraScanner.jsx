import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Zap, ZapOff, Camera, CheckCircle2, AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import { normalizeBarcode } from '../utils/format';
import {
    playScanBeep,
    unlockScanAudio,
    isScanSoundEnabled,
    setScanSoundEnabled,
} from '../utils/sound';

/**
 * Pemindai barcode lewat kamera HP (BarcodeDetector native, fallback ZXing WASM).
 *
 * Anti double-scan:
 *  - Kode harus terbaca konsisten di 2 frame berturut-turut sebelum diterima (cegah salah baca).
 *  - Setelah kode X diterima, X diabaikan selama masih terlihat di kamera. X baru bisa
 *    diterima lagi setelah hilang dari kamera minimal REAPPEAR_GAP_MS (barang diangkat lalu
 *    barang berikutnya disodorkan) dan minimal SAME_CODE_COOLDOWN_MS sejak diterima.
 *  - Jeda minimal DIFF_CODE_GAP_MS antar kode berbeda.
 *
 * Props:
 *  - open, onClose
 *  - onDetected(code) => { ok: boolean, text: string } | void
 *  - continuous: true = tetap terbuka untuk scan berikutnya (POS/Opname), false = tutup setelah 1 scan
 *  - title, hint, footer (node tambahan, mis. pilihan mode)
 */

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code'];
const CONFIRM_WINDOW_MS = 450;
const REAPPEAR_GAP_MS = 800;
const SAME_CODE_COOLDOWN_MS = 900;
const DIFF_CODE_GAP_MS = 300;
const SCAN_INTERVAL_MS = 70;

let detectorPromise = null;

async function createDetector() {
    if (!detectorPromise) {
        detectorPromise = (async () => {
            if ('BarcodeDetector' in window) {
                try {
                    const supported = await window.BarcodeDetector.getSupportedFormats();
                    const formats = FORMATS.filter((f) => supported.includes(f));
                    if (formats.includes('ean_13')) {
                        return new window.BarcodeDetector({ formats });
                    }
                } catch {
                    // lanjut ke fallback
                }
            }
            // Fallback (iPhone/Safari, Firefox, dll): ZXing WASM yang di-host sendiri, tidak dari CDN.
            const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
                import('barcode-detector/ponyfill'),
                import('zxing-wasm/reader/zxing_reader.wasm?url'),
            ]);
            prepareZXingModule({
                overrides: {
                    locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
                },
            });
            return new BarcodeDetector({ formats: FORMATS });
        })().catch((err) => {
            detectorPromise = null;
            throw err;
        });
    }
    return detectorPromise;
}

export default function CameraScanner({ open, onClose, onDetected, continuous = true, title = 'Scan Barcode', hint, footer }) {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const onDetectedRef = useRef(onDetected);
    const stateRef = useRef(null);

    const [status, setStatus] = useState('starting'); // starting | scanning | error
    const [errorMsg, setErrorMsg] = useState('');
    const [torchSupported, setTorchSupported] = useState(false);
    const [torchOn, setTorchOn] = useState(false);
    const [soundOn, setSoundOn] = useState(() => isScanSoundEnabled());
    const [lastResult, setLastResult] = useState(null); // { ok, text, code, key }
    const [scanCount, setScanCount] = useState(0);
    const [flash, setFlash] = useState(null); // 'ok' | 'bad' | null

    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        setScanSoundEnabled(next);
        if (next) {
            unlockScanAudio();
            playScanBeep(true);
        }
    };

    useEffect(() => {
        onDetectedRef.current = onDetected;
    }, [onDetected]);

    const stopStream = useCallback(() => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
    }, []);

    useEffect(() => {
        if (!open) return undefined;

        let cancelled = false;
        let timer = null;
        let busy = false;
        let flashTimer = null;
        stateRef.current = {
            candidate: null, // { code, at }
            accepted: new Map(), // code -> { acceptedAt, lastSeenAt, ready }
            lastAcceptAt: 0,
        };
        setStatus('starting');
        setErrorMsg('');
        setLastResult(null);
        setScanCount(0);
        setTorchOn(false);
        setTorchSupported(false);

        const accept = (code) => {
            const now = performance.now();
            const st = stateRef.current;
            st.accepted.set(code, { acceptedAt: now, lastSeenAt: now, ready: false });
            st.lastAcceptAt = now;
            st.candidate = null;

            let result;
            try {
                result = onDetectedRef.current?.(code);
            } catch (e) {
                result = { ok: false, text: e.message };
            }
            const ok = result?.ok !== false;
            playScanBeep(ok);
            setLastResult({ ok, text: result?.text || code, code, key: now });
            setFlash(ok ? 'ok' : 'bad');
            clearTimeout(flashTimer);
            flashTimer = setTimeout(() => setFlash(null), 450);
            if (ok) setScanCount((c) => c + 1);

            if (!continuous && ok) {
                cancelled = true;
                stopStream();
                setTimeout(() => onClose?.(), 220);
            }
        };

        const handleCodes = (codes) => {
            const now = performance.now();
            const st = stateRef.current;

            // Kode yang sudah pernah diterima & terlihat lagi: tandai "boleh lagi" hanya jika
            // sebelumnya sempat hilang dari kamera cukup lama, lalu perbarui waktu terakhir terlihat.
            for (const [code, info] of st.accepted) {
                if (codes.includes(code)) {
                    if (now - info.lastSeenAt >= REAPPEAR_GAP_MS) info.ready = true;
                    info.lastSeenAt = now;
                } else if (now - info.lastSeenAt > 15000) {
                    st.accepted.delete(code);
                }
            }

            for (const code of codes) {
                const info = st.accepted.get(code);
                if (info) {
                    // Kode sama: hanya boleh lagi jika sempat hilang dari kamera & lewat cooldown
                    if (!info.ready || now - info.acceptedAt < SAME_CODE_COOLDOWN_MS) continue;
                }
                if (now - st.lastAcceptAt < DIFF_CODE_GAP_MS) continue;

                // Konfirmasi 2 frame berturut-turut
                if (st.candidate && st.candidate.code === code && now - st.candidate.at <= CONFIRM_WINDOW_MS) {
                    accept(code);
                    return;
                }
                st.candidate = { code, at: now };
                return;
            }
        };

        const tick = async () => {
            if (cancelled) return;
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (!busy && video && canvas && video.readyState >= 2 && video.videoWidth) {
                busy = true;
                try {
                    const detector = await createDetector();
                    // Ambil area tengah saja (sesuai bingkai) -> lebih cepat & tidak menangkap barcode lain
                    const vw = video.videoWidth;
                    const vh = video.videoHeight;
                    const cw = Math.round(vw * 0.86);
                    const ch = Math.round(Math.min(vh * 0.6, cw * 0.75));
                    const sx = Math.round((vw - cw) / 2);
                    const sy = Math.round((vh - ch) / 2);
                    const scale = Math.min(1, 960 / cw);
                    canvas.width = Math.round(cw * scale);
                    canvas.height = Math.round(ch * scale);
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    ctx.drawImage(video, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);

                    const results = await detector.detect(canvas);
                    if (!cancelled) {
                        const codes = [
                            ...new Set(
                                results
                                    .map((r) => normalizeBarcode(r.rawValue, r.format))
                                    .filter(Boolean)
                            ),
                        ];
                        if (codes.length) handleCodes(codes);
                    }
                } catch (err) {
                    if (!cancelled) console.error('Scanner error', err);
                } finally {
                    busy = false;
                }
            }
            if (!cancelled) timer = setTimeout(tick, SCAN_INTERVAL_MS);
        };

        (async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setStatus('error');
                setErrorMsg('Browser tidak mendukung kamera. Pastikan membuka lewat HTTPS dan gunakan Chrome/Safari terbaru.');
                return;
            }
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        facingMode: { ideal: 'environment' },
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                    },
                });
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                streamRef.current = stream;
                const track = stream.getVideoTracks()[0];
                const caps = track.getCapabilities?.() || {};
                if (caps.focusMode?.includes('continuous')) {
                    track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
                }
                setTorchSupported(Boolean(caps.torch));

                const video = videoRef.current;
                video.srcObject = stream;
                await video.play().catch(() => {});
                setStatus('scanning');
                createDetector().catch((err) => {
                    setStatus('error');
                    setErrorMsg('Gagal memuat mesin pemindai: ' + err.message);
                });
                tick();
            } catch (err) {
                setStatus('error');
                setErrorMsg(
                    err.name === 'NotAllowedError'
                        ? 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser lalu coba lagi.'
                        : err.name === 'NotFoundError'
                        ? 'Kamera tidak ditemukan di perangkat ini.'
                        : 'Tidak bisa membuka kamera: ' + err.message
                );
            }
        })();

        const onVisibility = () => {
            if (document.hidden) onClose?.();
        };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            cancelled = true;
            clearTimeout(timer);
            clearTimeout(flashTimer);
            document.removeEventListener('visibilitychange', onVisibility);
            stopStream();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, continuous]);

    const toggleTorch = async () => {
        const track = streamRef.current?.getVideoTracks()[0];
        if (!track) return;
        try {
            await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
            setTorchOn(!torchOn);
        } catch {
            setTorchSupported(false);
        }
    };

    if (!open) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100] bg-black flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b border-slate-800">
                <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Camera className="w-4 h-4 text-emerald-400" /> {title}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                        {hint || 'Arahkan barcode ke dalam bingkai. Scan otomatis, tanpa tombol.'}
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={toggleSound}
                        className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                            soundOn ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                        aria-label={soundOn ? 'Matikan suara beep' : 'Nyalakan suara beep'}
                        title={soundOn ? 'Suara beep aktif (klik untuk matikan)' : 'Suara beep mati (klik untuk nyalakan)'}
                    >
                        {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </button>
                    {torchSupported && (
                        <button
                            type="button"
                            onClick={toggleTorch}
                            className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                                torchOn ? 'bg-amber-400 text-slate-900' : 'bg-slate-800 text-white'
                            }`}
                            aria-label="Senter"
                        >
                            {torchOn ? <Zap className="w-5 h-5" /> : <ZapOff className="w-5 h-5" />}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Tutup kamera"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
            </div>

            <div className="relative flex-1 overflow-hidden">
                <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />

                {/* Bingkai area scan */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div
                        className={`relative w-[86%] max-w-xl aspect-[4/3] max-h-[60%] rounded-2xl border-4 transition-colors duration-150 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] ${
                            flash === 'ok'
                                ? 'border-emerald-400 bg-emerald-400/20'
                                : flash === 'bad'
                                ? 'border-rose-500 bg-rose-500/20'
                                : 'border-white/80'
                        }`}
                    >
                        {status === 'scanning' && (
                            <div className="absolute left-3 right-3 h-0.5 bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.9)] animate-[scanline_1.6s_ease-in-out_infinite]" />
                        )}
                    </div>
                </div>

                {status === 'starting' && (
                    <div className="absolute inset-0 flex items-center justify-center text-white text-sm">
                        Membuka kamera...
                    </div>
                )}
                {status === 'error' && (
                    <div className="absolute inset-0 flex items-center justify-center p-6">
                        <div className="max-w-sm p-4 rounded-2xl bg-slate-900 border border-rose-500/50 text-rose-200 text-sm text-center space-y-3">
                            <AlertTriangle className="w-8 h-8 mx-auto text-rose-400" />
                            <p>{errorMsg}</p>
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <div className="bg-slate-950/95 border-t border-slate-800 px-4 py-3 space-y-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <div
                    className={`min-h-[48px] p-3 rounded-xl text-sm flex items-center gap-2 ${
                        !lastResult
                            ? 'bg-slate-900 text-slate-400'
                            : lastResult.ok
                            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-200'
                            : 'bg-rose-500/15 border border-rose-500/40 text-rose-200'
                    }`}
                >
                    {lastResult ? (
                        <>
                            {lastResult.ok ? (
                                <CheckCircle2 className="w-5 h-5 shrink-0" />
                            ) : (
                                <AlertTriangle className="w-5 h-5 shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="font-semibold truncate">{lastResult.text}</p>
                                <p className="text-[11px] font-mono opacity-70">{lastResult.code}</p>
                            </div>
                            {continuous && (
                                <span className="text-[11px] px-2 py-1 rounded-lg bg-slate-800 text-slate-200 shrink-0">
                                    {scanCount} scan
                                </span>
                            )}
                        </>
                    ) : (
                        <span>Menunggu barcode...</span>
                    )}
                </div>
                {continuous && (
                    <p className="text-[11px] text-slate-500">
                        Barang yang sama tidak terhitung dua kali selama masih di depan kamera. Untuk menambah barang
                        yang sama, angkat lalu sodorkan lagi.
                    </p>
                )}
                {footer}
            </div>
        </div>,
        document.body
    );
}
