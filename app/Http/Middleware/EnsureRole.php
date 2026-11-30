<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Pemakaian: ->middleware('role:owner') atau 'role:owner,cashier'.
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $role = $request->user()?->role;

        if (! in_array($role, $roles, true)) {
            abort(403, 'Anda tidak punya akses ke fitur ini.');
        }

        return $next($request);
    }
}
