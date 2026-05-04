import { bindFirstSearchBar } from '../shared/search.js';
import {
  addCatalogProductToCart,
  findCatalogProductByLegacyId,
  formatKES,
  renderProductMedia
} from '../shared/catalog-cart.js';

const DELIVERY_FEES = {
  cbd: 0,
  westlands: 0,
  kiambu: 800,
  thika: 1200,
  ngong: 1000,
  machakos: 1500,
  nakuru: 2500,
  mombasa: 4500
};

const PROMOS = {
  JENGO10: 500,
  BUILD24: 1000,
  FUNDI50: 750
};

const state = {
  quote: null,
  promoDiscount: 0
};

function getCartItems() {
  return window.CartManager?.get ? window.CartManager.get() : [];
}

function getDeliveryZone() {
  return document.getElementById('delivery-zone')?.value || '';
}

function getRenderedItems() {
  const quoteItems = Array.isArray(state.quote?.items) ? state.quote.items : [];
  if (quoteItems.length) {
    return quoteItems;
  }

  return getCartItems().map((item) => ({
    ...item,
    unit_price: Number(item.price || 0),
    line_total: Number(item.price || 0) * Number(item.qty || 1)
  }));
}

async function refreshQuote(options = {}) {
  const cartItems = getCartItems();
  if (!cartItems.length) {
    state.quote = null;
    render();
    return null;
  }

  try {
    const response = await fetch('/api/checkout/quote', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        cartItems,
        town: getDeliveryZone(),
        deliveryType: 'standard'
      })
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok || payload.ok === false) {
      throw new Error(payload.message || 'Could not refresh the cart totals.');
    }

    state.quote = payload.quote || null;
    render();
    return state.quote;
  } catch (error) {
    state.quote = null;
    render();

    if (!options.silent) {
      console.warn('Cart quote warning:', error.message || error);
    }

    return null;
  }
}

