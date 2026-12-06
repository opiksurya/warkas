import React, { useState, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import {
    ShoppingCart, Package, Barcode, Layers, Clock, TrendingUp,
    Truck, Store, CheckCircle2, AlertCircle, Sun, Moon, ClipboardCheck,
    LogOut, Users, Download, LayoutGrid, X
} from 'lucide-react';
import { apiFetch } from './utils/format';
import { subscribeInstallState, requestInstall } from './pwa';
import PosCashierTab from './components/PosCashierTab';
import InventoryStockTab from './components/InventoryStockTab';
import StockOpnameTab from './components/StockOpnameTab';
import ScanStockTab from './components/ScanStockTab';
import BulkEditTab from './components/BulkEditTab';
import ReceivablesTab from './components/ReceivablesTab';
import ProfitLossTab from './components/ProfitLossTab';
import SuppliersSettingsTab from './components/SuppliersSettingsTab';

function WarkasPosApp() {
    const [activeTab, setActiveTab] = useState('pos');
    const [theme, setTheme] = useState(() => localStorage.getItem('warkas_theme') || 'dark');
    const [loading, setLoading] = useState(true);
    const [showMoreDrawer, setShowMoreDrawer] = useState(false);
    const [data, setData] = useState({
        me: null,
        store: null,
        products: [],
        categories: [],
        suppliers: [],
        customers: [],
        catalog_count: 0,
        catalog_samples: [],
        recent_sales: [],
        receivable_sales: [],
        stock_opnames: [],
        profit_loss: null,
        settings: {},
    });
    const [toast, setToast] = useState(null);
    const [appInstalled, setAppInstalled] = useState(false);

    useEffect(() => subscribeInstallState(({ installed }) => setAppInstalled(installed)), []);

    useEffect(() => {
        localStorage.setItem('warkas_theme', theme);
        document.documentElement.classList.remove('theme-light', 'theme-dark');
        document.documentElement.classList.add(theme === 'light' ? 'theme-light' : 'theme-dark');
    }, [theme]);

    const toggleTheme = () => {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    };

    const notify = useCallback((message, type = 'success') => {
        setToast({ message, type });
        setTimeout(() => {
            setToast(null);
        }, 3500);
    }, []);

    const loadBootstrapData = useCallback(async () => {
        try {
            const res = await apiFetch('/api/pos/bootstrap');
            setData(res);
        } catch (err) {
            notify(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [notify]);

    useEffect(() => {
        loadBootstrapData();
    }, [loadBootstrapData]);

    const lowStockCount = (data.products || []).filter(
        (p) => Number(p.stock) <= Number(p.min_stock_alert || 5)
    ).length;

    const isOwner = data.me?.role === 'owner';
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

    // ownerOnly: disembunyikan dari kasir (server juga menolak aksesnya).
    const allNavItems = [
        { id: 'pos', label: 'Kasir (POS)', shortLabel: 'Kasir', icon: ShoppingCart },
        {
            id: 'inventory',
            label: 'Stok & Inventaris',
            shortLabel: 'Stok',
            icon: Package,
            badge: lowStockCount,
        },
        {
            id: 'scan_stock',
            label: 'Scan Input Stok',
            shortLabel: 'Scan+',
            icon: Barcode,
            isHighlight: true,
            ownerOnly: true,
        },
        {
            id: 'receivables',
            label: 'Piutang & Bon WA',
            shortLabel: 'Piutang',
            icon: Clock,
            badge: data.receivable_sales?.length || 0,
        },
        {
            id: 'stock_opname',
            label: 'Stok Opname',
            shortLabel: 'Opname',
            desc: 'Sandingkan stok sistem vs fisik & cek selisih',
            icon: ClipboardCheck,
            ownerOnly: true,
            inMoreMenu: true,
        },
        {
            id: 'bulk_edit',
            label: 'Edit Masal Produk',
            shortLabel: 'Massal',
            desc: 'Ubah harga, markup & hapus banyak produk',
            icon: Layers,
            ownerOnly: true,
            inMoreMenu: true,
        },
        {
            id: 'profit_loss',
            label: 'Laporan Laba Rugi',
            shortLabel: 'Laba/Rugi',
            desc: 'Omzet, HPP, biaya operasional & laba bersih',
            icon: TrendingUp,
            ownerOnly: true,
            inMoreMenu: true,
        },
        {
            id: 'suppliers',
            label: 'Supplier & Pengaturan',
            shortLabel: 'Supplier',
            desc: 'Distributor, pelanggan & WhatsApp Gateway',
            icon: Truck,
            ownerOnly: true,
            inMoreMenu: true,
        },
    ];
    const navItems = allNavItems.filter((item) => isOwner || !item.ownerOnly);
    const mobilePrimaryTabs = navItems.filter((item) => !item.inMoreMenu);
    const mobileMoreTabs = navItems.filter((item) => item.inMoreMenu);
    const isMoreTabActive = mobileMoreTabs.some((item) => item.id === activeTab);

    useEffect(() => {
        if (!navItems.some((item) => item.id === activeTab)) {
            setActiveTab('pos');
        }
    }, [navItems, activeTab]);

    const activeNavObj = navItems.find((n) => n.id === activeTab) || navItems[0];

    const switchTab = (tabId) => {
        setActiveTab(tabId);
        setShowMoreDrawer(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <div
            className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col transition-colors duration-200 ${
                theme === 'light' ? 'theme-light' : 'theme-dark'
            }`}
        >
            {/* TOP APP BAR (Ringkas & Anti-Tumpang Tindih di HP, 2 Baris Rapi di Desktop) */}
            <header className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40">
                <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2.5">
                    {/* Brand & Active Screen Info */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-900/30 shrink-0">
                            <Store className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h1 className="font-extrabold text-sm sm:text-base tracking-tight text-white truncate leading-tight">
                                {data.settings?.store_name || data.store?.name || 'WARKAS POS'}
                            </h1>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5 leading-tight">
                                <span className="md:hidden font-semibold text-emerald-400">
                                    {activeNavObj.shortLabel}
                                </span>
                                <span className="md:hidden"> · </span>
                                {data.me ? `${data.me.name} (${data.me.role_label})` : 'Memuat akun...'}
                            </p>
                        </div>
                    </div>

                    {/* Aksi Header Kanan (Kompak di HP, Lengkap di Desktop) */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        {!appInstalled && (
                            <button
                                type="button"
                                onClick={requestInstall}
                                title="Install Warkas di HP / komputer ini"
                                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                <span>Install</span>
                            </button>
                        )}
                        {isOwner && (
                            <a
                                href="/tim"
                                title="Kelola akun kasir"
                                className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold whitespace-nowrap transition"
                            >
                                <Users className="w-4 h-4 text-emerald-400" />
                                <span className="text-slate-200">Kasir</span>
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={toggleTheme}
                            title={theme === 'dark' ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}
                            aria-label={theme === 'dark' ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}
                            className="w-9 h-9 sm:w-auto sm:px-3 sm:py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer shrink-0"
                        >
                            {theme === 'dark' ? (
                                <>
                                    <Sun className="w-4 h-4 text-amber-400" />
                                    <span className="hidden sm:inline text-slate-200">Light</span>
                                </>
                            ) : (
                                <>
                                    <Moon className="w-4 h-4 text-slate-700" />
                                    <span className="hidden sm:inline text-slate-800">Dark</span>
                                </>
                            )}
                        </button>
                        <form method="POST" action="/logout" className="shrink-0">
                            <input type="hidden" name="_token" value={csrfToken} />
                            <button
                                type="submit"
                                title="Keluar"
                                aria-label="Keluar"
                                className="w-9 h-9 sm:w-auto sm:px-3 sm:py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                            >
                                <LogOut className="w-4 h-4 text-rose-400" />
                                <span className="hidden sm:inline text-slate-200">Keluar</span>
                            </button>
                        </form>
                    </div>
                </div>

                {/* Desktop Navigation Strip (Baris terpisah agar 8 tab selalu lega & tidak pernah bertabrakan di Tablet/Laptop) */}
                <div className="hidden md:block border-t border-slate-800/80">
                    <div className="max-w-7xl mx-auto px-4 py-2 overflow-x-auto no-scrollbar">
                        <nav className="flex items-center gap-1.5">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active = activeTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => switchTab(item.id)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition cursor-pointer ${
                                            active
                                                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/30'
                                                : 'bg-slate-950/60 text-slate-400 hover:text-white hover:bg-slate-800'
                                        }`}
                                    >
                                        <Icon className="w-4 h-4" />
                                        {item.label}
                                        {item.badge > 0 && (
                                            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-500 text-slate-950 font-bold">
                                                {item.badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </nav>
                    </div>
                </div>
            </header>

            {/* Toast Notification (Tidak menghalangi klik navbar) */}
            {toast && (
                <div className="fixed top-[66px] md:top-auto md:bottom-6 right-3 left-3 md:left-auto z-50 md:max-w-sm pointer-events-none">
                    <div
                        className={`px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-2.5 text-xs font-semibold pointer-events-auto ${
                            toast.type === 'error'
                                ? 'bg-rose-950 border-rose-500 text-rose-200'
                                : 'bg-emerald-950 border-emerald-500 text-emerald-200'
                        }`}
                    >
                        {toast.type === 'error' ? (
                            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        <span className="flex-1 leading-snug">{toast.message}</span>
                    </div>
                </div>
            )}

            {/* Main Content Area (Padding bawah aman dari Bottom Navbar + Floating Cart Bar + Home Bar iOS) */}
            <main className="max-w-7xl w-full mx-auto px-3 sm:px-4 pt-3 sm:pt-5 pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))] md:pb-8 flex-1">
                {loading ? (
                    <div className="py-20 text-center text-slate-400 text-sm">
                        Memuat aplikasi kasir, 50.600 katalog produk Indonesia & laporan keuangan...
                    </div>
                ) : (
                    <>
                        {activeTab === 'pos' && (
                            <PosCashierTab
                                products={data.products}
                                categories={data.categories}
                                customers={data.customers}
                                settings={data.settings}
                                onCheckoutSuccess={loadBootstrapData}
                                notify={notify}
                            />
                        )}
                        {activeTab === 'inventory' && (
                            <InventoryStockTab
                                products={data.products}
                                categories={data.categories}
                                suppliers={data.suppliers}
                                onRefresh={loadBootstrapData}
                                onGoToScanTab={() => switchTab('scan_stock')}
                                onGoToBulkEdit={() => switchTab('bulk_edit')}
                                onGoToStockOpname={() => switchTab('stock_opname')}
                                notify={notify}
                                canManage={isOwner}
                            />
                        )}
                        {isOwner && activeTab === 'stock_opname' && (
                            <StockOpnameTab
                                products={data.products}
                                categories={data.categories}
                                stockOpnames={data.stock_opnames}
                                onRefresh={loadBootstrapData}
                                notify={notify}
                            />
                        )}
                        {isOwner && activeTab === 'scan_stock' && (
                            <ScanStockTab
                                categories={data.categories}
                                suppliers={data.suppliers}
                                catalogSamples={data.catalog_samples}
                                catalogCount={data.catalog_count}
                                onProductSaved={loadBootstrapData}
                                notify={notify}
                            />
                        )}
                        {isOwner && activeTab === 'bulk_edit' && (
                            <BulkEditTab
                                products={data.products}
                                categories={data.categories}
                                suppliers={data.suppliers}
                                onUpdated={loadBootstrapData}
                                notify={notify}
                            />
                        )}
                        {activeTab === 'receivables' && (
                            <ReceivablesTab
                                receivableSales={data.receivable_sales}
                                recentSales={data.recent_sales}
                                onRefresh={loadBootstrapData}
                                notify={notify}
                            />
                        )}
                        {isOwner && activeTab === 'profit_loss' && (
                            <ProfitLossTab initialReport={data.profit_loss} notify={notify} />
                        )}
                        {isOwner && activeTab === 'suppliers' && (
                            <SuppliersSettingsTab
                                suppliers={data.suppliers}
                                customers={data.customers}
                                settings={data.settings}
                                onRefresh={loadBootstrapData}
                                notify={notify}
                            />
                        )}
                    </>
                )}
            </main>

            {/* NATIVE-STYLE MOBILE BOTTOM NAVIGATION BAR (5 Slot Proporsional Tanpa Geser / Tumpang Tindih) */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-lg border-t border-slate-800 pb-safe shadow-[0_-6px_24px_rgb(0,0,0,0.3)]">
                <div
                    className={`grid items-center px-1.5 pt-1.5 pb-1 ${
                        isOwner ? 'grid-cols-5' : 'grid-cols-3'
                    }`}
                >
                    {mobilePrimaryTabs.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id && !showMoreDrawer;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => switchTab(item.id)}
                                className={`relative flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
                                    active
                                        ? 'text-emerald-400 font-bold'
                                        : 'text-slate-400 hover:text-slate-200 font-medium'
                                }`}
                            >
                                <div
                                    className={`relative p-1.5 rounded-xl transition ${
                                        active
                                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40'
                                            : item.isHighlight
                                            ? 'bg-emerald-600/15 text-emerald-400 border border-emerald-500/30'
                                            : ''
                                    }`}
                                >
                                    <Icon className="w-[18px] h-[18px]" />
                                    {item.badge > 0 && (
                                        <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                                            {item.badge > 99 ? '99+' : item.badge}
                                        </span>
                                    )}
                                </div>
                                <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">
                                    {item.shortLabel}
                                </span>
                            </button>
                        );
                    })}

                    {/* Tombol "Menu" (Lainnya) Khusus Pemilik */}
                    {isOwner && (
                        <button
                            type="button"
                            onClick={() => setShowMoreDrawer((prev) => !prev)}
                            className={`relative flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
                                showMoreDrawer || isMoreTabActive
                                    ? 'text-emerald-400 font-bold'
                                    : 'text-slate-400 hover:text-slate-200 font-medium'
                            }`}
                        >
                            <div
                                className={`relative p-1.5 rounded-xl transition ${
                                    showMoreDrawer || isMoreTabActive
                                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40'
                                        : ''
                                }`}
                            >
                                <LayoutGrid className="w-[18px] h-[18px]" />
                            </div>
                            <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">
                                Lainnya
                            </span>
                        </button>
                    )}
                </div>
            </nav>

            {/* SLIDE-UP DRAWER MENU LAINNYA (KHUSUS HP) */}
            {showMoreDrawer && (
                <div
                    className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex flex-col justify-end"
                    onClick={() => setShowMoreDrawer(false)}
                >
                    <div
                        className="bg-slate-900 border-t border-slate-700 rounded-t-3xl p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <div>
                                <h3 className="font-bold text-sm text-white">Menu Lainnya</h3>
                                <p className="text-[11px] text-slate-400">
                                    Kelola stok opname, edit masal, laporan & tim kasir
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowMoreDrawer(false)}
                                className="w-9 h-9 bg-slate-800 text-slate-300 rounded-xl flex items-center justify-center cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            {mobileMoreTabs.map((item) => {
                                const Icon = item.icon;
                                const active = activeTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => switchTab(item.id)}
                                        className={`text-left p-3.5 rounded-2xl border transition space-y-1.5 cursor-pointer ${
                                            active
                                                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                                : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-700'
                                        }`}
                                    >
                                        <div
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                                                active
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-slate-800 text-emerald-400'
                                            }`}
                                        >
                                            <Icon className="w-4 h-4" />
                                        </div>
                                        <div className="font-bold text-xs text-white leading-snug">
                                            {item.label}
                                        </div>
                                        <p className="text-[10px] text-slate-400 leading-snug line-clamp-2">
                                            {item.desc}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Pintasan Akun Kasir & Install PWA */}
                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
                            <a
                                href="/tim"
                                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2.5 text-xs font-bold text-slate-200"
                            >
                                <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span>Kelola Kasir</span>
                            </a>
                            {!appInstalled && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowMoreDrawer(false);
                                        requestInstall();
                                    }}
                                    className="p-3 rounded-xl bg-emerald-600 text-white flex items-center gap-2.5 text-xs font-bold cursor-pointer"
                                >
                                    <Download className="w-4 h-4 shrink-0" />
                                    <span>Install Aplikasi</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

const container = document.getElementById('warkas-pos-root');
if (container) {
    createRoot(container).render(<WarkasPosApp />);
}
