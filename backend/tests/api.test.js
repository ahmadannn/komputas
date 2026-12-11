const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stockai-test-'));
  const dbFilePath = path.join(tmpDir, 'db.json');
  const { server } = createApp({ dbFilePath });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          })
      });
    });
  });
}

test('HTTP Health, Auth (Register & Login), and Protected Route Enforcement', async () => {
  const ctx = await startTestServer();
  try {
    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    const unauthRes = await fetch(`${ctx.baseUrl}/api/dashboard`);
    assert.equal(unauthRes.status, 401);

    const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Staf Baru',
        email: 'staf@stockai.demo',
        password: 'password123',
        role: 'Admin Gudang'
      })
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();
    assert.equal(regJson.ok, true);
    assert.ok(regJson.token);
    assert.equal(regJson.user.email, 'staf@stockai.demo');

    const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@stockai.demo',
        password: 'admin123'
      })
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.ok(loginJson.token);
  } finally {
    await ctx.close();
  }
});

test('CRUD Products, Suppliers, Stock Transactions, and Restock AI Recommendations', async () => {
  const ctx = await startTestServer();
  try {
    const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@stockai.demo',
        password: 'admin123'
      })
    });
    const { token } = await loginRes.json();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    };

    // Dashboard check
    const dashRes = await fetch(`${ctx.baseUrl}/api/dashboard`, { headers });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.summary.totalProducts, 4);

    // Restock AI recommendation matches Tugas 10 wireframe calculation for Beras 5 kg
    const aiRes = await fetch(`${ctx.baseUrl}/api/restock-recommendations`, { headers });
    assert.equal(aiRes.status, 200);
    const aiJson = await aiRes.json();
    const beras = aiJson.items.find((i) => i.productName === 'Beras 5 kg');
    assert.ok(beras);
    assert.equal(beras.currentStock, 12);
    assert.equal(beras.minStock, 10);
    assert.equal(beras.avgDailyOut, 4);
    assert.equal(beras.leadTime, 3);
    assert.equal(beras.reorderPoint, 22);
    assert.equal(beras.targetStock, 32);
    assert.equal(beras.suggestedRestock, 20);
    assert.equal(beras.priority, 'PRIORITAS');

    // Create supplier
    const supRes = await fetch(`${ctx.baseUrl}/api/suppliers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'CV Sejahtera', phone: '081999888777', leadTime: 4 })
    });
    assert.equal(supRes.status, 201);
    const supJson = await supRes.json();

    // Create product
    const prodRes = await fetch(`${ctx.baseUrl}/api/products`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Kopi Bubuk 250g',
        sku: 'KPI-250',
        supplierId: supJson.item.id,
        stock: 20,
        minStock: 8
      })
    });
    assert.equal(prodRes.status, 201);
    const prodJson = await prodRes.json();
    assert.equal(prodJson.item.status, 'Aman');

    // Create OUT transaction -> reduces stock from 20 to 14
    const trxOutRes = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        productId: prodJson.item.id,
        type: 'OUT',
        quantity: 6,
        date: '2026-11-18'
      })
    });
    assert.equal(trxOutRes.status, 201);
    const trxOutJson = await trxOutRes.json();
    assert.equal(trxOutJson.updatedStock, 14);

    // Reject OUT exceeding stock
    const badTrxRes = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        productId: prodJson.item.id,
        type: 'OUT',
        quantity: 99,
        date: '2026-11-18'
      })
    });
    assert.equal(badTrxRes.status, 400);

    // Delete transaction reverts stock back to 20
    const delTrxRes = await fetch(`${ctx.baseUrl}/api/transactions/${trxOutJson.item.id}`, {
      method: 'DELETE',
      headers
    });
    assert.equal(delTrxRes.status, 200);

    const prodsAfter = await (await fetch(`${ctx.baseUrl}/api/products?q=KPI-250`, { headers })).json();
    assert.equal(prodsAfter.items[0].stock, 20);
  } finally {
    await ctx.close();
  }
});
