function getCatalog() {
  return window.JengoLegacyCatalog || {
    products: [],
    getByLegacyId: () => null,
    getByName: () => null,
    normalizeName: (value) => String(value || '').trim().toLowerCase()
  };
}

export function formatKES(value) {
  return `KES ${Math.round(Number(value || 0)).toLocaleString()}`;
}

export function findCatalogProductByName(name) {
  const catalog = getCatalog();
  return catalog.getByName ? catalog.getByName(name) : null;
}

export function findCatalogProductByLegacyId(id) {
  const catalog = getCatalog();
  return catalog.getByLegacyId ? catalog.getByLegacyId(id) : null;
}

export function toCatalogCartItem(product, quantity = 1, variant = 'Standard') {
  const price = Number(product.discountPrice || product.currentPrice || product.price || 0);
  const regularPrice = Number(product.regularPrice || product.price || price);
  const legacyId = Number(product.legacyId || product.id || 0) || null;
  const stockQuantity = Math.max(0, Number(product.stock_quantity || 0));

  return {
    id: legacyId,
    product_id: Number(product.dbId || 0) || null,
    legacy_id: legacyId,
    catalog_key: product.dbId ? `db-${product.dbId}` : `legacy-${legacyId || product.name}`,
    name: product.name,
    brand: product.brand || 'Jengo Supplies',
    emoji: product.emoji || '',
    price,
    oldPrice: regularPrice > price ? regularPrice : null,
    unit: product.unit || 'item',
    max_stock: stockQuantity || null,
    qty: Math.max(1, Number(quantity || 1)),
    variant
  };
}

export function addCatalogProductToCart(product, quantity = 1, variant = 'Standard') {
  if (!window.CartManager || typeof window.CartManager.add !== 'function') {
    return false;
  }

  window.CartManager.add(toCatalogCartItem(product, quantity, variant));
  window.CartManager.updateCounter();
  return true;
}

export function renderProductMedia(product, wrapperClass, fallbackText = '') {
  if (
    window.ProductMedia &&
    typeof window.ProductMedia.get === 'function' &&
    typeof window.ProductMedia.renderImage === 'function'
  ) {
    const media = window.ProductMedia.get(product);
    if (media) {
      return `<div class="${wrapperClass} has-photo">${window.ProductMedia.renderImage(
        media,
        media.alt || `${product.name || fallbackText} product image`,
        'product-media-photo'
      )}</div>`;
    }
  }

  return `<div class="${wrapperClass}">${product.emoji || fallbackText || 'Item'}</div>`;
}
