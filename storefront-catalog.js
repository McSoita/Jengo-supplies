(function () {
  let supabase = null;
  const helpers = window.JengoSupabase || {};
  const legacyCatalog = window.JengoLegacyCatalog || {
    products: [],
    categoryLabels: {},
    normalizeName: (value) => String(value || '').trim().toLowerCase(),
    getByLegacyId: () => null,
    getByName: () => null,
    toFallbackProduct: () => null
  };
  const CATEGORY_LABELS = legacyCatalog.categoryLabels || {};

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      supabase = window.supabaseClient || await (helpers.ready || helpers.getClient?.());
    } catch (error) {
      handlePageError(error);
      return;
    }

    if (document.body.classList.contains('page-products')) {
      initProductsPage().catch(handlePageError);
    }

    if (document.body.classList.contains('page-product')) {
      initProductPage().catch(handlePageError);
    }
  });

  function handlePageError(error) {
    console.error('Storefront catalog error:', error);
  }

  async function initProductsPage() {
    const elements = {
      searchInput: byId('search-input'),
      searchButton: byId('do-search'),
      breadcrumbLabel: byId('breadcrumb-label'),
      resultCount: byId('result-count'),
      sortSelect: byId('sort-select'),
      grid: byId('prod-grid'),
      pagination: byId('pagination'),
      activeFilters: byId('active-filters'),
      clearAll: byId('clear-all'),
      categoryOptions: byId('category-filter-options'),
      brandOptions: byId('brand-filter-options'),
      inStockCheckbox: byId('in-stock'),
      bulkCheckbox: byId('bulk-avail'),
      onSaleCheckbox: byId('on-sale'),
      priceMin: byId('price-min'),
      priceMax: byId('price-max'),
      applyPrice: byId('apply-price'),
      gridViewButton: byId('grid-view-btn'),
      listViewButton: byId('list-view-btn'),
      sidebar: byId('sidebar'),
      mobileFilterToggle: byId('mobile-filter-toggle')
    };

    const catalog = await loadMergedCatalog();
    const state = {
      products: catalog,
      search: '',
      categories: [],
      brands: [],
      priceMin: null,
      priceMax: null,
      inStock: false,
      bulkOnly: false,
      onSale: false,
      sort: elements.sortSelect ? elements.sortSelect.value : 'popular',
      page: 1,
      perPage: 12,
      view: 'grid'
    };

    applyUrlStateToProducts(state, elements);
    hydrateFilterPanels(catalog, elements);
    syncProductInputsFromState(state, elements);
    bindProductsEvents(state, elements);
    renderProductsPage(state, elements);
    window.CartManager.updateCounter();
  }

  async function initProductPage() {
    const searchInput = byId('product-search-input');
    const searchButton = byId('product-search-button');
    bindHeaderSearch(searchInput, searchButton);
    window.CartManager.updateCounter();

    const catalog = await loadMergedCatalog();
    const product = await resolveProductFromUrl(catalog);
    const reviews = product && product.dbId ? await loadApprovedReviews(product.dbId) : [];
    renderProductPage(product, catalog, reviews);
  }

  async function loadMergedCatalog() {
    const databaseProducts = await loadDatabaseProducts();
    const seenNames = new Set();
    const merged = [];

    databaseProducts.forEach((product) => {
      const normalizedName = legacyCatalog.normalizeName(product.name);
      seenNames.add(normalizedName);
      merged.push(buildDatabaseProductModel(product));
    });

    legacyCatalog.products.forEach((legacyItem, index) => {
      const normalizedName = legacyCatalog.normalizeName(legacyItem.name);
      if (seenNames.has(normalizedName)) {
        return;
      }
      merged.push(legacyCatalog.toFallbackProduct(legacyItem, index));
    });

    return merged;
  }

  async function loadDatabaseProducts() {
    if (!supabase) {
      return [];
    }

    try {
      const { data, error } = await supabase
        .from('products')
        .select('*, categories(id, name, slug, image_url)')
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.warn('Database product load warning:', error.message || error);
      return [];
    }
  }

  async function loadApprovedReviews(productId) {
    if (!supabase) {
      return [];
    }

    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('*, profiles(id, first_name, last_name, email)')
        .eq('product_id', productId)
        .eq('is_approved', true)
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.warn('Review load warning:', error.message || error);
      return [];
    }
  }

  function buildDatabaseProductModel(record) {
    const relation = normalizeRelation(record.categories);
    const legacyItem = legacyCatalog.getByName(record.name);
    const imageUrls = toArray(record.image_urls);
    const currentPrice = Number(record.discount_price || record.price || 0);
    const regularPrice = Number(record.price || currentPrice);
    const categorySlug = relation?.slug || legacyItem?.category || '';
    const categoryName = relation?.name || CATEGORY_LABELS[categorySlug] || 'General';

    return {
      linkId: `db-${record.id}`,
      dbId: Number(record.id),
      legacyId: legacyItem?.legacyId || null,
      name: record.name,
      brand: legacyItem?.brand || categoryName,
      categorySlug,
      categoryName,
      description: record.description || legacyItem?.description || `${record.name} is available to order from Jengo Supplies.`,
      unit: legacyItem?.unit || 'item',
      currentPrice,
      regularPrice,
      discountPrice: record.discount_price ? Number(record.discount_price) : null,
      stock_quantity: Number(record.stock_quantity || 0),
      status: record.status || 'active',
      imageUrls: imageUrls.length ? imageUrls : (legacyItem?.image ? [legacyItem.image] : []),
      isLegacyOnly: false,
      sourceRecord: record
    };
  }

  function applyUrlStateToProducts(state, elements) {
    const params = new URLSearchParams(window.location.search);
    state.search = params.get('q') || '';
    state.categories = params.get('cat') ? [params.get('cat')] : [];
    if (elements.searchInput) {
      elements.searchInput.value = state.search;
    }
  }

  function hydrateFilterPanels(products, elements) {
    if (elements.categoryOptions) {
      const categoryCounts = new Map();
      products.forEach((product) => {
        if (!product.categorySlug) {
          return;
        }
        categoryCounts.set(product.categorySlug, (categoryCounts.get(product.categorySlug) || 0) + 1);
      });

      elements.categoryOptions.innerHTML = Array.from(categoryCounts.entries())
        .sort((a, b) => (CATEGORY_LABELS[a[0]] || a[0]).localeCompare(CATEGORY_LABELS[b[0]] || b[0]))
        .map(([slug, count]) => `
          <div class="filter-option">
            <input type="checkbox" id="f-${escapeAttribute(slug)}" data-cat="${escapeAttribute(slug)}">
            <label for="f-${escapeAttribute(slug)}">${escapeHtml(CATEGORY_LABELS[slug] || titleCase(slug))} <span class="filter-count">${count}</span></label>
          </div>
        `)
        .join('');
    }

    if (elements.brandOptions) {
      const brandCounts = new Map();
      products.forEach((product) => {
        const brand = String(product.brand || '').trim();
        if (!brand) {
          return;
        }
        brandCounts.set(brand, (brandCounts.get(brand) || 0) + 1);
      });

      const brands = Array.from(brandCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      elements.brandOptions.innerHTML = brands.length
        ? brands.map(([brand, count], index) => `
            <div class="filter-option">
              <input type="checkbox" id="brand-${index}" data-brand="${escapeAttribute(brand)}">
              <label for="brand-${index}">${escapeHtml(brand)} <span class="filter-count">${count}</span></label>
            </div>
          `).join('')
        : '<div class="text-subtle">No brand filters available for the current catalog.</div>';
    }

    updateAvailabilityCounts(products, elements);
  }

  function updateAvailabilityCounts(products, elements) {
    const inStockCount = products.filter((product) => product.stock_quantity > 0).length;
    const bulkCount = products.filter((product) => product.stock_quantity >= 10).length;
    const saleCount = products.filter((product) => product.discountPrice && product.discountPrice < product.regularPrice).length;

    updateCheckboxLabelCount(elements.inStockCheckbox, inStockCount);
    updateCheckboxLabelCount(elements.bulkCheckbox, bulkCount);
    updateCheckboxLabelCount(elements.onSaleCheckbox, saleCount);
  }

  function bindProductsEvents(state, elements) {
    bindHeaderSearch(elements.searchInput, elements.searchButton, () => {
      state.search = String(elements.searchInput.value || '').trim();
      state.page = 1;
      syncProductsUrl(state);
      renderProductsPage(state, elements);
    });

    if (elements.clearAll) {
      elements.clearAll.addEventListener('click', () => {
        resetProductFilters(state, elements);
        renderProductsPage(state, elements);
      });
    }

    if (elements.sortSelect) {
      elements.sortSelect.addEventListener('change', () => {
        state.sort = elements.sortSelect.value;
        state.page = 1;
        renderProductsPage(state, elements);
      });
    }

    if (elements.applyPrice) {
      elements.applyPrice.addEventListener('click', () => {
        state.priceMin = parseNullableNumber(elements.priceMin.value);
        state.priceMax = parseNullableNumber(elements.priceMax.value);
        state.page = 1;
        renderProductsPage(state, elements);
      });
    }

    if (elements.inStockCheckbox) {
      elements.inStockCheckbox.addEventListener('change', () => {
        state.inStock = elements.inStockCheckbox.checked;
        state.page = 1;
        renderProductsPage(state, elements);
      });
    }

    if (elements.bulkCheckbox) {
      elements.bulkCheckbox.addEventListener('change', () => {
        state.bulkOnly = elements.bulkCheckbox.checked;
        state.page = 1;
        renderProductsPage(state, elements);
      });
    }

    if (elements.onSaleCheckbox) {
      elements.onSaleCheckbox.addEventListener('change', () => {
        state.onSale = elements.onSaleCheckbox.checked;
        state.page = 1;
        renderProductsPage(state, elements);
      });
    }

    if (elements.categoryOptions) {
      elements.categoryOptions.addEventListener('change', (event) => {
        const checkbox = event.target.closest('[data-cat]');
        if (!checkbox) {
          return;
        }
        if (checkbox.checked) {
          if (!state.categories.includes(checkbox.dataset.cat)) {
            state.categories.push(checkbox.dataset.cat);
          }
        } else {
          state.categories = state.categories.filter((item) => item !== checkbox.dataset.cat);
        }
        state.page = 1;
        syncNavLinks(state.categories);
        syncProductsUrl(state);
        renderProductsPage(state, elements);
      });
    }

    if (elements.brandOptions) {
      elements.brandOptions.addEventListener('change', (event) => {
        const checkbox = event.target.closest('[data-brand]');
        if (!checkbox) {
          return;
        }
        if (checkbox.checked) {
          if (!state.brands.includes(checkbox.dataset.brand)) {
            state.brands.push(checkbox.dataset.brand);
          }
        } else {
          state.brands = state.brands.filter((item) => item !== checkbox.dataset.brand);
        }
        state.page = 1;
        renderProductsPage(state, elements);
      });
    }

    document.querySelectorAll('.cat-link[data-cat]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const category = link.dataset.cat;
        state.categories = category === 'all' ? [] : [category];
        state.page = 1;
        syncProductsUrl(state);
        syncProductInputsFromState(state, elements);
        renderProductsPage(state, elements);
      });
    });

    if (elements.gridViewButton && elements.listViewButton && elements.grid) {
      elements.gridViewButton.addEventListener('click', () => {
        state.view = 'grid';
        elements.grid.classList.remove('list-view');
        elements.gridViewButton.classList.add('active');
        elements.listViewButton.classList.remove('active');
      });

      elements.listViewButton.addEventListener('click', () => {
        state.view = 'list';
        elements.grid.classList.add('list-view');
        elements.listViewButton.classList.add('active');
        elements.gridViewButton.classList.remove('active');
      });
    }

    if (elements.mobileFilterToggle && elements.sidebar) {
      elements.mobileFilterToggle.addEventListener('click', () => {
        elements.sidebar.classList.toggle('open');
      });
    }

    if (elements.pagination) {
      elements.pagination.addEventListener('click', (event) => {
        const button = event.target.closest('[data-page]');
        if (!button) {
          return;
        }
        state.page = Number(button.dataset.page);
        renderProductsPage(state, elements);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    if (elements.activeFilters) {
      elements.activeFilters.addEventListener('click', (event) => {
        const button = event.target.closest('[data-remove-filter]');
        if (!button) {
          return;
        }
        removeProductFilter(state, elements, button.dataset.removeFilter, button.dataset.value || '');
        renderProductsPage(state, elements);
      });
    }

    if (elements.grid) {
      elements.grid.addEventListener('click', (event) => {
        const addButton = event.target.closest('[data-add-to-cart]');
        if (addButton) {
          const product = state.products.find((item) => item.linkId === addButton.dataset.addToCart);
          if (product) {
            addCatalogProductToCart(product, addButton);
          }
          return;
        }

        const card = event.target.closest('[data-open-product]');
        if (card && !event.target.closest('.prod-add') && !event.target.closest('.prod-wishlist')) {
          window.location.href = `product.html?id=${encodeURIComponent(card.dataset.openProduct)}`;
        }
      });
    }
  }

  function renderProductsPage(state, elements) {
    const filtered = filterCatalogProducts(state.products, state);
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.perPage));
    state.page = Math.min(state.page, totalPages);
    const startIndex = (state.page - 1) * state.perPage;
    const pageItems = filtered.slice(startIndex, startIndex + state.perPage);

    if (elements.resultCount) {
      elements.resultCount.textContent = String(filtered.length);
    }

    if (elements.breadcrumbLabel) {
      elements.breadcrumbLabel.textContent = state.categories.length
        ? state.categories.map((slug) => CATEGORY_LABELS[slug] || titleCase(slug)).join(', ')
        : 'All Products';
    }

    syncNavLinks(state.categories);
    syncProductInputsFromState(state, elements);

    if (!pageItems.length) {
      const message = state.products.length && hasActiveProductFilters(state)
        ? 'No products match the current filters. Clear some filters and try again.'
        : 'No products are available yet.';
      elements.grid.innerHTML = `
        <div class="no-results" style="grid-column:1/-1">
          <div class="no-results-icon">Search</div>
          <h3>No products found</h3>
          <p>${escapeHtml(message)}</p>
          <button type="button" id="products-clear-results">Clear filters</button>
        </div>
      `;

      const clearButton = byId('products-clear-results');
      if (clearButton) {
        clearButton.addEventListener('click', () => {
          resetProductFilters(state, elements);
          renderProductsPage(state, elements);
        });
      }
    } else {
      elements.grid.innerHTML = pageItems.map(renderProductCard).join('');
    }

    renderProductPagination(elements.pagination, totalPages, state.page);
    renderProductTags(state, elements.activeFilters);
    if (elements.sidebar && state.products.length) {
      updateAvailabilityCounts(filtered, elements);
    }
  }

  function filterCatalogProducts(products, state) {
    const query = state.search.toLowerCase();
    const results = products.filter((product) => {
      const matchesSearch = !query || [
        product.name,
        product.brand,
        product.categoryName,
        product.description
      ].join(' ').toLowerCase().includes(query);
      const matchesCategory = !state.categories.length || state.categories.includes(product.categorySlug);
      const matchesBrand = !state.brands.length || state.brands.includes(product.brand);
      const matchesMin = state.priceMin === null || product.currentPrice >= state.priceMin;
      const matchesMax = state.priceMax === null || product.currentPrice <= state.priceMax;
      const matchesStock = !state.inStock || product.stock_quantity > 0;
      const matchesBulk = !state.bulkOnly || product.stock_quantity >= 10;
      const matchesSale = !state.onSale || (product.discountPrice && product.discountPrice < product.regularPrice);

      return matchesSearch && matchesCategory && matchesBrand && matchesMin && matchesMax && matchesStock && matchesBulk && matchesSale;
    });

    results.sort((a, b) => {
      switch (state.sort) {
        case 'price-asc':
          return a.currentPrice - b.currentPrice;
        case 'price-desc':
          return b.currentPrice - a.currentPrice;
        case 'newest':
          if (a.dbId && b.dbId) {
            return b.dbId - a.dbId;
          }
          return (b.legacyId || 0) - (a.legacyId || 0);
        case 'rating':
          return Number(Boolean(b.discountPrice)) - Number(Boolean(a.discountPrice));
        case 'popular':
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return results;
  }

  function renderProductCard(product) {
    const oldPrice = product.discountPrice && product.discountPrice < product.regularPrice
      ? `<span class="prod-old">${toKES(product.regularPrice)}</span>`
      : '';
    const statusBadge = product.stock_quantity <= 0
      ? '<div class="prod-badge badge-deal">Out of Stock</div>'
      : product.stock_quantity <= 5
        ? '<div class="prod-badge badge-new">Low Stock</div>'
        : '';
    const badgeMarkup = statusBadge || '<span class="prod-badge prod-badge-spacer" aria-hidden="true"></span>';
    const disabled = product.stock_quantity <= 0 ? 'disabled' : '';

    return `
      <div class="prod-card" data-open-product="${escapeAttribute(product.linkId)}">
        <div class="prod-card-top">
          ${badgeMarkup}
          <button class="prod-wishlist" title="Catalog item" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
          </button>
        </div>
        <div class="${getCardImageClass(product)}">${renderCatalogImage(product, `${product.name} product image`)}</div>
        <div class="prod-body">
          <div class="prod-brand">${escapeHtml(product.brand || product.categoryName)}</div>
          <div class="prod-name">${escapeHtml(product.name)}</div>
          <div class="prod-rating">
            <span class="prod-stars">${product.stock_quantity > 0 ? 'In Stock' : 'Unavailable'}</span>
            <span class="prod-reviews">(${escapeHtml(product.unit)})</span>
          </div>
          <div class="prod-price-row">
            <span class="prod-price">${toKES(product.currentPrice)}</span>
            <span class="prod-unit">/${escapeHtml(product.unit)}</span>
            ${oldPrice}
          </div>
          <div class="row-meta">${product.stock_quantity > 0 ? `${product.stock_quantity} left in stock` : 'Currently out of stock'}</div>
          <button class="prod-add" data-add-to-cart="${escapeAttribute(product.linkId)}" ${disabled}>${product.stock_quantity > 0 ? '+ Add to Cart' : 'Out of Stock'}</button>
        </div>
      </div>
    `;
  }

  function renderProductPagination(container, totalPages, currentPage) {
    if (!container) {
      return;
    }

    if (totalPages <= 1) {
      container.innerHTML = '';
      return;
    }

    const buttons = [`<button class="page-btn arrow" data-page="${Math.max(1, currentPage - 1)}" ${currentPage === 1 ? 'disabled' : ''}>Prev</button>`];
    for (let page = 1; page <= totalPages; page += 1) {
      if (page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1) {
        buttons.push(`<button class="page-btn ${page === currentPage ? 'active' : ''}" data-page="${page}">${page}</button>`);
      } else if (Math.abs(page - currentPage) === 2) {
        buttons.push('<span class="page-dots">...</span>');
      }
    }
    buttons.push(`<button class="page-btn arrow" data-page="${Math.min(totalPages, currentPage + 1)}" ${currentPage === totalPages ? 'disabled' : ''}>Next</button>`);
    container.innerHTML = buttons.join('');
  }

  function renderProductTags(state, container) {
    if (!container) {
      return;
    }

    const tags = [];
    if (state.search) {
      tags.push({ id: 'search', value: state.search, label: `"${state.search}"` });
    }
    state.categories.forEach((slug) => {
      tags.push({ id: 'category', value: slug, label: CATEGORY_LABELS[slug] || titleCase(slug) });
    });
    state.brands.forEach((brand) => {
      tags.push({ id: 'brand', value: brand, label: brand });
    });
    if (state.priceMin !== null || state.priceMax !== null) {
      tags.push({
        id: 'price',
        value: 'price',
        label: `${toKES(state.priceMin || 0)} - ${state.priceMax !== null ? toKES(state.priceMax) : 'Any'}`
      });
    }
    if (state.inStock) {
      tags.push({ id: 'stock', value: 'in-stock', label: 'In Stock' });
    }
    if (state.bulkOnly) {
      tags.push({ id: 'bulk', value: 'bulk', label: 'Bulk Available' });
    }
    if (state.onSale) {
      tags.push({ id: 'sale', value: 'sale', label: 'On Sale' });
    }

    container.innerHTML = tags.map((tag) => `
      <div class="filter-tag">
        ${escapeHtml(tag.label)}
        <button type="button" data-remove-filter="${escapeAttribute(tag.id)}" data-value="${escapeAttribute(tag.value)}">x</button>
      </div>
    `).join('');
  }

  function removeProductFilter(state, elements, filterId, value) {
    switch (filterId) {
      case 'search':
        state.search = '';
        elements.searchInput.value = '';
        break;
      case 'category':
        state.categories = state.categories.filter((item) => item !== value);
        break;
      case 'brand':
        state.brands = state.brands.filter((item) => item !== value);
        break;
      case 'price':
        state.priceMin = null;
        state.priceMax = null;
        elements.priceMin.value = '';
        elements.priceMax.value = '';
        break;
      case 'stock':
        state.inStock = false;
        elements.inStockCheckbox.checked = false;
        break;
      case 'bulk':
        state.bulkOnly = false;
        elements.bulkCheckbox.checked = false;
        break;
      case 'sale':
        state.onSale = false;
        elements.onSaleCheckbox.checked = false;
        break;
      default:
        break;
    }

    state.page = 1;
    syncProductsUrl(state);
    syncProductInputsFromState(state, elements);
  }

  function resetProductFilters(state, elements) {
    state.search = '';
    state.categories = [];
    state.brands = [];
    state.priceMin = null;
    state.priceMax = null;
    state.inStock = false;
    state.bulkOnly = false;
    state.onSale = false;
    state.page = 1;
    elements.searchInput.value = '';
    elements.priceMin.value = '';
    elements.priceMax.value = '';
    elements.inStockCheckbox.checked = false;
    elements.bulkCheckbox.checked = false;
    elements.onSaleCheckbox.checked = false;
    if (elements.sortSelect) {
      elements.sortSelect.value = 'popular';
      state.sort = 'popular';
    }
    syncProductsUrl(state);
    syncProductInputsFromState(state, elements);
  }

  function syncProductInputsFromState(state, elements) {
    if (elements.categoryOptions) {
      qsa('[data-cat]', elements.categoryOptions).forEach((checkbox) => {
        checkbox.checked = state.categories.includes(checkbox.dataset.cat);
      });
    }

    if (elements.brandOptions) {
      qsa('[data-brand]', elements.brandOptions).forEach((checkbox) => {
        checkbox.checked = state.brands.includes(checkbox.dataset.brand);
      });
    }

    syncNavLinks(state.categories);
  }

  function syncProductsUrl(state) {
    const url = new URL(window.location.href);
    if (state.search) {
      url.searchParams.set('q', state.search);
    } else {
      url.searchParams.delete('q');
    }

    if (state.categories.length === 1) {
      url.searchParams.set('cat', state.categories[0]);
    } else {
      url.searchParams.delete('cat');
    }

    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
  }

  function syncNavLinks(categories) {
    document.querySelectorAll('.cat-link[data-cat]').forEach((link) => {
      const isActive = categories.length
        ? categories.includes(link.dataset.cat)
        : link.dataset.cat === 'all';
      link.classList.toggle('active', isActive);
    });
  }

  async function resolveProductFromUrl(catalog) {
    const id = new URLSearchParams(window.location.search).get('id') || '';
    if (!id) {
      return null;
    }

    if (/^db-\d+$/i.test(id)) {
      return catalog.find((product) => product.linkId === id) || null;
    }

    if (/^legacy-\d+$/i.test(id)) {
      return catalog.find((product) => product.linkId === id) || null;
    }

    if (/^\d+$/.test(id)) {
      const legacy = legacyCatalog.getByLegacyId(Number(id));
      if (legacy) {
        const databaseMatch = catalog.find((product) => legacyCatalog.normalizeName(product.name) === legacyCatalog.normalizeName(legacy.name));
        return databaseMatch || legacyCatalog.toFallbackProduct(legacy, Math.max(0, legacy.legacyId - 1));
      }

      const databaseById = catalog.find((product) => String(product.dbId || '') === id);
      return databaseById || null;
    }

    return null;
  }

  function renderProductPage(product, catalog, reviews) {
    const container = byId('main-content');
    const breadcrumbCategory = byId('bc-cat-link');
    const breadcrumbName = byId('bc-name');
    if (!container || !breadcrumbCategory || !breadcrumbName) {
      return;
    }

    if (!product) {
      breadcrumbName.textContent = 'Not Found';
      container.innerHTML = `
        <div class="not-found">
          <div class="not-found-badge">404</div>
          <h2>Product not found</h2>
          <p>This product could not be loaded from the storefront catalog.</p>
          <a href="products.html">Browse all products</a>
        </div>
      `;
      return;
    }

    breadcrumbCategory.href = `products.html${product.categorySlug ? `?cat=${encodeURIComponent(product.categorySlug)}` : ''}`;
    breadcrumbCategory.textContent = product.categoryName;
    breadcrumbName.textContent = product.name;
    document.title = `${product.name} | Jengo Supplies`;

    const related = catalog
      .filter((item) => item.linkId !== product.linkId && item.categorySlug === product.categorySlug)
      .slice(0, 4);

    const stockLabel = product.stock_quantity > 0
      ? `${product.stock_quantity} available`
      : 'Out of stock';

    container.innerHTML = `
      <div class="product-layout">
        <div class="image-panel">
          <div class="main-image">
            ${product.stock_quantity <= 0 ? '<div class="img-badge badge-deal">Out of Stock</div>' : product.stock_quantity <= 5 ? '<div class="img-badge badge-new">Low Stock</div>' : ''}
            <div class="product-visual ${product.imageUrls.length ? 'has-photo' : ''}">
              ${renderCatalogImage(product, `${product.name} product image`, true)}
            </div>
          </div>
          <div class="thumb-row">
            ${renderInfoThumb('Category', product.categoryName, true)}
            ${renderInfoThumb('Brand', product.brand || product.categoryName, false)}
            ${renderInfoThumb('Unit', product.unit, false)}
            ${renderInfoThumb('Stock', stockLabel, false)}
          </div>
        </div>

        <div class="info-panel">
          <div class="prod-brand-tag">${escapeHtml(product.brand || product.categoryName)}</div>
          <h1 class="prod-title">${escapeHtml(product.name)}</h1>
          <div class="rating-row">
            <span class="stars">${product.stock_quantity > 0 ? 'Ready to order' : 'Currently unavailable'}</span>
            <span class="review-count">${escapeHtml(product.categoryName)}</span>
            <span class="in-stock-badge">${escapeHtml(stockLabel)}</span>
          </div>

          <div class="price-block">
            <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;">
              <span class="price-main">${toKES(product.currentPrice)}</span>
              <span class="price-unit">per ${escapeHtml(product.unit)}</span>
              ${product.discountPrice && product.discountPrice < product.regularPrice ? `<span class="price-old">${toKES(product.regularPrice)}</span>` : ''}
            </div>
            <table class="bulk-table" style="margin-top:16px;">
              <thead><tr><th>Status</th><th>Category</th><th>Availability</th></tr></thead>
              <tbody>
                <tr>
                  <td>${product.stock_quantity > 0 ? 'Active' : 'Awaiting restock'}</td>
                  <td>${escapeHtml(product.categoryName)}</td>
                  <td>${escapeHtml(stockLabel)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="margin-bottom:16px;">
            <div class="selector-label">Quantity</div>
            <div class="qty-add-row">
              <div class="qty-control">
                <button class="qty-btn" id="qty-minus" type="button">-</button>
                <input class="qty-input" type="number" id="qty" value="1" min="1" max="${product.stock_quantity > 0 ? product.stock_quantity : 1}" />
                <button class="qty-btn" id="qty-plus" type="button">+</button>
              </div>
              <button class="btn-add-cart" id="add-cart-btn" ${product.stock_quantity <= 0 ? 'disabled' : ''}>Add to Cart</button>
            </div>
          </div>

          <button class="btn-buy-now" id="buy-now-btn" ${product.stock_quantity <= 0 ? 'disabled' : ''}>Buy Now</button>

          <div class="delivery-card">
            <div class="delivery-row">
              <div class="delivery-icon">CAT</div>
              <div class="delivery-info">
                <strong>${escapeHtml(product.categoryName)}</strong>
                <span>${escapeHtml(product.description)}</span>
              </div>
            </div>
            <div class="delivery-row">
              <div class="delivery-icon">PAY</div>
              <div class="delivery-info">
                <strong>M-Pesa and secure checkout</strong>
                <span>Orders flow through the same live Supabase order system used by the admin dashboard.</span>
              </div>
            </div>
            <div class="delivery-row">
              <div class="delivery-icon">STK</div>
              <div class="delivery-info">
                <strong>Inventory-aware ordering</strong>
                <span>${product.stock_quantity > 0 ? `${product.stock_quantity} units are currently visible in stock.` : 'This item will need a manual restock before new orders can be placed.'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="tabs-section">
        <div class="tabs-nav">
          <button class="tab-btn active" data-tab="description" type="button">Description</button>
          <button class="tab-btn" data-tab="details" type="button">Details</button>
          <button class="tab-btn" data-tab="reviews" type="button">Reviews (${reviews.length})</button>
        </div>

        <div class="tab-panel active" id="tab-description">
          <div class="desc-grid">
            <div class="desc-text">
              <p>${escapeHtml(product.description)}</p>
              <p>Stock, price, and visibility for this product are now driven by the live Supabase catalog. Updates from the admin dashboard appear here without hardcoded storefront edits.</p>
            </div>
            <div class="desc-features">
              <h4>Quick Details</h4>
              <div class="feature-item"><div class="feature-dot"></div><p>Category: ${escapeHtml(product.categoryName)}</p></div>
              <div class="feature-item"><div class="feature-dot"></div><p>Unit: ${escapeHtml(product.unit)}</p></div>
              <div class="feature-item"><div class="feature-dot"></div><p>Current price: ${escapeHtml(toKES(product.currentPrice))}</p></div>
              <div class="feature-item"><div class="feature-dot"></div><p>Stock visible: ${escapeHtml(stockLabel)}</p></div>
            </div>
          </div>
        </div>

        <div class="tab-panel" id="tab-details">
          <table class="specs-table">
            <tr><td>Product Name</td><td>${escapeHtml(product.name)}</td></tr>
            <tr><td>Category</td><td>${escapeHtml(product.categoryName)}</td></tr>
            <tr><td>Brand</td><td>${escapeHtml(product.brand || product.categoryName)}</td></tr>
            <tr><td>Unit</td><td>${escapeHtml(product.unit)}</td></tr>
            <tr><td>Regular Price</td><td>${escapeHtml(toKES(product.regularPrice))}</td></tr>
            <tr><td>Current Price</td><td>${escapeHtml(toKES(product.currentPrice))}</td></tr>
            <tr><td>Stock Quantity</td><td>${escapeHtml(String(product.stock_quantity))}</td></tr>
          </table>
        </div>

        <div class="tab-panel" id="tab-reviews">
          ${reviews.length ? reviews.map((review) => `
            <div class="review-card">
              <div class="reviewer-row">
                <div class="reviewer-avatar">${escapeHtml(getInitials(getReviewerName(review)))}</div>
                <div>
                  <div class="reviewer-name">${escapeHtml(getReviewerName(review))}</div>
                  <div class="reviewer-date">${escapeHtml(formatDate(review.created_at))}</div>
                </div>
              </div>
              <div class="review-stars" style="margin:16px 0 10px;">${escapeHtml(renderStars(review.rating))}</div>
              <p class="review-text">${escapeHtml(review.review_text || '')}</p>
            </div>
          `).join('') : '<div class="empty-state">No approved reviews have been published for this product yet.</div>'}
        </div>
      </div>

      <div class="related-section">
        <div class="section-hd">
          <h2>Related Products</h2>
          <a href="products.html${product.categorySlug ? `?cat=${encodeURIComponent(product.categorySlug)}` : ''}" class="see-all">Browse category</a>
        </div>
        <div class="related-grid">
          ${related.length ? related.map((item) => `
            <div class="rel-card" data-related-link="${escapeAttribute(item.linkId)}">
              <div class="rel-img">
                <div class="product-visual ${item.imageUrls.length ? 'has-photo' : ''}">
                  ${renderCatalogImage(item, `${item.name} product image`)}
                </div>
              </div>
              <div class="rel-body">
                <div class="rel-brand">${escapeHtml(item.brand || item.categoryName)}</div>
                <div class="rel-name">${escapeHtml(item.name)}</div>
                <div><span class="rel-price">${toKES(item.currentPrice)}</span><span class="rel-unit">/${escapeHtml(item.unit)}</span></div>
              </div>
            </div>
          `).join('') : '<div class="empty-state" style="grid-column:1/-1;">No related products found yet.</div>'}
        </div>
      </div>
    `;

    bindProductDetailEvents(product);
  }

  function bindProductDetailEvents(product) {
    const searchInput = byId('product-search-input');
    const searchButton = byId('product-search-button');
    bindHeaderSearch(searchInput, searchButton);

    const quantityInput = byId('qty');
    const minusButton = byId('qty-minus');
    const plusButton = byId('qty-plus');
    const addToCartButton = byId('add-cart-btn');
    const buyNowButton = byId('buy-now-btn');
    const maxStock = Math.max(1, Number(product.stock_quantity || 1));

    if (quantityInput) {
      quantityInput.addEventListener('change', () => {
        const value = Number(quantityInput.value || 1);
        quantityInput.value = String(Math.min(maxStock, Math.max(1, value)));
      });
    }

    if (minusButton) {
      minusButton.addEventListener('click', () => {
        quantityInput.value = String(Math.max(1, Number(quantityInput.value || 1) - 1));
      });
    }

    if (plusButton) {
      plusButton.addEventListener('click', () => {
        quantityInput.value = String(Math.min(maxStock, Number(quantityInput.value || 1) + 1));
      });
    }

    if (addToCartButton) {
      addToCartButton.addEventListener('click', () => {
        addProductDetailToCart(product, Number(quantityInput.value || 1));
      });
    }

    if (buyNowButton) {
      buyNowButton.addEventListener('click', () => {
        addProductDetailToCart(product, Number(quantityInput.value || 1));
        window.location.href = 'checkout.html';
      });
    }

    qsa('.tab-btn').forEach((button) => {
      button.addEventListener('click', () => {
        qsa('.tab-btn').forEach((item) => item.classList.remove('active'));
        qsa('.tab-panel').forEach((panel) => panel.classList.remove('active'));
        button.classList.add('active');
        byId(`tab-${button.dataset.tab}`).classList.add('active');
      });
    });

    qsa('[data-related-link]').forEach((card) => {
      card.addEventListener('click', () => {
        window.location.href = `product.html?id=${encodeURIComponent(card.dataset.relatedLink)}`;
      });
    });
  }

  function addCatalogProductToCart(product, button) {
    if (product.stock_quantity <= 0) {
      return;
    }

    window.CartManager.add({
      id: product.dbId || product.legacyId,
      product_id: product.dbId || null,
      legacy_id: product.legacyId || null,
      catalog_key: product.linkId,
      name: product.name,
      brand: product.brand || product.categoryName,
      emoji: getProductEmoji(product),
      price: product.currentPrice,
      oldPrice: product.regularPrice > product.currentPrice ? product.regularPrice : null,
      unit: product.unit,
      max_stock: Math.max(0, Number(product.stock_quantity || 0)),
      qty: 1,
      variant: 'Standard'
    });

    window.CartManager.updateCounter();
    if (button) {
      const original = button.textContent;
      button.textContent = 'Added';
      button.style.background = 'var(--green)';
      window.setTimeout(() => {
        button.textContent = original;
        button.style.background = '';
      }, 1400);
    }
  }

  function addProductDetailToCart(product, quantity) {
    if (product.stock_quantity <= 0) {
      return;
    }

    window.CartManager.add({
      id: product.dbId || product.legacyId,
      product_id: product.dbId || null,
      legacy_id: product.legacyId || null,
      catalog_key: product.linkId,
      name: product.name,
      brand: product.brand || product.categoryName,
      emoji: getProductEmoji(product),
      price: product.currentPrice,
      oldPrice: product.regularPrice > product.currentPrice ? product.regularPrice : null,
      unit: product.unit,
      max_stock: Math.max(0, Number(product.stock_quantity || 0)),
      qty: quantity,
      variant: 'Standard'
    });
    window.CartManager.updateCounter();
    showProductToast(`${quantity} x ${product.name} added to cart`);
  }

  function bindHeaderSearch(input, button, onSearch) {
    const action = typeof onSearch === 'function'
      ? onSearch
      : () => {
        const query = String((input && input.value) || '').trim();
        const destination = query ? `products.html?q=${encodeURIComponent(query)}` : 'products.html';
        window.location.href = destination;
      };

    if (button && button.dataset.bound !== 'true') {
      button.dataset.bound = 'true';
      button.addEventListener('click', action);
    }

    if (input && input.dataset.bound !== 'true') {
      input.dataset.bound = 'true';
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          action();
        }
      });
    }
  }

  function updateCheckboxLabelCount(checkbox, count) {
    if (!checkbox) {
      return;
    }
    const label = checkbox.nextElementSibling;
    const countEl = label ? label.querySelector('.filter-count') : null;
    if (countEl) {
      countEl.textContent = count;
    }
  }

  function getCardImageClass(product) {
    return hasCatalogVisualImage(product) ? 'prod-img has-photo' : 'prod-img';
  }

  function hasCatalogVisualImage(product) {
    if (Array.isArray(product.imageUrls) && product.imageUrls.length && product.imageUrls[0]) {
      return true;
    }
    if (window.ProductMedia && typeof window.ProductMedia.get === 'function') {
      return Boolean(window.ProductMedia.get({
        id: product.legacyId,
        name: product.name,
        cat: product.categorySlug,
        brand: product.brand
      }));
    }
    return false;
  }

  function renderCatalogImage(product, alt, eager) {
    const primaryImage = Array.isArray(product.imageUrls) && product.imageUrls.length ? product.imageUrls[0] : '';
    if (primaryImage) {
      return `<img class="product-media-photo" src="${escapeAttribute(primaryImage)}" alt="${escapeAttribute(alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`;
    }

    if (window.ProductMedia && typeof window.ProductMedia.get === 'function') {
      const media = window.ProductMedia.get({
        id: product.legacyId,
        name: product.name,
        cat: product.categorySlug,
        brand: product.brand
      });

      if (media && typeof window.ProductMedia.renderImage === 'function') {
        return window.ProductMedia.renderImage(media, alt, 'product-media-photo', eager);
      }
    }

    return getProductEmoji(product);
  }

  function getProductEmoji(product) {
    if (window.ProductMedia && typeof window.ProductMedia.get === 'function') {
      return window.ProductMedia.get({
        id: product.legacyId,
        name: product.name,
        cat: product.categorySlug,
        brand: product.brand
      })?.emoji || '📦';
    }
    return '📦';
  }

  function renderInfoThumb(label, value, active) {
    return `
      <div class="thumb ${active ? 'active' : ''}">
        <div class="thumb-label">${escapeHtml(label)}</div>
        <div class="thumb-value">${escapeHtml(value)}</div>
      </div>
    `;
  }

  function showProductToast(message) {
    const toast = byId('toast');
    const messageEl = byId('toast-msg');
    if (!toast || !messageEl) {
      return;
    }

    messageEl.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showProductToast.timer);
    showProductToast.timer = window.setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  function renderStars(rating) {
    const rounded = Math.max(0, Math.min(5, Math.round(Number(rating || 0))));
    return '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
  }

  function getReviewerName(review) {
    const profile = normalizeRelation(review.profiles);
    const fullName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim();
    return fullName || profile?.email || 'Verified Buyer';
  }

  function toKES(value) {
    return `KES ${Math.round(Number(value || 0)).toLocaleString()}`;
  }

  function titleCase(value) {
    return String(value || '')
      .replace(/[-_]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  function formatDate(value) {
    if (!value) {
      return 'N/A';
    }
    return new Intl.DateTimeFormat('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(new Date(value));
  }

  function getInitials(value) {
    const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return 'JB';
    }
    return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
  }

  function hasActiveProductFilters(state) {
    return Boolean(
      state.search
      || state.categories.length
      || state.brands.length
      || state.priceMin !== null
      || state.priceMax !== null
      || state.inStock
      || state.bulkOnly
      || state.onSale
    );
  }

  function parseNullableNumber(value) {
    if (value === '' || value === null || value === undefined) {
      return null;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function normalizeRelation(value) {
    if (Array.isArray(value)) {
      return value[0] || null;
    }
    return value || null;
  }

  function toArray(value) {
    if (Array.isArray(value)) {
      return value;
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
      } catch (error) {
        return value ? [value] : [];
      }
    }
    return [];
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replace(/`/g, '&#96;');
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function qsa(selector, root = document) {
    return Array.from(root.querySelectorAll(selector));
  }
})();
