<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\StoreSetting;
use App\Models\User;
use App\Support\Tenancy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use LogicException;
use Tests\TestCase;

class MultiTenancyTest extends TestCase
{
    use RefreshDatabase;

    private function makeStore(string $name): array
    {
        $store = Store::create(['name' => $name, 'slug' => str($name)->slug(), 'is_active' => true]);
        app(Tenancy::class)->run($store, fn () => StoreSetting::setVal('store_name', $name));

        return [
            $store,
            User::factory()->owner($store)->create(),
            User::factory()->cashier($store)->create(),
        ];
    }

    private function productPayload(array $overrides = []): array
    {
        return $overrides + [
            'barcode' => '8990001000012',
            'name' => 'Indomie Goreng',
            'base_unit' => 'PCS',
            'cost_price' => 2800,
            'markup_type' => 'percentage',
            'markup_value' => 20,
            'auto_round' => true,
            'selling_price' => 3400,
            'stock_input' => 50,
            'stock_mode' => 'add',
        ];
    }

    private function createProductAs(User $owner, array $overrides = []): int
    {
        return $this->actingAs($owner)
            ->postJson('/api/pos/products/scan-save', $this->productPayload($overrides))
            ->assertOk()
            ->json('product.id');
    }

    private function checkoutAs(User $user, int $productId): TestResponse
    {
        return $this->actingAs($user)->postJson('/api/pos/checkout', [
            'items' => [['product_id' => $productId, 'qty' => 2, 'unit_price' => 3400]],
            'payment_method' => 'cash',
            'paid_amount' => 10000,
        ]);
    }

    public function test_stores_cannot_see_or_touch_each_others_data(): void
    {
        [, $ownerA] = $this->makeStore('Toko A');
        [, $ownerB] = $this->makeStore('Toko B');

        $productA = $this->createProductAs($ownerA);

        $bootB = $this->actingAs($ownerB)->getJson('/api/pos/bootstrap')->assertOk();
        $this->assertCount(0, $bootB->json('products'));
        $this->assertSame('Toko B', $bootB->json('settings.store_name'));

        $this->actingAs($ownerB)->deleteJson("/api/pos/products/{$productA}")->assertNotFound();
        $this->actingAs($ownerB)->postJson('/api/pos/products/bulk-delete', ['product_ids' => [$productA]])
            ->assertOk()
            ->assertJsonPath('deleted_count', 0);
        $this->checkoutAs($ownerB, $productA)->assertStatus(422);
        $this->actingAs($ownerB)->postJson('/api/pos/products/bulk-update', [
            'mode' => 'inline',
            'items' => [['id' => $productA, 'selling_price' => 1]],
        ])->assertOk();

        $this->actingAs($ownerA);
        $this->assertSame(3400.0, Product::findOrFail($productA)->selling_price);
        $this->assertSame(50.0, Product::findOrFail($productA)->stock);
    }

    public function test_same_barcode_and_invoice_numbers_are_allowed_in_different_stores(): void
    {
        [, $ownerA] = $this->makeStore('Toko A');
        [, $ownerB] = $this->makeStore('Toko B');

        $productA = $this->createProductAs($ownerA);
        $productB = $this->createProductAs($ownerB);
        $this->assertNotSame($productA, $productB);

        $invoiceA = $this->checkoutAs($ownerA, $productA)->assertOk()->json('sale.invoice_number');
        $invoiceB = $this->checkoutAs($ownerB, $productB)->assertOk()->json('sale.invoice_number');
        $this->assertSame($invoiceA, $invoiceB);
    }

    public function test_receipt_sale_of_another_store_is_not_reachable_through_api(): void
    {
        [, $ownerA] = $this->makeStore('Toko A');
        [, $ownerB] = $this->makeStore('Toko B');
        $saleA = $this->checkoutAs($ownerA, $this->createProductAs($ownerA))->json('sale.id');

        $this->actingAs($ownerB)
            ->postJson("/api/pos/sales/{$saleA}/pay-receivable", ['amount' => 1000, 'payment_method' => 'cash'])
            ->assertNotFound();
        $this->actingAs($ownerB)->postJson("/api/pos/sales/{$saleA}/send-wa")->assertNotFound();
    }

    public function test_public_receipt_uses_the_receipts_own_store_without_login(): void
    {
        [, $ownerA] = $this->makeStore('Toko Sumber Rejeki');
        $token = $this->checkoutAs($ownerA, $this->createProductAs($ownerA))->json('sale.receipt_token');

        auth()->logout();
        $this->get("/struk/{$token}")
            ->assertOk()
            ->assertSee('Toko Sumber Rejeki')
            ->assertSee('Indomie Goreng');
        $this->get('/struk/token-tidak-ada')->assertNotFound();
    }

