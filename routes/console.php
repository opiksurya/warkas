<?php

use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('warkas:super-admin {email} {--name=Admin Warkas}', function (string $email) {
    $password = Str::password(16, symbols: false);

    $user = User::updateOrCreate(['email' => $email], [
        'name' => $this->option('name'),
        'password' => $password,
        'store_id' => null,
        'role' => User::ROLE_SUPER_ADMIN,
        'is_active' => true,
    ]);

    $this->info(($user->wasRecentlyCreated ? 'Super admin dibuat' : 'Password super admin diganti').": {$email}");
    $this->line("Password: {$password}");
})->purpose('Buat akun super admin Warkas (atau ganti password-nya)');
