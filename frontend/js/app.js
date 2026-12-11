(function () {
  const state = {
    user: null,
    currentView: 'dashboard',
    suppliers: [],
    products: [],
    transactions: []
  };

  const els = {
    apiStatusBadge: document.getElementById('api-status-badge'),
    userPill: document.getElementById('user-pill'),
    toast: document.getElementById('toast'),
    authContainer: document.getElementById('auth-container'),
    viewLogin: document.getElementById('view-login'),
    viewRegister: document.getElementById('view-register'),
    appShell: document.getElementById('app-shell'),
    navItems: document.querySelectorAll('.nav-item'),
    pages: {
      dashboard: document.getElementById('page-dashboard'),
      products: document.getElementById('page-products'),
      suppliers: document.getElementById('page-suppliers'),
      transactions: document.getElementById('page-transactions'),
      restock: document.getElementById('page-restock')
    }
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(message, type = 'success') {
    els.toast.textContent = message;
    els.toast.className = `toast ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.className = 'toast hidden';
    }, 3200);
  }

  async function checkApiHealth() {
    try {
      await StockApi.health();
      els.apiStatusBadge.textContent = `HTTP Online (${StockApi.getApiBaseUrl()})`;
      els.apiStatusBadge.className = 'topbar-badge online';
    } catch {
      els.apiStatusBadge.textContent = `HTTP Offline (${StockApi.getApiBaseUrl()})`;
      els.apiStatusBadge.className = 'topbar-badge offline';
    }
  }

  function showAuthScreen(mode = 'login') {
    els.appShell.classList.add('hidden');
    els.authContainer.classList.remove('hidden');
    els.userPill.classList.add('hidden');
    if (mode === 'register') {
      els.viewLogin.classList.add('hidden');
      els.viewRegister.classList.remove('hidden');
    } else {
      els.viewRegister.classList.add('hidden');
      els.viewLogin.classList.remove('hidden');
    }
  }

  function showAppShell(user) {
    state.user = user;
    els.authContainer.classList.add('hidden');
    els.appShell.classList.remove('hidden');
    els.userPill.textContent = `${user.name} (${user.role})`;
    els.userPill.classList.remove('hidden');
    navigateTo(state.currentView || 'dashboard');
  }

  async function navigateTo(view) {
    state.currentView = view;
    els.navItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    Object.entries(els.pages).forEach(([key, section]) => {
      section.classList.toggle('hidden', key !== view);
    });

    try {
      if (view === 'dashboard') await loadDashboard();
      if (view === 'products') await loadProductsView();
      if (view === 'suppliers') await loadSuppliersView();
      if (view === 'transactions') await loadTransactionsView();
      if (view === 'restock') await loadRestockView();
    } catch (err) {
      if (err.status === 401) {
        StockApi.clearSession();
        showAuthScreen('login');
      }
      showToast(err.message, 'error');
    }
  }

  function badgeClassForStatus(status) {
    const s = String(status).toLowerCase();
    if (s === 'aman') return 'badge badge-aman';
    return 'badge badge-restock';
  }

  // 03 Dashboard
  async function loadDashboard() {
    const data = await StockApi.dashboard();
    document.getElementById('kpi-products').textContent = data.summary.totalProducts;
    document.getElementById('kpi-low-stock').textContent = data.summary.lowStockCount;
    document.getElementById('kpi-transactions').textContent = data.summary.totalTransactions;

    const tbody = document.getElementById('dashboard-attention-body');
    if (data.attentionProducts.length === 0) {
      tbody.innerHTML = '<tr><td colspan="3" class="empty-cell">Semua stok dalam kondisi aman.</td></tr>';
      return;
    }

    tbody.innerHTML = data.attentionProducts
      .map(
        (item) => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.stock)}</td>
        <td><span class="${badgeClassForStatus(item.status)}">${escapeHtml(item.displayStatus)}</span></td>
      </tr>`
      )
      .join('');
  }

  // 04 Products
  async function loadProductsView() {
    const q = document.getElementById('product-search').value.trim();
    const [prodRes, supRes] = await Promise.all([
      StockApi.getProducts(q),
      StockApi.getSuppliers()
    ]);
    state.products = prodRes.items;
    state.suppliers = supRes.items;

    const supSelect = document.getElementById('prod-supplier');
    supSelect.innerHTML = state.suppliers
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${escapeHtml(s.leadTime)} hari)</option>`)
      .join('');

    const tbody = document.getElementById('products-table-body');
    if (state.products.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Belum ada produk yang cocok.</td></tr>';
      return;
    }

    tbody.innerHTML = state.products
      .map(
        (p) => `
      <tr>
        <td>${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.sku)}</td>
        <td>${escapeHtml(p.supplierName)}</td>
        <td>${escapeHtml(p.stock)}</td>
        <td><span class="${badgeClassForStatus(p.status)}">${escapeHtml(p.status)}</span></td>
        <td>
          <button type="button" class="action-link" data-edit-product="${escapeHtml(p.id)}">Edit</button>
          <span class="action-sep">/</span>
          <button type="button" class="action-link danger" data-delete-product="${escapeHtml(p.id)}">Hapus</button>
        </td>
      </tr>`
      )
      .join('');
  }

  function resetProductForm() {
    document.getElementById('prod-id').value = '';
    document.getElementById('product-form').reset();
    document.getElementById('prod-min-stock').value = '10';
    document.getElementById('product-form-title').textContent = 'Form tambah / edit produk';
    document.getElementById('prod-submit-btn').textContent = 'Simpan produk';
    document.getElementById('prod-cancel-btn').classList.add('hidden');
  }

  // 05 Suppliers
  async function loadSuppliersView() {
    const q = document.getElementById('supplier-search').value.trim();
    const res = await StockApi.getSuppliers(q);
    state.suppliers = res.items;

    const tbody = document.getElementById('suppliers-table-body');
    if (state.suppliers.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-cell">Belum ada data supplier.</td></tr>';
      return;
    }

    tbody.innerHTML = state.suppliers
      .map(
        (s) => `
      <tr>
        <td>${escapeHtml(s.name)}</td>
        <td>${escapeHtml(s.leadTime)} hari</td>
        <td>${escapeHtml(s.phone)}</td>
        <td>
          <button type="button" class="action-link" data-edit-supplier="${escapeHtml(s.id)}">Edit</button>
          <span class="action-sep">/</span>
          <button type="button" class="action-link danger" data-delete-supplier="${escapeHtml(s.id)}">Hapus</button>
        </td>
      </tr>`
      )
      .join('');
  }

  function resetSupplierForm() {
    document.getElementById('sup-id').value = '';
    document.getElementById('supplier-form').reset();
    document.getElementById('sup-lead-time').value = '3';
    document.getElementById('supplier-form-title').textContent = 'Form tambah / edit supplier';
    document.getElementById('sup-submit-btn').textContent = 'Simpan supplier';
    document.getElementById('sup-cancel-btn').classList.add('hidden');
  }

  // 06 Transactions
  async function loadTransactionsView() {
    const [prodRes, trxRes] = await Promise.all([
      StockApi.getProducts(),
      StockApi.getTransactions()
    ]);
    state.products = prodRes.items;
    state.transactions = trxRes.items;

    const select = document.getElementById('trx-product');
    select.innerHTML = state.products
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (Stok: ${escapeHtml(p.stock)})</option>`)
      .join('');

    const dateInput = document.getElementById('trx-date');
    if (!dateInput.value) {
      dateInput.value = new Date().toISOString().slice(0, 10);
    }

    const tbody = document.getElementById('transactions-table-body');
    if (state.transactions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Belum ada riwayat transaksi.</td></tr>';
      return;
    }

    tbody.innerHTML = state.transactions
      .map(
        (t) => `
      <tr>
        <td>${escapeHtml(t.productName)}</td>
        <td><span class="badge ${t.type === 'IN' ? 'badge-in' : 'badge-out'}">${escapeHtml(t.type)}</span></td>
        <td>${escapeHtml(t.quantity)}</td>
        <td>${escapeHtml(t.date)}</td>
        <td>
          <button type="button" class="action-link" data-edit-trx="${escapeHtml(t.id)}">Edit</button>
          <span class="action-sep">/</span>
          <button type="button" class="action-link danger" data-delete-trx="${escapeHtml(t.id)}">Hapus</button>
        </td>
      </tr>`
      )
      .join('');
  }

  function resetTransactionForm() {
    document.getElementById('trx-id').value = '';
    document.getElementById('transaction-form').reset();
    document.getElementById('trx-qty').value = '6';
    document.getElementById('trx-date').value = new Date().toISOString().slice(0, 10);
    document.getElementById('trx-form-title').textContent = 'Catat transaksi baru';
    document.getElementById('trx-submit-btn').textContent = 'Simpan transaksi';
    document.getElementById('trx-cancel-btn').classList.add('hidden');
  }

  // 07 Restock AI
  async function loadRestockView() {
    const res = await StockApi.getRestockRecommendations();
    const container = document.getElementById('restock-list');
    if (res.items.length === 0) {
      container.innerHTML = '<div class="card">Belum ada data produk untuk dianalisis.</div>';
      return;
    }

    container.innerHTML = res.items
      .map((item) => {
        const isAman = item.priority === 'AMAN';
        const badgeClass = isAman ? 'badge badge-aman' : 'badge badge-restock';
        return `
        <article class="restock-card ${isAman ? 'aman' : ''}">
          <div class="restock-header">
            <div class="restock-title">${escapeHtml(item.productName)}</div>
            <span class="${badgeClass}">${escapeHtml(item.priority)}</span>
          </div>
          <div class="restock-meta">
            <div>Stok sekarang: <strong>${escapeHtml(item.currentStock)} unit</strong> | Stok minimum: ${escapeHtml(item.minStock)} | Supplier: ${escapeHtml(item.supplierName)}</div>
            <div>Rata-rata keluar: ${escapeHtml(item.avgDailyOut)} unit/hari | Lead time: ${escapeHtml(item.leadTime)} hari</div>
            <div>Titik pesan ulang: <strong>${escapeHtml(item.reorderPoint)} unit</strong></div>
          </div>
          <div class="restock-highlight">
            <strong>${item.suggestedRestock > 0 ? `Saran: restock ${escapeHtml(item.suggestedRestock)} unit` : 'Stok saat ini mencukupi'}</strong>
            <span>Target stok ideal: ${escapeHtml(item.targetStock)} unit</span>
          </div>
        </article>`;
      })
      .join('');
  }

  // Event Bindings
  function bindEvents() {
    document.getElementById('go-to-register').addEventListener('click', (e) => {
      e.preventDefault();
      showAuthScreen('register');
    });

    document.getElementById('go-to-login').addEventListener('click', (e) => {
      e.preventDefault();
      showAuthScreen('login');
    });

    document.querySelectorAll('[data-demo-email]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('login-email').value = btn.dataset.demoEmail;
        document.getElementById('login-password').value = btn.dataset.demoPass;
      });
    });

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const res = await StockApi.login({ email, password });
        StockApi.setSession(res.token, res.user);
        showToast(`Selamat datang, ${res.user.name}`);
        showAppShell(res.user);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const name = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const role = document.getElementById('reg-role').value;
        const res = await StockApi.register({ name, email, password, role });
        StockApi.setSession(res.token, res.user);
        showToast('Akun berhasil dibuat!');
        showAppShell(res.user);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('logout-btn').addEventListener('click', () => {
      StockApi.clearSession();
      state.user = null;
      showToast('Anda telah keluar');
      showAuthScreen('login');
    });

    els.navItems.forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.view));
    });

    document.getElementById('link-to-restock').addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('restock');
    });

    // Products events
    document.getElementById('product-search').addEventListener('input', () => {
      loadProductsView().catch((err) => showToast(err.message, 'error'));
    });

    document.getElementById('btn-show-product-form').addEventListener('click', () => {
      resetProductForm();
      document.getElementById('prod-name').focus();
    });

    document.getElementById('prod-cancel-btn').addEventListener('click', resetProductForm);

    document.getElementById('product-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('prod-id').value;
      const payload = {
        name: document.getElementById('prod-name').value.trim(),
        sku: document.getElementById('prod-sku').value.trim(),
        supplierId: document.getElementById('prod-supplier').value,
        stock: Number(document.getElementById('prod-stock').value),
        minStock: Number(document.getElementById('prod-min-stock').value)
      };

      try {
        if (id) {
          await StockApi.updateProduct(id, payload);
          showToast('Produk berhasil diperbarui');
        } else {
          await StockApi.createProduct(payload);
          showToast('Produk berhasil ditambahkan');
        }
        resetProductForm();
        await loadProductsView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('products-table-body').addEventListener('click', async (e) => {
      const editId = e.target.dataset.editProduct;
      const deleteId = e.target.dataset.deleteProduct;

      if (editId) {
        const prod = state.products.find((p) => p.id === editId);
        if (!prod) return;
        document.getElementById('prod-id').value = prod.id;
        document.getElementById('prod-name').value = prod.name;
        document.getElementById('prod-sku').value = prod.sku;
        document.getElementById('prod-supplier').value = prod.supplierId;
        document.getElementById('prod-stock').value = prod.stock;
        document.getElementById('prod-min-stock').value = prod.minStock;
        document.getElementById('product-form-title').textContent = `Edit produk: ${prod.name}`;
        document.getElementById('prod-submit-btn').textContent = 'Perbarui produk';
        document.getElementById('prod-cancel-btn').classList.remove('hidden');
        document.getElementById('prod-name').focus();
      }

      if (deleteId) {
        try {
          await StockApi.deleteProduct(deleteId);
          showToast('Produk berhasil dihapus');
          await loadProductsView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });

    // Suppliers events
    document.getElementById('supplier-search').addEventListener('input', () => {
      loadSuppliersView().catch((err) => showToast(err.message, 'error'));
    });

    document.getElementById('btn-show-supplier-form').addEventListener('click', () => {
      resetSupplierForm();
      document.getElementById('sup-name').focus();
    });

    document.getElementById('sup-cancel-btn').addEventListener('click', resetSupplierForm);

    document.getElementById('supplier-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('sup-id').value;
      const payload = {
        name: document.getElementById('sup-name').value.trim(),
        phone: document.getElementById('sup-phone').value.trim(),
        leadTime: Number(document.getElementById('sup-lead-time').value)
      };

      try {
        if (id) {
          await StockApi.updateSupplier(id, payload);
          showToast('Supplier berhasil diperbarui');
        } else {
          await StockApi.createSupplier(payload);
          showToast('Supplier berhasil ditambahkan');
        }
        resetSupplierForm();
        await loadSuppliersView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('suppliers-table-body').addEventListener('click', async (e) => {
      const editId = e.target.dataset.editSupplier;
      const deleteId = e.target.dataset.deleteSupplier;

      if (editId) {
        const sup = state.suppliers.find((s) => s.id === editId);
        if (!sup) return;
        document.getElementById('sup-id').value = sup.id;
        document.getElementById('sup-name').value = sup.name;
        document.getElementById('sup-phone').value = sup.phone;
        document.getElementById('sup-lead-time').value = sup.leadTime;
        document.getElementById('supplier-form-title').textContent = `Edit supplier: ${sup.name}`;
        document.getElementById('sup-submit-btn').textContent = 'Perbarui supplier';
        document.getElementById('sup-cancel-btn').classList.remove('hidden');
        document.getElementById('sup-name').focus();
      }

      if (deleteId) {
        try {
          await StockApi.deleteSupplier(deleteId);
          showToast('Supplier berhasil dihapus');
          await loadSuppliersView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });

    // Transactions events
    document.getElementById('trx-cancel-btn').addEventListener('click', resetTransactionForm);

    document.getElementById('transaction-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('trx-id').value;
      const payload = {
        productId: document.getElementById('trx-product').value,
        type: document.getElementById('trx-type').value,
        quantity: Number(document.getElementById('trx-qty').value),
        date: document.getElementById('trx-date').value,
        note: document.getElementById('trx-note').value.trim()
      };

      try {
        if (id) {
          await StockApi.updateTransaction(id, payload);
          showToast('Transaksi berhasil diperbarui');
        } else {
          await StockApi.createTransaction(payload);
          showToast('Transaksi berhasil disimpan & stok diperbarui');
        }
        resetTransactionForm();
        await loadTransactionsView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('transactions-table-body').addEventListener('click', async (e) => {
      const editId = e.target.dataset.editTrx;
      const deleteId = e.target.dataset.deleteTrx;

      if (editId) {
        const trx = state.transactions.find((t) => t.id === editId);
        if (!trx) return;
        document.getElementById('trx-id').value = trx.id;
        document.getElementById('trx-product').value = trx.productId;
        document.getElementById('trx-type').value = trx.type;
        document.getElementById('trx-qty').value = trx.quantity;
        document.getElementById('trx-date').value = trx.date;
        document.getElementById('trx-note').value = trx.note || '';
        document.getElementById('trx-form-title').textContent = 'Edit transaksi stok';
        document.getElementById('trx-submit-btn').textContent = 'Perbarui transaksi';
        document.getElementById('trx-cancel-btn').classList.remove('hidden');
      }

      if (deleteId) {
        try {
          await StockApi.deleteTransaction(deleteId);
          showToast('Transaksi dihapus & stok dikembalikan');
          await loadTransactionsView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });
  }

  async function init() {
    bindEvents();
    checkApiHealth();

    const token = StockApi.getToken();
    const user = StockApi.getStoredUser();
    if (token && user) {
      try {
        const me = await StockApi.me();
        showAppShell(me.user);
        return;
      } catch {
        StockApi.clearSession();
      }
    }
    showAuthScreen('login');
  }

  init();
})();