    public function test_cashier_can_sell_but_not_manage_the_store(): void
    {
        [, $owner, $cashier] = $this->makeStore('Toko A');
        $productId = $this->createProductAs($owner);
        $this->actingAs($owner)->postJson('/api/pos/settings', [
            'settings' => ['wa_gateway_token' => 'rahasia-token'],
        ])->assertOk();

        $boot = $this->actingAs($cashier)->getJson('/api/pos/bootstrap')->assertOk();
        $this->assertSame('cashier', $boot->json('me.role'));
        $this->assertNull($boot->json('profit_loss'));
        $this->assertNull($boot->json('settings.wa_gateway_token'));
        $this->assertCount(1, $boot->json('products'));

        $sale = $this->checkoutAs($cashier, $productId)->assertOk();
        $this->assertSame($cashier->name, $sale->json('sale.cashier_name'));

        $this->actingAs($cashier)->postJson('/api/pos/products/scan-save', $this->productPayload())->assertForbidden();
        $this->actingAs($cashier)->deleteJson("/api/pos/products/{$productId}")->assertForbidden();
        $this->actingAs($cashier)->getJson('/api/pos/reports/profit-loss')->assertForbidden();
        $this->actingAs($cashier)->postJson('/api/pos/settings', ['settings' => ['store_name' => 'X']])->assertForbidden();
        $this->actingAs($cashier)->get('/tim')->assertForbidden();
        $this->actingAs($cashier)->get('/admin')->assertForbidden();
    }

    public function test_settings_only_accept_known_keys_and_public_gateway_urls(): void
    {
        [, $owner] = $this->makeStore('Toko A');

        $this->actingAs($owner)->postJson('/api/pos/settings', [
            'settings' => ['wa_gateway_url' => 'http://127.0.0.1:3334/'],
        ])->assertStatus(422);
        $this->actingAs($owner)->postJson('/api/pos/settings', [
            'settings' => ['wa_gateway_url' => 'https://localhost/send'],
        ])->assertStatus(422);

        $this->actingAs($owner)->postJson('/api/pos/settings', [
            'settings' => ['store_name' => 'Toko A Baru', 'is_admin' => '1'],
        ])->assertOk()->assertJsonPath('settings.store_name', 'Toko A Baru')
            ->assertJsonMissingPath('settings.is_admin');
    }

    public function test_super_admin_registers_a_store_whose_owner_can_then_log_in(): void
    {
        $admin = User::factory()->superAdmin()->create();

        $this->actingAs($admin)->get('/')->assertRedirect(route('admin.stores.index'));
        $this->actingAs($admin)->post('/admin/stores', [
            'store_name' => 'Warung Bu Siti',
            'store_phone' => '0812000111',
            'owner_name' => 'Siti',
            'owner_email' => 'siti@example.com',
            'owner_password' => 'rahasia123',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/admin')->assertOk()->assertSee('Warung Bu Siti');
        $this->post('/logout');

        $this->post('/login', ['email' => 'siti@example.com', 'password' => 'rahasia123'])->assertRedirect('/');
        $boot = $this->getJson('/api/pos/bootstrap')->assertOk();
        $this->assertSame('Warung Bu Siti', $boot->json('store.name'));
        $this->assertSame('Warung Bu Siti', $boot->json('settings.store_name'));
        $this->assertSame('0812000111', $boot->json('settings.store_phone'));
        $this->get('/admin')->assertForbidden();
    }

    public function test_deactivated_store_locks_out_its_users(): void
    {
        $admin = User::factory()->superAdmin()->create();
        [$store, $owner] = $this->makeStore('Toko A');

        $this->actingAs($admin)->post("/admin/stores/{$store->id}/toggle")->assertRedirect();
        $this->assertFalse($store->fresh()->is_active);

        $this->actingAs($owner->fresh())->getJson('/api/pos/bootstrap')->assertUnauthorized();
        $this->assertGuest();

        $this->post('/login', ['email' => $owner->email, 'password' => 'password'])
            ->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_owner_manages_only_cashiers_of_their_own_store(): void
    {
        [, $ownerA] = $this->makeStore('Toko A');
        [, $ownerB, $cashierB] = $this->makeStore('Toko B');

        $this->actingAs($ownerA)->post('/tim', [
            'name' => 'Kasir Baru',
            'email' => 'kasir.baru@example.com',
            'password' => 'rahasia123',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $newCashier = User::where('email', 'kasir.baru@example.com')->firstOrFail();
        $this->assertSame($ownerA->store_id, $newCashier->store_id);
        $this->assertSame(User::ROLE_CASHIER, $newCashier->role);

        $this->actingAs($ownerA)->post("/tim/{$cashierB->id}/toggle")->assertNotFound();
        $this->actingAs($ownerA)->post("/tim/{$ownerB->id}/password", ['password' => 'gantibaru123'])->assertNotFound();
        $this->assertTrue($cashierB->fresh()->is_active);
    }

    public function test_login_is_throttled_after_repeated_failures(): void
    {
        [, $owner] = $this->makeStore('Toko A');

        foreach (range(1, 5) as $_) {
            $this->post('/login', ['email' => $owner->email, 'password' => 'salah']);
        }

        $this->post('/login', ['email' => $owner->email, 'password' => 'password'])
            ->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_queries_without_an_active_store_return_nothing_and_writes_fail(): void
    {
        [, $owner] = $this->makeStore('Toko A');
        $this->createProductAs($owner);
        auth()->logout();

        $this->assertSame(0, Product::count());
        $this->assertSame(1, Product::withoutGlobalScope('store')->count());

        $this->expectException(LogicException::class);
        Product::create(['barcode' => 'x', 'name' => 'Tanpa toko']);
    }
}
