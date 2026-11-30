// resources/js/pwa.js
//
// Dukungan PWA: mendaftarkan service worker dan mengurus tombol "Install Aplikasi".
// Dipakai halaman React (lewat usePwaInstall) dan halaman Blade (tombol dengan
// atribut data-pwa-install).

let deferredPrompt = null;
const listeners = new Set();

const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const isIos = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function getInstallState() {
    return {
        installed: isStandalone(),
        canPrompt: deferredPrompt !== null,
    };
}

function notify() {
    const state = getInstallState();
    listeners.forEach((fn) => fn(state));
    syncBladeButtons(state);
}

export function subscribeInstallState(fn) {
    listeners.add(fn);
    fn(getInstallState());
    return () => listeners.delete(fn);
}

/** Tampilkan prompt instal bawaan browser, atau panduan manual bila tidak tersedia. */
export async function requestInstall() {
    if (deferredPrompt) {
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        promptEvent.prompt();
        await promptEvent.userChoice.catch(() => null);
        notify();
        return;
    }
    showInstallGuide();
}

function showInstallGuide() {
    document.getElementById('pwa-install-guide')?.remove();

    const steps = isIos()
        ? [
              'Buka halaman ini di <b>Safari</b>.',
              'Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) di bawah layar.',
              'Pilih <b>Tambahkan ke Layar Utama</b>, lalu ketuk <b>Tambah</b>.',
          ]
        : [
              'Buka menu browser (ikon <b>⋮</b> di pojok kanan atas).',
              'Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.',
              'Konfirmasi dengan menekan <b>Instal</b>.',
          ];

    const overlay = document.createElement('div');
    overlay.id = 'pwa-install-guide';
    overlay.className = 'fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-4';
    overlay.innerHTML = `
        <div class="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-5 text-slate-100 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="pwa-guide-title">
            <div class="flex items-center gap-3 mb-4">
                <img src="/icons/icon-192.png" alt="" class="w-11 h-11 rounded-xl">
                <div>
                    <h2 id="pwa-guide-title" class="font-extrabold text-base text-white">Install Warkas</h2>
                    <p class="text-xs text-slate-400">Buka kasir langsung dari layar utama, layar penuh tanpa bilah browser.</p>
                </div>
            </div>
            <ol class="space-y-2.5 text-sm text-slate-300 list-decimal pl-5">
                ${steps.map((s) => `<li>${s}</li>`).join('')}
            </ol>
            <button type="button" data-pwa-guide-close
                class="mt-5 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer">
                Mengerti
            </button>
        </div>`;

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-pwa-guide-close]')) close();
    });
    document.addEventListener('keydown', function onKey(e) {
        if (e.key === 'Escape') {
            close();
            document.removeEventListener('keydown', onKey);
        }
    });
    document.body.appendChild(overlay);
    overlay.querySelector('[data-pwa-guide-close]').focus();
}

function syncBladeButtons({ installed }) {
    document.querySelectorAll('[data-pwa-install]').forEach((btn) => {
        btn.hidden = installed;
    });
}

window.addEventListener('beforeinstallprompt', (event) => {
    // Tahan prompt bawaan supaya muncul saat user menekan tombol Install.
    event.preventDefault();
    deferredPrompt = event;
    notify();
});

window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
});

window.matchMedia('(display-mode: standalone)').addEventListener?.('change', notify);

document.addEventListener('click', (event) => {
    if (event.target.closest('[data-pwa-install]')) {
        event.preventDefault();
        requestInstall();
    }
});

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', notify);
} else {
    notify();
}

if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {
            // Gagal daftar (mis. mode privat): aplikasi tetap jalan seperti website biasa.
        });
    });
}
