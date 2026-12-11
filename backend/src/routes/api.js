const { URL } = require('node:url');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('../utils/auth');
const { sendJson, sendError, parseJsonBody } = require('../utils/http');
const { computeProductStatus, buildRestockRecommendations } = require('../services/restockService');

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

function getAuthUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return verifyToken(token);
}

function enrichProducts(data, searchQuery = '') {
  const suppliersById = new Map(data.suppliers.map((s) => [s.id, s]));
  const query = searchQuery.trim().toLowerCase();

  return data.products
    .map((p) => {
      const supplier = suppliersById.get(p.supplierId);
      return {
        ...p,
        supplierName: supplier ? supplier.name : '-',
        status: computeProductStatus(p)
      };
    })
    .filter((p) => {
      if (!query) return true;
      return (
        p.name.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query) ||
        p.supplierName.toLowerCase().includes(query)
      );
    });
}

function enrichTransactions(data) {
  const productsById = new Map(data.products.map((p) => [p.id, p]));
  return [...data.transactions]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((trx) => {
      const product = productsById.get(trx.productId);
      return {
        ...trx,
        productName: product ? product.name : 'Produk terhapus'
      };
    });
}

function createApiHandler(store) {
  return async function handleRequest(req, res) {
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method;

    try {
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'Stock AI Management API',
          protocol: 'HTTP/1.1',
          timestamp: new Date().toISOString()
        });
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await parseJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const role = body.role === 'Pemilik Toko' ? 'Pemilik Toko' : 'Admin Gudang';

        if (!name || !email || password.length < 6) {
          sendError(res, 400, 'Nama, email valid, dan password minimal 6 karakter wajib diisi');
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          sendError(res, 400, 'Format email tidak valid');
          return;
        }

        const data = store.read();
        if (data.users.some((u) => u.email.toLowerCase() === email)) {
          sendError(res, 409, 'Email sudah terdaftar');
          return;
        }

        const newUser = {
          id: store.nextId('usr', data.users),
          name,
          email,
          passwordHash: hashPassword(password),
          role,
          createdAt: new Date().toISOString()
        };
        data.users.push(newUser);
        store.write(data);

        const userSafe = sanitizeUser(newUser);
        const token = signToken(userSafe);
        sendJson(res, 201, { ok: true, token, user: userSafe });
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await parseJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');

        if (!email || !password) {
          sendError(res, 400, 'Email dan password wajib diisi');
          return;
        }

        const data = store.read();
        const user = data.users.find((u) => u.email.toLowerCase() === email);
        if (!user || !verifyPassword(password, user.passwordHash)) {
          sendError(res, 401, 'Email atau password salah');
          return;
        }

        const userSafe = sanitizeUser(user);
        const token = signToken(userSafe);
        sendJson(res, 200, { ok: true, token, user: userSafe });
        return;
      }

      const authUser = getAuthUser(req);
      if (!authUser) {
        sendError(res, 401, 'Autentikasi diperlukan. Silakan login terlebih dahulu.');
        return;
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        sendJson(res, 200, { ok: true, user: authUser });
        return;
      }

      if (method === 'GET' && pathname === '/api/dashboard') {
        const data = store.read();
        const products = enrichProducts(data);
        const attentionProducts = products.filter(
          (p) => p.status === 'Restock' || p.status === 'Menipis'
        );
        const recommendations = buildRestockRecommendations(data);
        const priorityCount = recommendations.filter((r) => r.priority === 'PRIORITAS').length;

        sendJson(res, 200, {
          ok: true,
          summary: {
            totalProducts: products.length,
            lowStockCount: attentionProducts.length,
            totalTransactions: data.transactions.length,
            totalSuppliers: data.suppliers.length,
            priorityRestockCount: priorityCount
          },
          attentionProducts: attentionProducts.map((p) => ({
            ...p,
            displayStatus: p.status === 'Restock' ? 'Perlu restock' : p.status
          }))
        });
        return;
      }

      // PRODUCTS CRUD
      if (method === 'GET' && pathname === '/api/products') {
        const q = url.searchParams.get('q') || '';
        const data = store.read();
        sendJson(res, 200, { ok: true, items: enrichProducts(data, q) });
        return;
      }

      if (method === 'POST' && pathname === '/api/products') {
        const body = await parseJsonBody(req);
        const name = String(body.name || '').trim();
        const sku = String(body.sku || '').trim().toUpperCase();
        const supplierId = String(body.supplierId || '').trim();
        const stock = Number(body.stock);
        const minStock = Number(body.minStock);

        if (!name || !sku || !supplierId || Number.isNaN(stock) || Number.isNaN(minStock)) {
          sendError(res, 400, 'Semua field produk (nama, SKU, supplier, stok awal, stok minimum) wajib diisi');
          return;
        }
        if (stock < 0 || minStock < 0) {
          sendError(res, 400, 'Stok awal dan stok minimum tidak boleh negatif');
          return;
        }

        const data = store.read();
        if (!data.suppliers.some((s) => s.id === supplierId)) {
          sendError(res, 400, 'Supplier yang dipilih tidak ditemukan');
          return;
        }
        if (data.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
          sendError(res, 409, `SKU "${sku}" sudah digunakan`);
          return;
        }

        const newProduct = {
          id: store.nextId('prod', data.products),
          name,
          sku,
          supplierId,
          stock,
          minStock
        };
        data.products.push(newProduct);
        store.write(data);

        const created = enrichProducts(data).find((p) => p.id === newProduct.id);
        sendJson(res, 201, { ok: true, item: created });
        return;
      }

      const productMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (productMatch) {
        const productId = productMatch[1];
        const data = store.read();
        const idx = data.products.findIndex((p) => p.id === productId);
        if (idx === -1) {
          sendError(res, 404, 'Produk tidak ditemukan');
          return;
        }

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          const name = String(body.name ?? data.products[idx].name).trim();
          const sku = String(body.sku ?? data.products[idx].sku).trim().toUpperCase();
          const supplierId = String(body.supplierId ?? data.products[idx].supplierId).trim();
          const stock = body.stock !== undefined ? Number(body.stock) : data.products[idx].stock;
          const minStock = body.minStock !== undefined ? Number(body.minStock) : data.products[idx].minStock;

          if (!name || !sku || Number.isNaN(stock) || Number.isNaN(minStock) || stock < 0 || minStock < 0) {
            sendError(res, 400, 'Data pembaruan produk tidak valid');
            return;
          }
          if (!data.suppliers.some((s) => s.id === supplierId)) {
            sendError(res, 400, 'Supplier tidak ditemukan');
            return;
          }
          if (data.products.some((p) => p.id !== productId && p.sku.toLowerCase() === sku.toLowerCase())) {
            sendError(res, 409, `SKU "${sku}" sudah digunakan produk lain`);
            return;
          }

          data.products[idx] = { id: productId, name, sku, supplierId, stock, minStock };
          store.write(data);
          const updated = enrichProducts(data).find((p) => p.id === productId);
          sendJson(res, 200, { ok: true, item: updated });
          return;
        }

        if (method === 'DELETE') {
          data.products.splice(idx, 1);
          data.transactions = data.transactions.filter((t) => t.productId !== productId);
          store.write(data);
          sendJson(res, 200, { ok: true, deletedId: productId });
          return;
        }
      }

      // SUPPLIERS CRUD
      if (method === 'GET' && pathname === '/api/suppliers') {
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const data = store.read();
        const items = data.suppliers.filter((s) => {
          if (!q) return true;
          return s.name.toLowerCase().includes(q) || s.phone.toLowerCase().includes(q);
        });
        sendJson(res, 200, { ok: true, items });
        return;
      }

      if (method === 'POST' && pathname === '/api/suppliers') {
        const body = await parseJsonBody(req);
        const name = String(body.name || '').trim();
        const phone = String(body.phone || '').trim();
        const leadTime = Number(body.leadTime);

        if (!name || !phone || Number.isNaN(leadTime) || leadTime < 1) {
          sendError(res, 400, 'Nama supplier, telepon, dan lead time (>= 1 hari) wajib diisi');
          return;
        }

        const data = store.read();
        const newSupplier = {
          id: store.nextId('sup', data.suppliers),
          name,
          phone,
          leadTime
        };
        data.suppliers.push(newSupplier);
        store.write(data);
        sendJson(res, 201, { ok: true, item: newSupplier });
        return;
      }

      const supplierMatch = pathname.match(/^\/api\/suppliers\/([^/]+)$/);
      if (supplierMatch) {
        const supplierId = supplierMatch[1];
        const data = store.read();
        const idx = data.suppliers.findIndex((s) => s.id === supplierId);
        if (idx === -1) {
          sendError(res, 404, 'Supplier tidak ditemukan');
          return;
        }

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          const name = String(body.name ?? data.suppliers[idx].name).trim();
          const phone = String(body.phone ?? data.suppliers[idx].phone).trim();
          const leadTime = body.leadTime !== undefined ? Number(body.leadTime) : data.suppliers[idx].leadTime;

          if (!name || !phone || Number.isNaN(leadTime) || leadTime < 1) {
            sendError(res, 400, 'Data pembaruan supplier tidak valid');
            return;
          }

          data.suppliers[idx] = { id: supplierId, name, phone, leadTime };
          store.write(data);
          sendJson(res, 200, { ok: true, item: data.suppliers[idx] });
          return;
        }

        if (method === 'DELETE') {
          if (data.products.some((p) => p.supplierId === supplierId)) {
            sendError(res, 409, 'Supplier masih digunakan oleh produk. Ubah supplier produk terlebih dahulu.');
            return;
          }
          data.suppliers.splice(idx, 1);
          store.write(data);
          sendJson(res, 200, { ok: true, deletedId: supplierId });
          return;
        }
      }

      // TRANSACTIONS CRUD
      if (method === 'GET' && pathname === '/api/transactions') {
        const data = store.read();
        sendJson(res, 200, { ok: true, items: enrichTransactions(data) });
        return;
      }

      if (method === 'POST' && pathname === '/api/transactions') {
        const body = await parseJsonBody(req);
        const productId = String(body.productId || '').trim();
        const type = String(body.type || '').toUpperCase();
        const quantity = Number(body.quantity);
        const date = String(body.date || new Date().toISOString().slice(0, 10)).trim();
        const note = String(body.note || '').trim();

        if (!productId || !['IN', 'OUT'].includes(type) || Number.isNaN(quantity) || quantity <= 0 || !date) {
          sendError(res, 400, 'Produk, jenis transaksi (IN/OUT), jumlah (> 0), dan tanggal wajib valid');
          return;
        }

        const data = store.read();
        const product = data.products.find((p) => p.id === productId);
        if (!product) {
          sendError(res, 404, 'Produk tidak ditemukan');
          return;
        }

        if (type === 'OUT' && product.stock < quantity) {
          sendError(res, 400, `Stok tidak mencukupi. Stok ${product.name} saat ini ${product.stock} unit.`);
          return;
        }

        product.stock = type === 'IN' ? product.stock + quantity : product.stock - quantity;

        const newTrx = {
          id: store.nextId('trx', data.transactions),
          productId,
          type,
          quantity,
          date,
          note
        };
        data.transactions.push(newTrx);
        store.write(data);

        const created = enrichTransactions(data).find((t) => t.id === newTrx.id);
        sendJson(res, 201, { ok: true, item: created, updatedStock: product.stock });
        return;
      }

      const trxMatch = pathname.match(/^\/api\/transactions\/([^/]+)$/);
      if (trxMatch) {
        const trxId = trxMatch[1];
        const data = store.read();
        const idx = data.transactions.findIndex((t) => t.id === trxId);
        if (idx === -1) {
          sendError(res, 404, 'Transaksi tidak ditemukan');
          return;
        }

        const oldTrx = data.transactions[idx];

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          const nextProductId = String(body.productId ?? oldTrx.productId).trim();
          const nextType = String(body.type ?? oldTrx.type).toUpperCase();
          const nextQuantity = body.quantity !== undefined ? Number(body.quantity) : oldTrx.quantity;
          const nextDate = String(body.date ?? oldTrx.date).trim();
          const nextNote = String(body.note ?? oldTrx.note ?? '').trim();

          if (!['IN', 'OUT'].includes(nextType) || Number.isNaN(nextQuantity) || nextQuantity <= 0 || !nextDate) {
            sendError(res, 400, 'Data pembaruan transaksi tidak valid');
            return;
          }

          const oldProduct = data.products.find((p) => p.id === oldTrx.productId);
          const nextProduct = data.products.find((p) => p.id === nextProductId);
          if (!nextProduct) {
            sendError(res, 404, 'Produk tujuan tidak ditemukan');
            return;
          }

          // Revert old transaction impact
          if (oldProduct) {
            const reverted = oldTrx.type === 'IN'
              ? oldProduct.stock - oldTrx.quantity
              : oldProduct.stock + oldTrx.quantity;
            if (reverted < 0) {
              sendError(res, 400, 'Perubahan transaksi menyebabkan stok produk sebelumnya negatif');
              return;
            }
            oldProduct.stock = reverted;
          }

          // Apply new transaction impact
          const applied = nextType === 'IN'
            ? nextProduct.stock + nextQuantity
            : nextProduct.stock - nextQuantity;
          if (applied < 0) {
            sendError(res, 400, `Stok ${nextProduct.name} tidak mencukupi untuk transaksi keluar ini`);
            return;
          }
          nextProduct.stock = applied;

          data.transactions[idx] = {
            id: trxId,
            productId: nextProductId,
            type: nextType,
            quantity: nextQuantity,
            date: nextDate,
            note: nextNote
          };
          store.write(data);

          const updated = enrichTransactions(data).find((t) => t.id === trxId);
          sendJson(res, 200, { ok: true, item: updated });
          return;
        }

        if (method === 'DELETE') {
          const product = data.products.find((p) => p.id === oldTrx.productId);
          if (product) {
            const reverted = oldTrx.type === 'IN'
              ? product.stock - oldTrx.quantity
              : product.stock + oldTrx.quantity;
            if (reverted < 0) {
              sendError(res, 400, 'Transaksi IN tidak dapat dihapus karena stok saat ini sudah terpakai');
              return;
            }
            product.stock = reverted;
          }
          data.transactions.splice(idx, 1);
          store.write(data);
          sendJson(res, 200, { ok: true, deletedId: trxId });
          return;
        }
      }

      // RESTOCK AI RECOMMENDATIONS
      if (method === 'GET' && pathname === '/api/restock-recommendations') {
        const data = store.read();
        const items = buildRestockRecommendations(data);
        sendJson(res, 200, {
          ok: true,
          items,
          note: 'Rekomendasi berbasis aturan (prototipe)'
        });
        return;
      }

      sendError(res, 404, `Endpoint ${method} ${pathname} tidak ditemukan`);
    } catch (err) {
      const status = err.statusCode || 500;
      sendError(res, status, err.message || 'Terjadi kesalahan pada server');
    }
  };
}

module.exports = {
  createApiHandler
};
