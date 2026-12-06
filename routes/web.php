<?php

use App\Http\Controllers\Admin\StoreController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\PosApiController;
use App\Http\Controllers\TeamController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Halaman Struk Digital Publik (Link dari WhatsApp Bon) — tanpa login
Route::get('/struk/{token}', [PosApiController::class, 'publicReceipt'])->name('public.receipt');

Route::middleware('guest')->group(function () {
    Route::get('/login', [LoginController::class, 'show'])->name('login');
    Route::post('/login', [LoginController::class, 'login'])->name('login.attempt');
});

Route::middleware(['auth', 'active'])->group(function () {
    Route::post('/logout', [LoginController::class, 'logout'])->name('logout');

    // Halaman Utama Aplikasi React POS (Warkas) — super admin diarahkan ke panel admin
    Route::get('/', function (Request $request) {
        return $request->user()->isSuperAdmin()
            ? redirect()->route('admin.stores.index')
            : view('app');
    })->name('pos.app');

    // Endpoint JSON API untuk React Frontend (data otomatis dibatasi ke toko user)
    Route::prefix('api/pos')->middleware('role:owner,cashier')->group(function () {
        // Pemilik & kasir
        Route::get('/bootstrap', [PosApiController::class, 'bootstrap']);
        Route::get('/barcode-lookup', [PosApiController::class, 'lookupBarcode']);
        Route::get('/indonesia-catalog', [PosApiController::class, 'searchIndonesiaCatalog']);
        Route::post('/checkout', [PosApiController::class, 'checkout']);
        Route::post('/sales/{sale}/send-wa', [PosApiController::class, 'sendWhatsAppReceipt']);
        Route::post('/sales/{sale}/pay-receivable', [PosApiController::class, 'payReceivable']);
        Route::post('/customers', [PosApiController::class, 'storeCustomer']);

        // Pemilik saja
        Route::middleware('role:owner')->group(function () {
            Route::post('/products/scan-save', [PosApiController::class, 'storeOrRestockProduct']);
            Route::post('/products/bulk-update', [PosApiController::class, 'bulkUpdateProducts']);
            Route::post('/products/bulk-delete', [PosApiController::class, 'bulkDeleteProducts']);
            Route::delete('/products/{product}', [PosApiController::class, 'deleteProduct']);
            Route::post('/stock-opnames', [PosApiController::class, 'storeStockOpname']);
            Route::post('/suppliers', [PosApiController::class, 'storeSupplier']);
            Route::get('/reports/profit-loss', [PosApiController::class, 'profitLossReport']);
            Route::post('/expenses', [PosApiController::class, 'storeExpense']);
            Route::post('/settings', [PosApiController::class, 'saveSettings']);
        });
    });

    // Pemilik mengelola kasir tokonya
    Route::prefix('tim')->name('team.')->middleware('role:owner')->group(function () {
        Route::get('/', [TeamController::class, 'index'])->name('index');
        Route::post('/', [TeamController::class, 'store'])->name('store');
        Route::post('/{user}/toggle', [TeamController::class, 'toggle'])->name('toggle');
        Route::post('/{user}/password', [TeamController::class, 'resetPassword'])->name('password');
    });

    // Super admin mengelola toko
    Route::prefix('admin')->name('admin.')->middleware('role:super_admin')->group(function () {
        Route::get('/', [StoreController::class, 'index'])->name('stores.index');
        Route::post('/stores', [StoreController::class, 'store'])->name('stores.store');
        Route::post('/stores/{store}/toggle', [StoreController::class, 'toggle'])->name('stores.toggle');
        Route::post('/stores/{store}/users', [StoreController::class, 'addUser'])->name('stores.users.store');
        Route::post('/users/{user}/toggle', [StoreController::class, 'toggleUser'])->name('users.toggle');
        Route::post('/users/{user}/password', [StoreController::class, 'resetPassword'])->name('users.password');
    });
});
