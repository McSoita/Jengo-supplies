// cart-manager.js - Shared CartManager for all storefront pages.

window.CartManager = {
  key: 'jengo_cart',

  _toPositiveInt(value, fallback = 1) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return fallback;
    }
    return Math.floor(parsed);
  },

  _normalizeVariant(value) {
    const normalized = String(value || 'Standard').trim();
    return normalized || 'Standard';
  },

  _resolveProductId(item) {
    const direct = Number(item?.product_id);
    if (Number.isFinite(direct) && direct > 0) {
      return direct;
    }

    const catalogKeyMatch = String(item?.catalog_key || '').match(/^db-(\d+)$/i);
    return catalogKeyMatch ? Number(catalogKeyMatch[1]) : null;
  },

  _resolveLegacyId(item) {
    const direct = Number(item?.legacy_id);
    if (Number.isFinite(direct) && direct > 0) {
      return direct;
    }

    const catalogKeyMatch = String(item?.catalog_key || '').match(/^legacy-(\d+)$/i);
    if (catalogKeyMatch) {
      return Number(catalogKeyMatch[1]);
    }

    const rawId = Number(item?.id);
    return Number.isFinite(rawId) && rawId > 0 && !this._resolveProductId(item) ? rawId : null;
  },

  _resolveCatalogKey(item, productId, legacyId) {
    const explicit = String(item?.catalog_key || '').trim();
    if (explicit) {
      return explicit;
    }

    if (productId) {
      return `db-${productId}`;
    }

    if (legacyId) {
      return `legacy-${legacyId}`;
    }

    return '';
  },

  _normalizeItem(item) {
    if (!item || typeof item !== 'object') {
      return null;
    }

    const productId = this._resolveProductId(item);
    const legacyId = this._resolveLegacyId(item);
    const fallbackId = Number(item.id);
    const id = productId || legacyId || (Number.isFinite(fallbackId) && fallbackId > 0 ? fallbackId : null);
    const price = Number(item.price);
    const qty = this._toPositiveInt(item.qty, 1);
    const catalogKey = this._resolveCatalogKey(item, productId, legacyId);

    if (!id || !catalogKey || !Number.isFinite(price) || price <= 0) {
      return null;
    }

    const maxStock = Number(item.max_stock);

    return {
      ...item,
      id,
      product_id: productId || null,
      legacy_id: legacyId || null,
      catalog_key: catalogKey,
      name: String(item.name || '').trim() || 'Product',
      brand: String(item.brand || '').trim(),
      emoji: String(item.emoji || '').trim(),
      unit: String(item.unit || 'item').trim() || 'item',
      price,
      oldPrice: item.oldPrice === null || item.oldPrice === undefined ? null : Number(item.oldPrice),
      qty,
      variant: this._normalizeVariant(item.variant),
      max_stock: Number.isFinite(maxStock) && maxStock > 0 ? Math.floor(maxStock) : null
    };
  },

  _itemKey(item) {
    return `${item.catalog_key}:${this._normalizeVariant(item.variant)}`;
  },

  _matchesItem(item, itemId, variant) {
    const variantKey = this._normalizeVariant(variant);
    return this._normalizeVariant(item.variant) === variantKey
      && (
        String(item.catalog_key || '') === String(itemId || '')
        || String(item.id || '') === String(itemId || '')
      );
  },

  get() {
    let parsed = [];

    try {
      const raw = localStorage.getItem(this.key);
      parsed = raw ? JSON.parse(raw) : [];
    } catch (error) {
      parsed = [];
    }

    if (!Array.isArray(parsed)) {
      parsed = [];
    }

    const normalizedCart = parsed
      .map((item) => this._normalizeItem(item))
      .filter(Boolean);

    if (JSON.stringify(parsed) !== JSON.stringify(normalizedCart)) {
      this.save(normalizedCart);
    }

    return normalizedCart;
  },

  save(cartArray) {
    const normalizedCart = (Array.isArray(cartArray) ? cartArray : [])
      .map((item) => this._normalizeItem(item))
      .filter(Boolean);

    try {
      localStorage.setItem(this.key, JSON.stringify(normalizedCart));
    } catch (error) {
      console.error('Cart save error:', error);
    }
  },

  add(newItem) {
    const normalized = this._normalizeItem(newItem);
    if (!normalized) {
      return false;
    }

    const cart = this.get();
    const itemKey = this._itemKey(normalized);
    const existingIndex = cart.findIndex((item) => this._itemKey(item) === itemKey);
    const stockCap = this._resolveStockCap(existingIndex > -1 ? cart[existingIndex] : null, normalized);

    if (existingIndex > -1) {
      cart[existingIndex] = {
        ...cart[existingIndex],
        ...normalized,
        qty: cart[existingIndex].qty + normalized.qty
      };
      if (stockCap !== null) {
        cart[existingIndex].qty = Math.min(cart[existingIndex].qty, stockCap);
      }
    } else {
      const itemToSave = { ...normalized };
      if (stockCap !== null) {
        itemToSave.qty = Math.min(itemToSave.qty, stockCap);
      }
      cart.push(itemToSave);
    }

    this.save(cart);
    this.updateCounter();
    return true;
  },

  remove(itemId, variant) {
    const nextCart = this.get().filter((item) => !this._matchesItem(item, itemId, variant));
    this.save(nextCart);
    this.updateCounter();
  },

  updateQty(itemId, variant, qty) {
    const nextQty = this._toPositiveInt(qty, 1);
    const cart = this.get();
    const item = cart.find((entry) => this._matchesItem(entry, itemId, variant));

    if (!item) {
      return;
    }

    const stockCap = this._resolveStockCap(item, null);
    item.qty = stockCap !== null ? Math.min(nextQty, stockCap) : nextQty;
    this.save(cart);
    this.updateCounter();
  },

  count() {
    return this.get().reduce((sum, item) => sum + Number(item.qty || 0), 0);
  },

  clear() {
    this.save([]);
    this.updateCounter();
  },

  subtotal() {
    return this.get().reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.qty || 0)), 0);
  },

  _resolveStockCap(currentItem, nextItem) {
    const candidates = [
      nextItem && Number(nextItem.max_stock),
      currentItem && Number(currentItem.max_stock)
    ].filter(Number.isFinite);

    if (!candidates.length) {
      return null;
    }

    const limit = Math.max(0, Math.floor(candidates[0]));
    return limit > 0 ? limit : null;
  },

  updateCounter() {
    const totalQty = this.count();
    document.querySelectorAll('#cart-count').forEach((element) => {
      element.textContent = totalQty;
      element.style.display = totalQty > 0 ? 'flex' : 'none';
    });
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => window.CartManager.updateCounter());
} else {
  window.CartManager.updateCounter();
}
