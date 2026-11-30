<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Password;
use Illuminate\View\View;

/**
 * Pemilik toko mengelola akun kasir di tokonya sendiri.
 */
class TeamController extends Controller
{
    public function index(Request $request): View
    {
        $store = $request->user()->store;
        $members = $store->users()->orderByRaw("role = 'owner' desc")->orderBy('name')->get();

        return view('team.index', compact('store', 'members'));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => ['required', 'string', Password::min(8)],
        ]);

        $request->user()->store->users()->create($data + [
            'role' => User::ROLE_CASHIER,
            'is_active' => true,
        ]);

        return back()->with('status', "Kasir {$data['name']} ditambahkan. Login dengan {$data['email']}.");
    }

    public function toggle(Request $request, User $user): RedirectResponse
    {
        $this->authorizeCashier($request, $user);

        $user->update(['is_active' => ! $user->is_active]);

        return back()->with('status', "Akun {$user->name} ".($user->is_active ? 'diaktifkan.' : 'dinonaktifkan.'));
    }

    public function resetPassword(Request $request, User $user): RedirectResponse
    {
        $this->authorizeCashier($request, $user);

        $data = $request->validate([
            'password' => ['required', 'string', Password::min(8)],
        ]);

        $user->update(['password' => $data['password']]);

        return back()->with('status', "Password {$user->name} sudah diganti.");
    }

    /** Pemilik hanya boleh mengubah kasir di tokonya sendiri. */
    private function authorizeCashier(Request $request, User $user): void
    {
        abort_unless(
            $user->store_id === $request->user()->store_id && $user->role === User::ROLE_CASHIER,
            404
        );
    }
}
