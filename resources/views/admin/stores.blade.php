@extends('layouts.panel')

@section('title', 'Kelola Toko')

@php
    $input = 'mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500';
    $label = 'text-xs font-semibold text-slate-300';
@endphp

@section('content')
    <div class="flex items-end justify-between gap-3 mb-5">
        <div>
            <h1 class="font-extrabold text-xl text-white">Kelola Toko</h1>
            <p class="text-xs text-slate-400">{{ $stores->count() }} toko terdaftar · {{ $stores->where('is_active', true)->count() }} aktif</p>
        </div>
    </div>

    <details class="mb-6 bg-slate-900 border border-slate-800 rounded-2xl" @if ($errors->any() || $stores->isEmpty()) open @endif>
        <summary class="px-5 py-4 cursor-pointer font-bold text-sm text-emerald-300">+ Daftarkan toko baru</summary>
        <form method="POST" action="{{ route('admin.stores.store') }}" class="px-5 pb-5 grid gap-4 sm:grid-cols-2">
            @csrf
            <p class="sm:col-span-2 text-[11px] uppercase tracking-wide font-bold text-slate-500">Data toko</p>
            <label class="block sm:col-span-2"><span class="{{ $label }}">Nama toko</span>
                <input name="store_name" value="{{ old('store_name') }}" required class="{{ $input }}"></label>
            <label class="block"><span class="{{ $label }}">No. HP / WA toko</span>
                <input name="store_phone" value="{{ old('store_phone') }}" class="{{ $input }}"></label>
            <label class="block"><span class="{{ $label }}">Alamat</span>
                <input name="store_address" value="{{ old('store_address') }}" class="{{ $input }}"></label>

            <p class="sm:col-span-2 text-[11px] uppercase tracking-wide font-bold text-slate-500 mt-2">Akun pemilik</p>
            <label class="block"><span class="{{ $label }}">Nama pemilik</span>
                <input name="owner_name" value="{{ old('owner_name') }}" required class="{{ $input }}"></label>
            <label class="block"><span class="{{ $label }}">Email login</span>
                <input type="email" name="owner_email" value="{{ old('owner_email') }}" required class="{{ $input }}"></label>
            <label class="block"><span class="{{ $label }}">Password awal (min. 8 karakter)</span>
                <input type="text" name="owner_password" required minlength="8" autocomplete="off" class="{{ $input }}"></label>
            <div class="sm:col-span-2">
                <button class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer">Buat toko & akun pemilik</button>
            </div>
        </form>
    </details>

    <div class="space-y-4">
        @forelse ($stores as $store)
            <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 {{ $store->is_active ? '' : 'opacity-60' }}">
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="min-w-0">
                        <h2 class="font-bold text-white">{{ $store->name }}
                            @unless ($store->is_active)
                                <span class="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300">Nonaktif</span>
                            @endunless
                        </h2>
                        <p class="text-xs text-slate-400">{{ $store->phone ?: 'Tanpa no. HP' }} · {{ $store->address ?: 'Tanpa alamat' }} · dibuat {{ $store->created_at->format('d/m/Y') }}</p>
                    </div>
                    <form method="POST" action="{{ route('admin.stores.toggle', $store) }}"
                          onsubmit="return confirm('{{ $store->is_active ? 'Nonaktifkan toko ini? Semua user-nya tidak bisa login.' : 'Aktifkan kembali toko ini?' }}')">
                        @csrf
                        <button class="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-700 hover:bg-slate-800 cursor-pointer">
                            {{ $store->is_active ? 'Nonaktifkan toko' : 'Aktifkan toko' }}
                        </button>
                    </form>
                </div>

                <div class="mt-4 divide-y divide-slate-800 border-t border-slate-800">
                    @foreach ($store->users as $member)
                        <div class="py-3 flex flex-wrap items-center justify-between gap-2">
                            <div class="min-w-0 text-sm">
                                <span class="font-semibold text-slate-100">{{ $member->name }}</span>
                                <span class="text-slate-400">· {{ $member->email }} · {{ $member->roleLabel() }}</span>
                                @unless ($member->is_active)
                                    <span class="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300">Nonaktif</span>
                                @endunless
                            </div>
                            <div class="flex flex-wrap items-center gap-2">
                                <form method="POST" action="{{ route('admin.users.password', $member) }}" class="flex gap-1.5">
                                    @csrf
                                    <input type="text" name="password" placeholder="Password baru" minlength="8" required autocomplete="off"
                                           class="w-36 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs">
                                    <button class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 cursor-pointer">Ganti</button>
                                </form>
                                <form method="POST" action="{{ route('admin.users.toggle', $member) }}">
                                    @csrf
                                    <button class="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-700 hover:bg-slate-800 cursor-pointer">
                                        {{ $member->is_active ? 'Nonaktifkan' : 'Aktifkan' }}
                                    </button>
                                </form>
                            </div>
                        </div>
                    @endforeach
                </div>

                <details class="mt-3">
                    <summary class="cursor-pointer text-xs font-semibold text-emerald-300">+ Tambah user ke toko ini</summary>
                    <form method="POST" action="{{ route('admin.stores.users.store', $store) }}" class="mt-3 grid gap-3 sm:grid-cols-4">
                        @csrf
                        <input name="name" placeholder="Nama" required class="{{ $input }} mt-0">
                        <input type="email" name="email" placeholder="Email" required class="{{ $input }} mt-0">
                        <input type="text" name="password" placeholder="Password (min. 8)" minlength="8" required autocomplete="off" class="{{ $input }} mt-0">
                        <div class="flex gap-2">
                            <select name="role" class="{{ $input }} mt-0">
                                <option value="cashier">Kasir</option>
                                <option value="owner">Pemilik</option>
                            </select>
                            <button class="px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">Tambah</button>
                        </div>
                    </form>
                </details>
            </section>
        @empty
            <p class="text-sm text-slate-400">Belum ada toko. Daftarkan toko pertama di atas.</p>
        @endforelse
    </div>
@endsection
