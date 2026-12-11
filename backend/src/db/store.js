const fs = require('node:fs');
const path = require('node:path');
const { hashPassword } = require('../utils/auth');

function createInitialData() {
  return {
    users: [
      {
        id: 'usr-1',
        name: 'Admin Gudang',
        email: 'admin@stockai.demo',
        passwordHash: hashPassword('admin123'),
        role: 'Admin Gudang',
        createdAt: '2026-11-10T08:00:00.000Z'
      },
      {
        id: 'usr-2',
        name: 'Pemilik Toko',
        email: 'owner@stockai.demo',
        passwordHash: hashPassword('owner123'),
        role: 'Pemilik Toko',
        createdAt: '2026-11-10T08:05:00.000Z'
      }
    ],
    suppliers: [
      {
        id: 'sup-1',
        name: 'CV Berkah',
        phone: '081234567890',
        leadTime: 3
      },
      {
        id: 'sup-2',
        name: 'UD Makmur',
        phone: '085712345678',
        leadTime: 2
      },
      {
        id: 'sup-3',
        name: 'PT Maju',
        phone: '087898765432',
        leadTime: 5
      }
    ],
    products: [
      {
        id: 'prod-1',
        name: 'Beras 5 kg',
        sku: 'BRS-5KG',
        supplierId: 'sup-1',
        stock: 12,
        minStock: 10
      },
      {
        id: 'prod-2',
        name: 'Gula 1 kg',
        sku: 'GLA-1KG',
        supplierId: 'sup-2',
        stock: 9,
        minStock: 12
      },
      {
        id: 'prod-3',
        name: 'Minyak 1 L',
        sku: 'MYK-1L',
        supplierId: 'sup-3',
        stock: 52,
        minStock: 15
      },
      {
        id: 'prod-4',
        name: 'Tepung Terigu 1 kg',
        sku: 'TPG-1KG',
        supplierId: 'sup-2',
        stock: 6,
        minStock: 10
      }
    ],
    transactions: [
      {
        id: 'trx-1',
        productId: 'prod-1',
        type: 'OUT',
        quantity: 18,
        date: '2026-11-17',
        note: 'Penjualan harian grosir'
      },
      {
        id: 'trx-2',
        productId: 'prod-1',
        type: 'OUT',
        quantity: 6,
        date: '2026-11-15',
        note: 'Penjualan eceran'
      },
      {
        id: 'trx-3',
        productId: 'prod-1',
        type: 'OUT',
        quantity: 4,
        date: '2026-11-13',
        note: 'Penjualan eceran'
      },
      {
        id: 'trx-4',
        productId: 'prod-2',
        type: 'OUT',
        quantity: 14,
        date: '2026-11-16',
        note: 'Permintaan akhir pekan'
      },
      {
        id: 'trx-5',
        productId: 'prod-3',
        type: 'IN',
        quantity: 30,
        date: '2026-11-14',
        note: 'Restock dari PT Maju'
      },
      {
        id: 'trx-6',
        productId: 'prod-4',
        type: 'OUT',
        quantity: 14,
        date: '2026-11-16',
        note: 'Stok keluar pelanggan toko'
      }
    ]
  };
}

class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.ensureInitialized();
  }

  ensureInitialized() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      this.write(createInitialData());
    }
  }

  read() {
    this.ensureInitialized();
    const raw = fs.readFileSync(this.filePath, 'utf8');
    return JSON.parse(raw);
  }

  write(data) {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  nextId(prefix, items) {
    let maxNum = 0;
    for (const item of items) {
      const match = String(item.id || '').match(/(\d+)$/);
      if (match) {
        const num = Number(match[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    return `${prefix}-${maxNum + 1}`;
  }
}

module.exports = {
  JsonStore,
  createInitialData
};
