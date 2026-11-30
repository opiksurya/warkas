<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password', 'store_id', 'role', 'is_active'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /** Pengelola platform Warkas; tidak terikat ke toko mana pun. */
    public const ROLE_SUPER_ADMIN = 'super_admin';

    /** Pemilik toko: akses penuh ke data tokonya sendiri. */
    public const ROLE_OWNER = 'owner';

    /** Kasir: transaksi, cek stok, dan piutang saja. */
    public const ROLE_CASHIER = 'cashier';

    public const STORE_ROLES = [self::ROLE_OWNER, self::ROLE_CASHIER];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function isSuperAdmin(): bool
    {
        return $this->role === self::ROLE_SUPER_ADMIN;
    }

    public function isOwner(): bool
    {
        return $this->role === self::ROLE_OWNER;
    }

    public function roleLabel(): string
    {
        return match ($this->role) {
            self::ROLE_SUPER_ADMIN => 'Super Admin',
            self::ROLE_OWNER => 'Pemilik',
            default => 'Kasir',
        };
    }

    /** Boleh masuk: akun aktif, dan (kecuali super admin) tokonya juga aktif. */
    public function canSignIn(): bool
    {
        if (! $this->is_active) {
            return false;
        }

        return $this->isSuperAdmin() || (bool) $this->store?->is_active;
    }
}
