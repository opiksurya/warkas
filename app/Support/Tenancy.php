<?php

namespace App\Support;

use App\Models\Store;
use Closure;
use Illuminate\Support\Facades\Auth;

/**
 * Menentukan toko (tenant) yang sedang aktif.
 *
 * Secara default toko diambil dari user yang login, sehingga route model
 * binding dan query di mana pun otomatis ikut tersaring. Kode tanpa login
 * (struk publik, seeder, console) memakai run() untuk menetapkan toko secara
 * eksplisit selama closure berjalan.
 */
class Tenancy
{
    private ?int $forcedStoreId = null;

    private bool $forced = false;

    public function id(): ?int
    {
        if ($this->forced) {
            return $this->forcedStoreId;
        }

        return Auth::user()?->store_id;
    }

    /**
     * @template T
     *
     * @param  Closure(): T  $callback
     * @return T
     */
    public function run(Store|int $store, Closure $callback): mixed
    {
        $previous = [$this->forced, $this->forcedStoreId];
        $this->forced = true;
        $this->forcedStoreId = $store instanceof Store ? $store->id : $store;

        try {
            return $callback();
        } finally {
            [$this->forced, $this->forcedStoreId] = $previous;
        }
    }
}
