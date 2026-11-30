@extends('layouts.panel')

@section('title', 'Masuk')

@section('content')
    <div class="max-w-sm mx-auto mt-10">
        <div class="flex items-center gap-3 mb-6">
            <img src="/icons/icon-192.png" alt="" class="w-11 h-11 rounded-xl">
            <div>
                <h1 class="font-extrabold text-lg text-white">Masuk ke Warkas</h1>
                <p class="text-xs text-slate-400">Kasir, stok & laporan toko Anda</p>
            </div>
        </div>

        <form method="POST" action="{{ route('login.attempt') }}" class="space-y-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
            @csrf
            <label class="block">
                <span class="text-xs font-semibold text-slate-300">Email</span>
                <input type="email" name="email" value="{{ old('email') }}" required autofocus autocomplete="username"
                       class="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500">
            </label>
            <label class="block">
                <span class="text-xs font-semibold text-slate-300">Password</span>
                <input type="password" name="password" required autocomplete="current-password"
                       class="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500">
            </label>
            <label class="flex items-center gap-2 text-xs text-slate-400">
                <input type="checkbox" name="remember" value="1" class="rounded">
                Ingat saya di perangkat ini
            </label>
            <button class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer">Masuk</button>
        </form>

        <button type="button" data-pwa-install hidden
                class="mt-3 w-full py-2.5 rounded-xl border border-emerald-600 text-emerald-300 hover:bg-emerald-950 text-sm font-bold cursor-pointer">
            📲 Install Aplikasi Warkas
        </button>

        <p class="text-center text-[11px] text-slate-500 mt-4">Belum punya akun? Hubungi admin Warkas untuk didaftarkan.</p>
    </div>
@endsection
