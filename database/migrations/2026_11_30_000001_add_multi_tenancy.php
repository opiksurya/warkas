<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Multi-tenant: setiap toko (stores) punya data sendiri.
 *
 * Semua tabel data toko mendapat kolom store_id, dan kolom yang dulu unik
 * secara global (barcode, nomor invoice, slug, dst.) sekarang unik per toko,
 * supaya dua toko boleh menjual barcode yang sama atau sama-sama punya
 * INV-20261130-0001. Katalog produk Indonesia tetap dipakai bersama.
 */
return new class extends Migration
{
    /** Tabel data toko => kolom yang harus unik per toko. */
    private const TENANT_TABLES = [
        'categories' => ['slug'],
        'suppliers' => ['code'],
        'products' => ['barcode'],
        'customers' => [],
        'purchases' => ['invoice_number'],
        'purchase_items' => [],
        'sales' => ['invoice_number'],
        'sale_items' => [],
        'receivable_payments' => [],
        'operational_expenses' => [],
        'store_settings' => ['key'],
        'stock_opnames' => ['reference_number'],
        'stock_opname_items' => [],
    ];

    public function up(): void
    {
        Schema::create('stores', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('phone', 30)->nullable();
            $table->text('address')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('store_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            // super_admin (pengelola Warkas, tanpa toko) | owner | cashier
            $table->string('role', 20)->default('cashier')->after('password');
            $table->boolean('is_active')->default(true)->after('role');
        });

        foreach (self::TENANT_TABLES as $tableName => $uniqueColumns) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->foreignId('store_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            });

            foreach ($uniqueColumns as $column) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName, $column) {
                    $table->dropUnique("{$tableName}_{$column}_unique");
                    $table->unique(['store_id', $column]);
                });
            }
        }

        $this->assignExistingRowsToDefaultStore();
    }

    /**
     * Instalasi lama yang sudah berisi data (sebelum multi-tenant) dipindahkan
     * ke satu toko "Toko Utama" supaya datanya tidak hilang dari aplikasi.
     */
    private function assignExistingRowsToDefaultStore(): void
    {
        $hasRows = collect(array_keys(self::TENANT_TABLES))
            ->contains(fn (string $table) => DB::table($table)->exists());

        if (! $hasRows) {
            return;
        }

        $storeId = DB::table('stores')->insertGetId([
            'name' => 'Toko Utama',
            'slug' => 'toko-utama',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        foreach (array_keys(self::TENANT_TABLES) as $table) {
            DB::table($table)->whereNull('store_id')->update(['store_id' => $storeId]);
        }
    }

    public function down(): void
    {
        foreach (array_reverse(self::TENANT_TABLES, true) as $tableName => $uniqueColumns) {
            foreach ($uniqueColumns as $column) {
                Schema::table($tableName, function (Blueprint $table) use ($column) {
                    $table->dropUnique(['store_id', $column]);
                    $table->unique($column);
                });
            }

            Schema::table($tableName, function (Blueprint $table) {
                $table->dropConstrainedForeignId('store_id');
            });
        }

        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('store_id');
            $table->dropColumn(['role', 'is_active']);
        });

        Schema::dropIfExists('stores');
    }
};
