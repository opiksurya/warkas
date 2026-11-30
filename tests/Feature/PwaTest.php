<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PwaTest extends TestCase
{
    use RefreshDatabase;

    public function test_manifest_lists_installable_icons_that_exist(): void
    {
        $manifest = json_decode(file_get_contents(public_path('manifest.json')), true);

        $this->assertSame('standalone', $manifest['display']);
        $this->assertSame('/', $manifest['scope']);

        $sizes = collect($manifest['icons'])->pluck('sizes')->all();
        $this->assertContains('192x192', $sizes);
        $this->assertContains('512x512', $sizes);
        $this->assertTrue(collect($manifest['icons'])->contains('purpose', 'maskable'));

        foreach ($manifest['icons'] as $icon) {
            $this->assertFileExists(public_path(ltrim($icon['src'], '/')));
        }
        $this->assertFileExists(public_path('sw.js'));
        $this->assertFileExists(public_path('offline.html'));
    }

    public function test_login_page_links_manifest_and_shows_install_button(): void
    {
        $this->get('/login')
            ->assertOk()
            ->assertSee('rel="manifest" href="/manifest.json"', false)
            ->assertSee('apple-touch-icon', false)
            ->assertSee('data-pwa-install', false);
    }

    public function test_pos_app_shell_links_manifest(): void
    {
        $store = Store::create(['name' => 'Toko A', 'slug' => 'toko-a', 'is_active' => true]);

        $this->actingAs(User::factory()->owner($store)->create())
            ->get('/')
            ->assertOk()
            ->assertSee('rel="manifest" href="/manifest.json"', false);
    }

    public function test_service_worker_never_caches_pages_or_api(): void
    {
        $sw = file_get_contents(public_path('sw.js'));

        // Hanya aset statis yang masuk cache; halaman & API berisi data toko.
        $this->assertStringContainsString("url.pathname.startsWith('/build/')", $sw);
        $this->assertStringNotContainsString("startsWith('/api", $sw);
        $this->assertSame(1, substr_count($sw, 'cache.put('));
    }
}
