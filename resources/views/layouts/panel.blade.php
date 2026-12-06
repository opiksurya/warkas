<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#020617">
    <title>@yield('title') · WARKAS POS</title>
    @include('partials.pwa-head')
    @vite(['resources/css/app.css', 'resources/js/pwa.js'])
</head>
<body class="min-h-screen bg-slate-950 text-slate-100 antialiased">
    @auth
        <header class="border-b border-slate-800 bg-slate-900/95 sticky top-0 z-40">
            <div class="max-w-5xl mx-auto px-3.5 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
                <div class="min-w-0 flex-1">
                    <p class="font-extrabold text-sm tracking-tight text-white truncate">WARKAS POS</p>
                    <p class="text-[11px] text-slate-400 truncate">
                        {{ auth()->user()->name }} · {{ auth()->user()->roleLabel() }}
                        @if (auth()->user()->store) · {{ auth()->user()->store->name }} @endif
                    </p>
                </div>
                <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button type="button" data-pwa-install hidden
                            class="px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer">Install</button>
                    @unless (auth()->user()->isSuperAdmin())
                        <a href="/" class="px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700">Kasir</a>
                    @endunless
                    <form method="POST" action="{{ route('logout') }}">
                        @csrf
                        <button class="px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold border border-slate-700 hover:bg-slate-800 cursor-pointer">Keluar</button>
                    </form>
                </div>
            </div>
        </header>
    @endauth

    <main class="max-w-5xl mx-auto px-4 py-6">
        @if (session('status'))
            <div class="mb-4 px-4 py-3 rounded-2xl border border-emerald-500 bg-emerald-950 text-emerald-200 text-sm">{{ session('status') }}</div>
        @endif
        @if ($errors->any())
            <div class="mb-4 px-4 py-3 rounded-2xl border border-rose-500 bg-rose-950 text-rose-200 text-sm">
                @foreach ($errors->all() as $error)
                    <p>{{ $error }}</p>
                @endforeach
            </div>
        @endif

        @yield('content')
    </main>
</body>
</html>
