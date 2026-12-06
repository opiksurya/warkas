// resources/js/utils/format.js

/**
 * Standar GS1: UPC-A (12 digit) adalah subset EAN-13 (13 digit diawali '0').
 * iPhone (ZXing WASM) sering membaca UPC-A sebagai ean_13 dengan awalan '0',
 * sedangkan Android (BarcodeDetector native) membacanya sebagai upc_a 12 digit.
 * Fungsi ini menyamakan keduanya ke bentuk 12 digit agar hasil scan iPhone & Android identik.
 */
export function normalizeBarcode(raw, format = null) {
    const code = String(raw || '').trim();
    if (!code) return '';

    const fmt = format ? String(format).toLowerCase() : null;
    if ((!fmt || fmt === 'ean_13' || fmt === 'upc_a') && /^0\d{12}$/.test(code)) {
        return code.slice(1);
    }

    return code;
}

/**
 * Hasilkan varian barcode yang ekuivalen (12 digit UPC-A <-> 13 digit EAN-13 awalan '0')
 * agar data lama yang telanjur tersimpan dari iPhone maupun Android tetap cocok.
 */
export function barcodeVariants(raw) {
    const code = String(raw || '').trim();
    if (!code) return [];

    const variants = [code];
    if (/^0\d{12}$/.test(code)) {
        variants.push(code.slice(1));
    } else if (/^\d{12}$/.test(code)) {
        variants.push(`0${code}`);
    }
    return variants;
}

export function matchesBarcode(storedCode, scannedCode) {
    const stored = String(storedCode || '').trim().toLowerCase();
    if (!stored) return false;

    return barcodeVariants(scannedCode).some((v) => v.toLowerCase() === stored);
}

export function formatRp(value) {
    const num = Number(value || 0);
    return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}

export function calculateSellingPrice(costPrice, markupType, markupValue, autoRound = true) {
    const cost = Number(costPrice || 0);
    const val = Number(markupValue || 0);
    if (cost <= 0) return 0;

    let raw = markupType === 'percentage'
        ? cost + (cost * (val / 100))
        : cost + val;

    if (autoRound && raw > 0) {
        return Math.ceil(raw / 100) * 100;
    }
    return Math.round(raw);
}

export async function apiFetch(url, options = {}) {
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
    let res;
    try {
        res = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': csrfToken,
                ...(options.headers || {}),
            },
        });
    } catch {
        throw new Error(
            navigator.onLine === false
                ? 'Tidak ada koneksi internet. Periksa Wi-Fi / data seluler lalu coba lagi.'
                : 'Gagal terhubung ke server Warkas. Coba lagi sebentar lagi.'
        );
    }
    if (res.status === 401 || res.status === 419) {
        // Sesi habis atau akun dinonaktifkan: kembali ke halaman login.
        window.location.href = '/login';
        throw new Error('Sesi berakhir, silakan login kembali.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.message || data.error || 'Terjadi kesalahan pada server');
    }
    return data;
}
