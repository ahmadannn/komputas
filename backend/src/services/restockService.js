function computeProductStatus(product) {
  if (product.stock <= product.minStock * 0.8 || product.stock <= 0) {
    return 'Menipis';
  }
  if (product.stock <= Math.ceil(product.minStock * 1.25)) {
    return 'Restock';
  }
  return 'Aman';
}

function buildRestockRecommendations(data, windowDays = 7) {
  const suppliersById = new Map(data.suppliers.map((s) => [s.id, s]));

  return data.products
    .map((product) => {
      const supplier = suppliersById.get(product.supplierId);
      const leadTime = supplier ? Number(supplier.leadTime) : 3;

      const outTransactions = data.transactions.filter(
        (trx) => trx.productId === product.id && trx.type === 'OUT'
      );
      const totalOut = outTransactions.reduce((sum, trx) => sum + Number(trx.quantity), 0);
      const avgDailyOut = totalOut > 0
        ? Math.round((totalOut / windowDays) * 10) / 10
        : 0;

      const reorderPoint = Number(product.minStock) + Math.ceil(avgDailyOut * leadTime);
      const targetStock = reorderPoint + Number(product.minStock);
      const suggestedRestock = Math.max(0, targetStock - Number(product.stock));

      let priority = 'AMAN';
      if (Number(product.stock) <= reorderPoint && suggestedRestock > 0) {
        priority = Number(product.stock) <= Number(product.minStock) || suggestedRestock >= Number(product.minStock)
          ? 'PRIORITAS'
          : 'PERLU PANTAU';
      }

      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        supplierName: supplier ? supplier.name : '-',
        currentStock: Number(product.stock),
        minStock: Number(product.minStock),
        avgDailyOut,
        leadTime,
        reorderPoint,
        targetStock,
        suggestedRestock,
        priority,
        status: computeProductStatus(product),
        method: 'Rekomendasi berbasis aturan (prototipe)'
      };
    })
    .sort((a, b) => {
      const order = { PRIORITAS: 0, 'PERLU PANTAU': 1, AMAN: 2 };
      if (order[a.priority] !== order[b.priority]) {
        return order[a.priority] - order[b.priority];
      }
      return b.suggestedRestock - a.suggestedRestock;
    });
}

module.exports = {
  computeProductStatus,
  buildRestockRecommendations
};
