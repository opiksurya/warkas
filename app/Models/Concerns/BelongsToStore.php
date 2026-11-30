<?php

namespace App\Models\Concerns;

use App\Models\Store;
use App\Support\Tenancy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * Data milik satu toko. Semua query otomatis dibatasi ke toko aktif, dan
 * tanpa toko aktif query tidak mengembalikan apa pun (gagal tertutup),
 * sehingga data toko lain tidak pernah bocor karena lupa menambah filter.
 */
trait BelongsToStore
{
    public static function bootBelongsToStore(): void
    {
        static::addGlobalScope('store', function (Builder $query) {
            $storeId = app(Tenancy::class)->id();
            $column = $query->getModel()->qualifyColumn('store_id');

            $storeId === null
                ? $query->whereRaw('1 = 0')
                : $query->where($column, $storeId);
        });

        static::creating(function ($model) {
            if ($model->store_id !== null) {
                return;
            }

            $storeId = app(Tenancy::class)->id();
            if ($storeId === null) {
                throw new LogicException('Tidak ada toko aktif untuk menyimpan '.static::class.'.');
            }

            $model->store_id = $storeId;
        });
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }
}