function renderItems() {
  const cartItems = getCartItems();
  const container = document.getElementById('cart-items-container');
  const cartMain = document.getElementById('cart-main');
  const recoSection = document.getElementById('reco-section');

  if (!container || !cartMain) {
    return;
  }

  if (!cartItems.length) {
    cartMain.innerHTML = `
      <div class="empty-cart">
        <div class="empty-emoji">Cart</div>
        <h2>Your cart is empty</h2>
        <p>Looks like you haven't added any materials yet. Let's fix that.</p>
        <a href="products.html">Browse Products -></a>
      </div>
    `;
    if (recoSection) {
      recoSection.style.display = 'none';
    }
    return;
  }

  const items = getRenderedItems();
  const totalQty = cartItems.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const countTitle = document.getElementById('item-count-title');
  if (countTitle) {
    countTitle.textContent = `(${cartItems.length} item${cartItems.length === 1 ? '' : 's'})`;
  }

  container.innerHTML = items.map((item) => {
    const product = findCatalogProductByLegacyId(item.legacy_id || item.id) || item;
    const unitPrice = Number(item.unit_price || item.price || 0);
    const lineTotal = Number(item.line_total || unitPrice * Number(item.qty || 1));
    const saving = Math.max(0, Number(item.oldPrice || item.old_price || 0) - unitPrice) * Number(item.qty || 1);

    return `
      <div class="cart-item" data-id="${item.id}" data-cart-key="${item.catalog_key || item.id}" data-variant="${item.variant || 'Standard'}">
        <div class="item-info">
          ${renderProductMedia(product, 'item-emoji', 'Item')}
          <div class="item-details">
            <div class="item-brand">${item.brand || product.brand || 'Jengo Supplies'}</div>
            <div class="item-name">${item.name}</div>
            <div class="item-variant">${item.variant || 'Standard'}</div>
            <div class="item-actions">
              <button class="item-action-btn save-later" data-action="save" type="button">Save for later</button>
              <span style="color:var(--border);">|</span>
              <button class="item-action-btn remove-item" data-action="remove" type="button">Remove</button>
            </div>
          </div>
        </div>
        <div>
          <div class="item-unit-price">${formatKES(unitPrice)}</div>
          <div class="item-unit-label">per ${item.unit || product.unit || 'item'}</div>
        </div>
        <div>
          <div class="qty-control">
            <button class="qty-btn qty-minus" data-dir="-1" type="button">-</button>
            <input class="qty-display" type="number" value="${Number(item.qty || 1)}" min="1" />
            <button class="qty-btn qty-plus" data-dir="1" type="button">+</button>
          </div>
        </div>
        <div>
          <div class="item-total">${formatKES(lineTotal)}</div>
          ${saving > 0 ? `<div class="item-saving">Save ${formatKES(saving)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  if (window.CartManager?.updateCounter) {
    window.CartManager.updateCounter();
  }

  document.querySelectorAll('#cart-count').forEach((element) => {
    element.textContent = totalQty;
  });
}

function renderSummary() {
  const cartItems = getCartItems();
  const subtotal = Number(state.quote?.subtotal || cartItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 1), 0));
  const vat = Number(state.quote?.vat || subtotal * 0.16);
  const deliveryFee = Number(state.quote?.deliveryFee || 0);
  const totalBeforeDiscount = Number(state.quote?.total || subtotal + vat + deliveryFee);
  const total = Math.max(0, totalBeforeDiscount - state.promoDiscount);
  const totalQty = cartItems.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const saving = cartItems.reduce((sum, item) => {
    const regular = Number(item.oldPrice || item.price || 0);
    const current = Number(item.price || 0);
    return sum + Math.max(0, regular - current) * Number(item.qty || 1);
  }, 0) + state.promoDiscount;

  document.getElementById('s-items').textContent = totalQty;
  document.getElementById('s-subtotal').textContent = formatKES(subtotal);
  document.getElementById('s-vat').textContent = formatKES(vat);
  document.getElementById('s-total').textContent = formatKES(total);

  const deliveryEl = document.getElementById('s-delivery');
  if (deliveryEl) {
    deliveryEl.textContent = deliveryFee > 0 ? formatKES(deliveryFee) : (state.quote?.town ? 'Free' : 'At checkout');
    deliveryEl.style.color = deliveryFee === 0 && state.quote?.town ? 'var(--green)' : '';
  }

  const discountRow = document.getElementById('s-discount-row');
  if (discountRow) {
    discountRow.style.display = state.promoDiscount > 0 ? 'flex' : 'none';
  }

  const discountEl = document.getElementById('s-discount');
  if (discountEl) {
    discountEl.textContent = `- ${formatKES(state.promoDiscount)}`;
  }

  const savingPill = document.getElementById('saving-pill');
  if (savingPill) {
    savingPill.style.display = saving > 0 ? 'flex' : 'none';
  }

  const savingAmount = document.getElementById('saving-amount');
  if (savingAmount) {
    savingAmount.textContent = formatKES(saving);
  }
}

function renderRecommendations() {
  const grid = document.getElementById('reco-grid');
  if (!grid) {
    return;
  }

  const inCart = new Set(getCartItems().map((item) => Number(item.legacy_id || item.id)));
  const catalog = window.JengoLegacyCatalog?.products || [];
  const products = catalog
    .filter((product) => !inCart.has(Number(product.legacyId || product.id)))
    .slice(0, 5);

  grid.innerHTML = products.map((product) => `
    <div class="reco-card" data-product-id="${product.legacyId || product.id}">
      ${renderProductMedia(product, 'reco-img', 'Item')}
      <div class="reco-body">
        <div class="reco-brand">${product.brand}</div>
        <div class="reco-name">${product.name}</div>
        <div><span class="reco-price">${formatKES(product.discountPrice || product.price)}</span> <span class="reco-unit">/${product.unit || 'item'}</span></div>
        <button class="reco-add" type="button">+ Add to Cart</button>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.reco-card').forEach((card) => {
    const product = findCatalogProductByLegacyId(card.dataset.productId);
    if (!product) {
      return;
    }

    card.addEventListener('click', (event) => {
      if (event.target.closest('button')) {
        return;
      }
      window.location.href = `product.html?id=${encodeURIComponent(product.legacyId || product.id)}`;
    });

    card.querySelector('.reco-add')?.addEventListener('click', (event) => {
      event.stopPropagation();
      addCatalogProductToCart(product);
      refreshQuote({ silent: true }).catch(() => {});
    });
  });
}

function bindCartActions() {
  document.addEventListener('click', (event) => {
    const cartItem = event.target.closest('#cart-items-container .cart-item');
    if (!cartItem) {
      return;
    }

    const itemKey = cartItem.dataset.cartKey || cartItem.dataset.id;
    const variant = cartItem.dataset.variant || 'Standard';

    if (event.target.closest('.remove-item')) {
      window.CartManager?.remove?.(itemKey, variant);
      refreshQuote({ silent: true }).catch(() => {});
      return;
    }

    if (event.target.closest('.save-later')) {
      window.CartManager?.remove?.(itemKey, variant);
      refreshQuote({ silent: true }).catch(() => {});
      return;
    }

    const qtyButton = event.target.closest('.qty-btn[data-dir]');
    if (qtyButton) {
      const currentItem = getCartItems().find((item) => (
        String(item.catalog_key || item.id) === String(itemKey)
        && item.variant === variant
      ));
      const nextQty = Math.max(1, Number(currentItem?.qty || 1) + Number(qtyButton.dataset.dir || 0));
      window.CartManager?.updateQty?.(itemKey, variant, nextQty);
      refreshQuote({ silent: true }).catch(() => {});
    }
  });

  document.addEventListener('change', (event) => {
    const qtyInput = event.target.closest('.qty-display');
    const cartItem = event.target.closest('#cart-items-container .cart-item');
    if (!qtyInput || !cartItem) {
      return;
    }

    const itemKey = cartItem.dataset.cartKey || cartItem.dataset.id;
    const variant = cartItem.dataset.variant || 'Standard';
    const nextQty = Math.max(1, Number(qtyInput.value || 1));
    window.CartManager?.updateQty?.(itemKey, variant, nextQty);
    refreshQuote({ silent: true }).catch(() => {});
  });

  document.getElementById('clear-cart-btn')?.addEventListener('click', () => {
    window.CartManager?.clear?.();
    refreshQuote({ silent: true }).catch(() => {});
  });

  document.getElementById('update-cart-btn')?.addEventListener('click', () => {
    refreshQuote({ silent: true }).catch(() => {});
  });

  document.getElementById('delivery-zone')?.addEventListener('change', () => {
    refreshQuote({ silent: true }).catch(() => {});
  });

  document.querySelector('.mpesa-btn')?.addEventListener('click', () => {
    window.location.href = 'checkout.html';
  });
}

function bindPromoCode() {
  const button = document.getElementById('promo-apply');
  if (!button) {
    return;
  }

  button.addEventListener('click', () => {
    const code = String(document.getElementById('promo-input')?.value || '').trim().toUpperCase();
    const success = document.getElementById('promo-success');
    const error = document.getElementById('promo-error');

    if (success) {
      success.classList.remove('show');
    }
    if (error) {
      error.classList.remove('show');
    }

    if (PROMOS[code]) {
      state.promoDiscount = PROMOS[code];
      if (success) {
        success.textContent = `Code "${code}" applied - ${formatKES(state.promoDiscount)} discount added!`;
        success.classList.add('show');
      }
      renderSummary();
      return;
    }

    state.promoDiscount = 0;
    if (error) {
      error.classList.add('show');
    }
    renderSummary();
  });
}

function render() {
  renderItems();
  renderSummary();
  renderRecommendations();
}

document.addEventListener('DOMContentLoaded', () => {
  bindFirstSearchBar();
  bindCartActions();
  bindPromoCode();
  render();
  refreshQuote({ silent: true }).catch(() => {});
});
