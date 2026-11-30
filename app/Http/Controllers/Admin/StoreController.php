<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Store;
use App\Models\StoreSetting;
use App\Models\User;
use App\Support\Tenancy;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\View\View;

/**
 * Panel super admin: mendaftarkan toko baru beserta akun pemiliknya,
 * menambah user ke toko, serta menonaktifkan toko atau user.
 */
class StoreController extends Controller
{
    public function index(): View
    {
        $stores = Store::with(['users' => fn ($q) => $q->orderByRaw("role = 'owner' desc")->orderBy('name')])
            ->orderBy('name')
            ->get();

        return view('admin.stores', compact('stores'));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'store_name' => 'required|string|max:120',
            'store_phone' => 'nullable|string|max:30',
            'store_address' => 'nullable|string|max:500',
            'owner_name' => 'required|string|max:120',
            'owner_email' => 'required|email|max:255|unique:users,email',
            'owner_password' => ['required', 'string', Password::min(8)],
        ]);

        $store = DB::transaction(function () use ($data) {
            $store = Store::create([
                'name' => $data['store_name'],
                'slug' => $this->uniqueSlug($data['store_name']),
                'phone' => $data['store_phone'] ?? null,
                'address' => $data['store_address'] ?? null,
                'is_active' => true,
            ]);

            User::create([
                'store_id' => $store->id,
                'name' => $data['owner_name'],
                'email' => $data['owner_email'],
                'password' => $data['owner_password'],
                'role' => User::ROLE_OWNER,
                'is_active' => true,
            ]);

            // Isi awal pengaturan struk dari data toko; pemilik bisa mengubahnya nanti.
            app(Tenancy::class)->run($store, function () use ($store) {
                StoreSetting::setVal('store_name', $store->name);
                StoreSetting::setVal('store_address', $store->address ?? '');
                StoreSetting::setVal('store_phone', $store->phone ?? '');
                StoreSetting::setVal('wa_gateway_url', 'https://api.fonnte.com/send');
            });

            return $store;
        });

        return back()->with('status', "Toko {$store->name} dibuat. Pemilik bisa login dengan {$data['owner_email']}.");
    }

    public function toggle(Store $store): RedirectResponse
    {
        $store->update(['is_active' => ! $store->is_active]);

        return back()->with('status', "Toko {$store->name} ".($store->is_active ? 'diaktifkan.' : 'dinonaktifkan. Semua user-nya tidak bisa login.'));
    }

    public function addUser(Request $request, Store $store): RedirectResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => ['required', 'string', Password::min(8)],
            'role' => ['required', Rule::in(User::STORE_ROLES)],
        ]);

        $store->users()->create($data + ['is_active' => true]);

        return back()->with('status', "User {$data['email']} ditambahkan ke {$store->name}.");
    }

    public function toggleUser(Request $request, User $user): RedirectResponse
    {
        abort_if($user->is($request->user()), 422, 'Tidak bisa menonaktifkan akun sendiri.');

        $user->update(['is_active' => ! $user->is_active]);

        return back()->with('status', "Akun {$user->email} ".($user->is_active ? 'diaktifkan.' : 'dinonaktifkan.'));
    }

    public function resetPassword(Request $request, User $user): RedirectResponse
    {
        $data = $request->validate([
            'password' => ['required', 'string', Password::min(8)],
        ]);

        $user->update(['password' => $data['password']]);

        return back()->with('status', "Password {$user->email} sudah diganti.");
    }

    private function uniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'toko';
        $slug = $base;
        $i = 2;
        while (Store::where('slug', $slug)->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        return $slug;
    }
}
