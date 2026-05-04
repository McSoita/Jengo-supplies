import { bindFirstSearchBar } from '../shared/search.js';
import {
  addCatalogProductToCart,
  findCatalogProductByLegacyId,
  findCatalogProductByName,
  formatKES
} from '../shared/catalog-cart.js';

function flashAddButton(button) {
  const original = button.textContent;
  button.textContent = 'Added';
  button.style.background = 'var(--green)';

  window.setTimeout(() => {
    button.textContent = original;
    button.style.background = '';
  }, 1400);
}

function syncFeaturedCard(card, product) {
  card.querySelector('.prod-brand')?.replaceChildren(document.createTextNode(product.brand || 'Jengo Supplies'));
  card.querySelector('.prod-name')?.replaceChildren(document.createTextNode(product.name));
  card.querySelector('.prod-price')?.replaceChildren(
    document.createTextNode(formatKES(product.currentPrice || product.price || 0))
  );
  card.querySelector('.prod-unit')?.replaceChildren(
    document.createTextNode(`/${product.unit || 'item'}`)
  );

  const oldPrice = card.querySelector('.prod-old');
  const regularPrice = Number(product.regularPrice || product.price || 0);
  const currentPrice = Number(product.currentPrice || product.price || 0);

  if (!oldPrice) {
    return;
  }

  if (regularPrice > currentPrice) {
    oldPrice.textContent = formatKES(regularPrice);
    oldPrice.hidden = false;
    return;
  }

  oldPrice.hidden = true;
}

function initFeaturedProducts() {
  document.querySelectorAll('.products .prod-card').forEach((card) => {
    const productId = Number(card.dataset.productId || 0);
    const name = card.querySelector('.prod-name')?.textContent?.trim();
    const button = card.querySelector('.prod-add');
    const product = (Number.isFinite(productId) && productId > 0
      ? findCatalogProductByLegacyId(productId)
      : null) || (name ? findCatalogProductByName(name) : null);

    if (!button || !product) {
      return;
    }

    syncFeaturedCard(card, product);

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (addCatalogProductToCart(product)) {
        flashAddButton(button);
      }
    });

    card.addEventListener('click', (event) => {
      if (event.target.closest('button')) {
        return;
      }

      window.location.href = `product.html?id=${encodeURIComponent(product.legacyId || product.id)}`;
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindFirstSearchBar();
  initFeaturedProducts();
  if (window.CartManager?.updateCounter) {
    window.CartManager.updateCounter();
  }
});
