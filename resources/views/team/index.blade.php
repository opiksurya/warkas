@extends('layouts.panel')

@section('title', 'Kelola Kasir')

@php
    $input = 'w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500';
@endphp

@section('content')
    <h1 class="font-extrabold text-xl text-white">Kelola Kasir</h1>
    <p class="text-xs text-slate-400 mb-5">Akun kasir hanya bisa transaksi kasir, cek stok, dan mencatat piutang. Laporan laba rugi, harga, dan pengaturan tetap khusus pemilik.</p>

    <section class="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-5">
        <h2 class="font-bold text-sm text-emerald-300 mb-3">+ Tambah kasir</h2>
        <form method="POST" action="{{ route('team.store') }}" class="grid gap-3 sm:grid-cols-4">
            @csrf
            <input name="name" value="{{ old('name') }}" placeholder="Nama kasir" required class="{{ $input }}">
            <input type="email" name="email" value="{{ old('email') }}" placeholder="Email login" required class="{{ $input }}">
            <input type="text" name="password" placeholder="Password (min. 8)" minlength="8" required autocomplete="off" class="{{ $input }}">
            <button class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer">Tambah kasir</button>
        </form>
    </section>

    <section class="bg-slate-900 border border-slate-800 rounded-2xl divide-y divide-slate-800">
        @foreach ($members as $member)
            <div class="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div class="text-sm min-w-0">
                    <span class="font-semibold text-slate-100">{{ $member->name }}</span>
                    <span class="text-slate-400">· {{ $member->email }} · {{ $member->roleLabel() }}</span>
                    @unless ($member->is_active)
                        <span class="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300">Nonaktif</span>
                    @endunless
                </div>
                @if ($member->role === \App\Models\User::ROLE_CASHIER)
                    <div class="flex flex-wrap items-center gap-2">
                        <form method="POST" action="{{ route('team.password', $member) }}" class="flex gap-1.5">
                            @csrf
                            <input type="text" name="password" placeholder="Password baru" minlength="8" required autocomplete="off"
                                   class="w-36 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs">
                            <button class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 cursor-pointer">Ganti</button>
                        </form>
                        <form method="POST" action="{{ route('team.toggle', $member) }}">
                            @csrf
                            <button class="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-700 hover:bg-slate-800 cursor-pointer">
                                {{ $member->is_active ? 'Nonaktifkan' : 'Aktifkan' }}
                            </button>
                        </form>
                    </div>
                @endif
            </div>
        @endforeach
    </section>
@endsection
