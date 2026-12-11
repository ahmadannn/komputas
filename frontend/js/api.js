(function () {
  const DEFAULT_API_URL = 'http://localhost:3000';

  function getApiBaseUrl() {
    const saved = localStorage.getItem('stockai_api_url');
    return (window.STOCK_AI_API_URL || saved || DEFAULT_API_URL).replace(/\/+$/, '');
  }

  function getToken() {
    return localStorage.getItem('stockai_token') || '';
  }

  function setSession(token, user) {
    localStorage.setItem('stockai_token', token);
    localStorage.setItem('stockai_user', JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem('stockai_token');
    localStorage.removeItem('stockai_user');
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem('stockai_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function request(method, path, body = null) {
    const url = `${getApiBaseUrl()}${path}`;
    const headers = {
      'Content-Type': 'application/json'
    };

    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const options = { method, headers };
    if (body !== null) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const err = new Error(data.error || `HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }

    return data;
  }

  window.StockApi = {
    getApiBaseUrl,
    getToken,
    setSession,
    clearSession,
    getStoredUser,
    health: () => request('GET', '/api/health'),
    login: (payload) => request('POST', '/api/auth/login', payload),
    register: (payload) => request('POST', '/api/auth/register', payload),
    me: () => request('GET', '/api/auth/me'),
    dashboard: () => request('GET', '/api/dashboard'),
    getProducts: (q = '') => request('GET', `/api/products${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    createProduct: (payload) => request('POST', '/api/products', payload),
    updateProduct: (id, payload) => request('PUT', `/api/products/${encodeURIComponent(id)}`, payload),
    deleteProduct: (id) => request('DELETE', `/api/products/${encodeURIComponent(id)}`),
    getSuppliers: (q = '') => request('GET', `/api/suppliers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    createSupplier: (payload) => request('POST', '/api/suppliers', payload),
    updateSupplier: (id, payload) => request('PUT', `/api/suppliers/${encodeURIComponent(id)}`, payload),
    deleteSupplier: (id) => request('DELETE', `/api/suppliers/${encodeURIComponent(id)}`),
    getTransactions: () => request('GET', '/api/transactions'),
    createTransaction: (payload) => request('POST', '/api/transactions', payload),
    updateTransaction: (id, payload) => request('PUT', `/api/transactions/${encodeURIComponent(id)}`, payload),
    deleteTransaction: (id) => request('DELETE', `/api/transactions/${encodeURIComponent(id)}`),
    getRestockRecommendations: () => request('GET', '/api/restock-recommendations')
  };
})();
