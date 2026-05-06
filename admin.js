(function () {
  let supabase = null;
  const helpers = window.JengoSupabase || {};
  const PAGE_SIZE = 10;
  const STORAGE_BUCKET = 'product-images';
  const DEFAULT_SETTINGS = {
    id: 1,
    store_name: 'Jengo Supplies',
    contact_email: 'orders@jengosupplies.co.ke',
    store_currency: 'KES',
    low_stock_threshold: 5,
    maintenance_mode: false
  };
  const SECTION_META = {
    overview: {
      title: 'Dashboard Overview',
      note: 'Live snapshot of revenue, inventory pressure, and recent orders.'
    },
    products: {
      title: 'Product Management',
      note: 'Control your product catalog, pricing, stock, and availability.'
    },
    orders: {
      title: 'Orders',
      note: 'Inspect customer orders, payment states, and shipping progress.'
    },
    users: {
      title: 'Users',
      note: 'Manage customer accounts, admin access, and active status.'
    },
    categories: {
      title: 'Categories',
      note: 'Keep the storefront organized with clean product groupings.'
    },
    reviews: {
      title: 'Reviews & Ratings',
      note: 'Moderate product feedback before it appears publicly.'
    },
    analytics: {
      title: 'Analytics',
      note: 'Track sales velocity, product demand, order mix, and user growth.'
    },
    settings: {
      title: 'Settings',
      note: 'Update store identity, low stock rules, maintenance mode, and password.'
    }
  };
  const ORDER_STATUS_OPTIONS = [
    'Pending',
    'Awaiting Payment',
    'Pending Confirmation',
    'Processing',
    'Confirmed',
    'Shipped',
    'In Transit',
    'Delivered',
    'Cancelled',
    'Payment Failed'
  ];

  const state = {
    session: null,
    user: null,
    adminProfile: null,
    settings: { ...DEFAULT_SETTINGS },
    overview: {
      metrics: null,
      recentOrders: [],
      lowStockProducts: []
    },
    analytics: {
      sales: {
        day: { labels: [], values: [] },
        week: { labels: [], values: [] },
        month: { labels: [], values: [] }
      },
      topProducts: { labels: [], values: [] },
      orderStatuses: { labels: [], values: [] },
      userRegistrations: { labels: [], values: [] }
    },
    categories: [],
    products: [],
    orders: [],
    profiles: [],
    reviews: [],
    categoryMap: new Map(),
    productMap: new Map(),
    profileMap: new Map(),
    activeSection: 'overview',
    sectionLoaded: {
      overview: false,
      products: false,
      orders: false,
      users: false,
      categories: false,
      reviews: false,
      analytics: false,
      settings: false
    },
    salesRange: 'day',
    productPage: 1,
    orderPage: 1,
    userPage: 1,
    reviewPage: 1,
    productPagination: null,
    orderPagination: null,
    userPagination: null,
    reviewPagination: null,
    productFilters: {
      search: '',
      category: '',
      stock: 'all',
      sort: 'newest'
    },
    orderFilters: {
      search: '',
      status: '',
      from: '',
      to: ''
    },
    userSearch: '',
    reviewFilters: {
      search: '',
      status: 'all'
    },
    schemaIssues: [],
    charts: {},
    modalType: null,
    modalState: null
  };

  const dom = {};

  document.addEventListener('DOMContentLoaded', bootstrap);

  async function bootstrap() {
    cacheDom();
    bindCoreEvents();
    setLoader(true, 'Checking admin access...');

    try {
      supabase = window.supabaseClient || await (helpers.ready || helpers.getClient?.());
    } catch (error) {
      console.error('Admin bootstrap error:', error);
      showToast(error.message || 'Could not load the admin configuration.', 'error');
      setLoader(false);
      return;
    }

    const hasAccess = await guardAdminAccess();
    if (!hasAccess) {
      return;
    }

    await loadAdminData({ showLoader: true });
    await switchSection('overview');
    setLoader(false);
  }

  function cacheDom() {
    dom.loader = byId('admin-loader');
    dom.loaderText = byId('admin-loader-text');
    dom.sidebar = byId('admin-sidebar');
    dom.sidebarOverlay = byId('sidebar-overlay');
    dom.sidebarToggle = byId('sidebar-toggle');
    dom.logoutButton = byId('logout-button');
    dom.pageTitle = byId('page-title');
    dom.pageNote = byId('page-note');
    dom.adminAvatar = byId('admin-avatar');
    dom.adminName = byId('admin-name');
    dom.adminEmail = byId('admin-email');
    dom.setupBanner = byId('setup-banner');
    dom.toastStack = byId('toast-stack');
    dom.modalBackdrop = byId('modal-backdrop');
    dom.modalTitle = byId('modal-title');
    dom.modalEyebrow = byId('modal-eyebrow');
    dom.modalBody = byId('modal-body');
    dom.modalClose = byId('modal-close');
    dom.sections = qsa('.admin-section');
    dom.navLinks = qsa('.sidebar-link');

    dom.overviewMetrics = byId('overview-metrics');
    dom.recentOrdersBody = byId('recent-orders-body');
    dom.lowStockList = byId('low-stock-list');

    dom.productSearch = byId('product-search');
    dom.productCategoryFilter = byId('product-category-filter');
    dom.productStockFilter = byId('product-stock-filter');
    dom.productSort = byId('product-sort');
    dom.productAddButton = byId('add-product-button');
    dom.importLegacyProductsButton = byId('import-legacy-products-button');
    dom.productsTableBody = byId('products-table-body');
    dom.productsPaginationMeta = byId('products-pagination-meta');
    dom.productsPagination = byId('products-pagination');

    dom.orderSearch = byId('order-search');
    dom.orderStatusFilter = byId('order-status-filter');
    dom.orderDateFrom = byId('order-date-from');
    dom.orderDateTo = byId('order-date-to');
    dom.ordersTableBody = byId('orders-table-body');
    dom.ordersPaginationMeta = byId('orders-pagination-meta');
    dom.ordersPagination = byId('orders-pagination');

    dom.userSearch = byId('user-search');
    dom.usersTableBody = byId('users-table-body');
    dom.usersPaginationMeta = byId('users-pagination-meta');
    dom.usersPagination = byId('users-pagination');

    dom.categoryAddButton = byId('add-category-button');
    dom.categoriesTableBody = byId('categories-table-body');

    dom.reviewSearch = byId('review-search');
    dom.reviewStatusFilter = byId('review-status-filter');
    dom.reviewsTableBody = byId('reviews-table-body');
    dom.reviewsPaginationMeta = byId('reviews-pagination-meta');
    dom.reviewsPagination = byId('reviews-pagination');

    dom.salesRangeButtons = qsa('[data-sales-range]');
    dom.salesChart = byId('sales-chart');
    dom.topProductsChart = byId('top-products-chart');
    dom.orderStatusChart = byId('order-status-chart');
    dom.usersChart = byId('users-chart');

    dom.settingsForm = byId('settings-form');
    dom.passwordForm = byId('password-form');
    dom.settingStoreName = byId('setting-store-name');
    dom.settingContactEmail = byId('setting-contact-email');
    dom.settingStoreCurrency = byId('setting-store-currency');
    dom.settingLowStockThreshold = byId('setting-low-stock-threshold');
    dom.settingMaintenanceMode = byId('setting-maintenance-mode');
  }

  function bindCoreEvents() {
    dom.sidebarToggle.addEventListener('click', () => {
      toggleSidebar();
    });

    dom.sidebarOverlay.addEventListener('click', () => {
      toggleSidebar(false);
    });

    dom.navLinks.forEach((button) => {
      button.addEventListener('click', () => {
        switchSection(button.dataset.sectionTarget).catch(handleAdminLoadError);
        toggleSidebar(false);
      });
    });

    dom.logoutButton.addEventListener('click', handleLogout);
    dom.modalClose.addEventListener('click', closeModal);
    dom.modalBackdrop.addEventListener('click', (event) => {
      if (event.target === dom.modalBackdrop) {
        closeModal();
      }
    });

    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('click', handleActionClick);

    dom.productSearch.addEventListener('input', () => {
      state.productFilters.search = dom.productSearch.value.trim();
      state.productPage = 1;
      loadProductsPage().catch(handleAdminLoadError);
    });
    dom.productCategoryFilter.addEventListener('change', () => {
      state.productFilters.category = dom.productCategoryFilter.value;
      state.productPage = 1;
      loadProductsPage().catch(handleAdminLoadError);
    });
    dom.productStockFilter.addEventListener('change', () => {
      state.productFilters.stock = dom.productStockFilter.value;
      state.productPage = 1;
      loadProductsPage().catch(handleAdminLoadError);
    });
    dom.productSort.addEventListener('change', () => {
      state.productFilters.sort = dom.productSort.value;
      state.productPage = 1;
      loadProductsPage().catch(handleAdminLoadError);
    });
    dom.productAddButton.addEventListener('click', () => {
      openProductModal(null);
    });
    dom.importLegacyProductsButton.addEventListener('click', importLegacyCatalog);

    dom.orderSearch.addEventListener('input', () => {
      state.orderFilters.search = dom.orderSearch.value.trim();
      state.orderPage = 1;
      loadOrdersPage().catch(handleAdminLoadError);
    });
    dom.orderStatusFilter.addEventListener('change', () => {
      state.orderFilters.status = dom.orderStatusFilter.value;
      state.orderPage = 1;
      loadOrdersPage().catch(handleAdminLoadError);
    });
    dom.orderDateFrom.addEventListener('change', () => {
      state.orderFilters.from = dom.orderDateFrom.value;
      state.orderPage = 1;
      loadOrdersPage().catch(handleAdminLoadError);
    });
    dom.orderDateTo.addEventListener('change', () => {
      state.orderFilters.to = dom.orderDateTo.value;
      state.orderPage = 1;
      loadOrdersPage().catch(handleAdminLoadError);
    });

    dom.userSearch.addEventListener('input', () => {
      state.userSearch = dom.userSearch.value.trim();
      state.userPage = 1;
      loadUsersPage().catch(handleAdminLoadError);
    });

    dom.categoryAddButton.addEventListener('click', () => {
      openCategoryModal(null);
    });

    dom.reviewSearch.addEventListener('input', () => {
      state.reviewFilters.search = dom.reviewSearch.value.trim();
      state.reviewPage = 1;
      loadReviewsPage().catch(handleAdminLoadError);
    });
    dom.reviewStatusFilter.addEventListener('change', () => {
      state.reviewFilters.status = dom.reviewStatusFilter.value;
      state.reviewPage = 1;
      loadReviewsPage().catch(handleAdminLoadError);
    });

    dom.salesRangeButtons.forEach((button) => {
      button.addEventListener('click', () => {
        state.salesRange = button.dataset.salesRange;
        dom.salesRangeButtons.forEach((item) => item.classList.toggle('active', item === button));
        renderAnalytics();
      });
    });

    dom.settingsForm.addEventListener('submit', handleSettingsSubmit);
    dom.passwordForm.addEventListener('submit', handlePasswordSubmit);
  }

  async function guardAdminAccess() {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        throw error;
      }

      const session = data.session;
      if (!session) {
        redirectToLogin();
        return false;
      }

      const profile = await helpers.ensureUserProfile(session.user);
      if (profile?.is_active === false) {
        await supabase.auth.signOut();
        redirectToLogin();
        return false;
      }

      if (!profile || profile.is_admin !== true) {
        redirectToUserDashboard();
        return false;
      }

      state.session = session;
      state.user = session.user;
      state.adminProfile = profile;
      updateAdminIdentity();
      return true;
    } catch (error) {
      console.error('Admin access error:', error);
      showToast(`Could not verify admin access. ${error.message || 'Please try again.'}`, 'error');
      redirectToLogin();
      return false;
    }
  }

  function redirectToLogin() {
    if (helpers.redirectToAuthPage) {
      helpers.redirectToAuthPage('login', 'admin.html');
      return;
    }
    window.location.href = 'auth.html?mode=login&next=admin.html';
  }

  function redirectToUserDashboard() {
    window.location.href = 'account.html';
  }

  function updateAdminIdentity() {
    const name = getProfileName(state.adminProfile) || 'Admin User';
    const email = state.adminProfile?.email || state.user?.email || 'No email saved';
    dom.adminName.textContent = name;
    dom.adminEmail.textContent = email;
    dom.adminAvatar.textContent = getInitials(name || email);
  }

  async function handleLogout() {
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.warn('Logout warning:', error);
    } finally {
      window.location.href = 'auth.html?mode=login&next=admin.html';
    }
  }

  async function buildAuthHeaders() {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      throw error;
    }

    if (data.session) {
      state.session = data.session;
      state.user = data.session.user;
    }

    return data.session?.access_token
      ? { Authorization: `Bearer ${data.session.access_token}` }
      : {};
  }

  async function apiRequest(url, options = {}) {
    const authHeaders = await buildAuthHeaders();
    const requestUrl = helpers.buildApiUrl ? helpers.buildApiUrl(url) : url;
    let response;

    try {
      response = await fetch(requestUrl, {
        ...options,
        headers: {
          ...authHeaders,
          ...(options.headers || {})
        }
      });
    } catch (_error) {
      throw new Error('Could not reach the admin API. Run the Node server on port 3000 for Live Server, or deploy the Netlify API function too.');
    }

    const payload = await response.json().catch(() => ({}));

    if (!response.ok || payload.ok === false) {
      if (response.status === 404 && !payload.message) {
        throw new Error('The admin API route was not found. Static hosting still needs the backend API.');
      }

      throw new Error(payload.message || payload.errorMessage || payload.error || 'The admin request could not be completed.');
    }

    return payload;
  }

  function handleAdminLoadError(error) {
    console.error('Admin data load error:', error);
    showToast(error.message || 'Could not load the latest admin data.', 'error');
  }

  async function loadAdminData(options = {}) {
    const { showLoader = false } = options;

    if (showLoader) {
      setLoader(true, 'Loading live store data...');
    }

    try {
      const payload = await apiRequest('/api/admin/bootstrap');

      state.settings = payload.settings || { ...DEFAULT_SETTINGS };
      state.categories = Array.isArray(payload.categories) ? payload.categories : [];
      state.overview = payload.overview || {
        metrics: null,
        recentOrders: [],
        lowStockProducts: []
      };
      state.analytics = payload.analytics || state.analytics;
      state.products = [];
      state.orders = [];
      state.profiles = [];
      state.reviews = [];
      state.productPagination = null;
      state.orderPagination = null;
      state.userPagination = null;
      state.reviewPagination = null;
      state.sectionLoaded = {
        overview: true,
        products: false,
        orders: false,
        users: false,
        categories: true,
        reviews: false,
        analytics: true,
        settings: true
      };

      rebuildIndexes();
      renderSetupBanner();
      populateFilters();
      populateSettingsForm();
      renderOverview();
      renderCategories();
      renderAnalytics();
    } finally {
      if (showLoader) {
        setLoader(false);
      }
    }
  }

  function rebuildIndexes() {
    state.categoryMap = new Map(state.categories.map((item) => [String(item.id), item]));
    state.productMap = new Map(state.products.map((item) => [String(item.id), item]));
    state.profileMap = new Map(state.profiles.map((item) => [String(item.id), item]));
  }

  async function loadProductsPage() {
    const params = new URLSearchParams({
      page: String(state.productPage),
      pageSize: String(PAGE_SIZE),
      search: state.productFilters.search,
      category: state.productFilters.category,
      stock: state.productFilters.stock,
      sort: state.productFilters.sort
    });
    const payload = await apiRequest(`/api/admin/products?${params.toString()}`);
    state.products = Array.isArray(payload.items) ? payload.items : [];
    state.productPagination = payload.pagination || null;
    state.productPage = Number(state.productPagination?.page || state.productPage);
    state.sectionLoaded.products = true;
    rebuildIndexes();
    renderProducts();
  }

  async function loadOrdersPage() {
    const params = new URLSearchParams({
      page: String(state.orderPage),
      pageSize: String(PAGE_SIZE),
      search: state.orderFilters.search,
      status: state.orderFilters.status,
      from: state.orderFilters.from,
      to: state.orderFilters.to
    });
    const payload = await apiRequest(`/api/admin/orders?${params.toString()}`);
    state.orders = Array.isArray(payload.items) ? payload.items : [];
    state.orderPagination = payload.pagination || null;
    state.orderPage = Number(state.orderPagination?.page || state.orderPage);
    state.sectionLoaded.orders = true;
    renderOrders();
  }

  async function loadUsersPage() {
    const params = new URLSearchParams({
      page: String(state.userPage),
      pageSize: String(PAGE_SIZE),
      search: state.userSearch
    });
    const payload = await apiRequest(`/api/admin/users?${params.toString()}`);
    state.profiles = Array.isArray(payload.items) ? payload.items : [];
    state.userPagination = payload.pagination || null;
    state.userPage = Number(state.userPagination?.page || state.userPage);
    state.sectionLoaded.users = true;
    rebuildIndexes();
    renderUsers();
  }

  async function loadReviewsPage() {
    const params = new URLSearchParams({
      page: String(state.reviewPage),
      pageSize: String(PAGE_SIZE),
      search: state.reviewFilters.search,
      status: state.reviewFilters.status
    });
    const payload = await apiRequest(`/api/admin/reviews?${params.toString()}`);
    state.reviews = Array.isArray(payload.items) ? payload.items : [];
    state.reviewPagination = payload.pagination || null;
    state.reviewPage = Number(state.reviewPagination?.page || state.reviewPage);
    state.sectionLoaded.reviews = true;
    renderReviews();
  }

  async function loadCategoriesData() {
    const payload = await apiRequest('/api/admin/categories');
    state.categories = Array.isArray(payload.items) ? payload.items : [];
    state.sectionLoaded.categories = true;
    rebuildIndexes();
    populateFilters();
    renderCategories();
  }

  async function loadAnalyticsData() {
    const payload = await apiRequest('/api/admin/analytics');
    state.analytics = payload.analytics || state.analytics;
    state.sectionLoaded.analytics = true;
    renderAnalytics();
  }

  async function ensureSectionData(sectionId) {
    switch (sectionId) {
      case 'products':
        if (!state.sectionLoaded.products) {
          await loadProductsPage();
        }
        break;
      case 'orders':
        if (!state.sectionLoaded.orders) {
          await loadOrdersPage();
        }
        break;
      case 'users':
        if (!state.sectionLoaded.users) {
          await loadUsersPage();
        }
        break;
      case 'categories':
        if (!state.sectionLoaded.categories) {
          await loadCategoriesData();
        }
        break;
      case 'reviews':
        if (!state.sectionLoaded.reviews) {
          await loadReviewsPage();
        }
        break;
      case 'analytics':
        if (!state.sectionLoaded.analytics) {
          await loadAnalyticsData();
        }
        break;
      default:
        break;
    }
  }

  async function refreshAdminSection(sectionId = state.activeSection) {
    await loadAdminData();
    await ensureSectionData(sectionId);
  }

  function renderSetupBanner() {
    if (!state.schemaIssues.length) {
      dom.setupBanner.classList.add('hidden');
      dom.setupBanner.innerHTML = '';
      return;
    }

    dom.setupBanner.classList.remove('hidden');
    dom.setupBanner.innerHTML = `
      <strong>Admin schema setup is incomplete.</strong>
      Apply <code>supabase-account-setup.sql</code> in the Supabase SQL Editor, then promote your admin user with
      <code>update public.profiles set is_admin = true where email = 'admin@example.com';</code>.
      Missing resources: ${escapeHtml(state.schemaIssues.join(', '))}.
    `;
  }

  function populateFilters() {
    updateCategoryOptions();
    updateOrderStatusOptions();
  }

  function updateCategoryOptions() {
    const selected = state.productFilters.category;
    const options = ['<option value="">All categories</option>']
      .concat(state.categories.map((category) => (
        `<option value="${escapeHtml(String(category.id))}">${escapeHtml(category.name || 'Unnamed Category')}</option>`
      )));
    dom.productCategoryFilter.innerHTML = options.join('');
    dom.productCategoryFilter.value = selected;
  }

  function updateOrderStatusOptions() {
    const values = Array.from(new Set(ORDER_STATUS_OPTIONS.filter(Boolean)));
    const selected = state.orderFilters.status;
    const options = ['<option value="">All statuses</option>']
      .concat(values.sort((a, b) => a.localeCompare(b)).map((status) => (
        `<option value="${escapeHtml(status)}">${escapeHtml(status)}</option>`
      )));
    dom.orderStatusFilter.innerHTML = options.join('');
    dom.orderStatusFilter.value = selected;
  }

  function populateSettingsForm() {
    dom.settingStoreName.value = state.settings.store_name || DEFAULT_SETTINGS.store_name;
    dom.settingContactEmail.value = state.settings.contact_email || DEFAULT_SETTINGS.contact_email;
    dom.settingStoreCurrency.value = String(state.settings.store_currency || DEFAULT_SETTINGS.store_currency).toUpperCase();
    dom.settingLowStockThreshold.value = Number(state.settings.low_stock_threshold ?? DEFAULT_SETTINGS.low_stock_threshold);
    dom.settingMaintenanceMode.checked = Boolean(state.settings.maintenance_mode);
  }

  function renderOverview() {
    const metricsPayload = state.overview.metrics || {};
    const metrics = [
      { label: 'Total Products', value: Number(metricsPayload.totalProducts || 0), note: 'Live catalog records' },
      { label: 'Registered Users', value: Number(metricsPayload.registeredUsers || 0), note: 'Profiles stored in Supabase' },
      { label: 'All Orders', value: Number(metricsPayload.allOrders || 0), note: 'All-time order records' },
      { label: 'Total Revenue', value: formatCurrency(metricsPayload.totalRevenue || 0), note: 'Delivered or paid orders' },
      { label: 'Pending Orders', value: Number(metricsPayload.pendingOrders || 0), note: 'Open operational workload' },
      { label: 'Out of Stock', value: Number(metricsPayload.outOfStockProducts || 0), note: 'Products needing replenishment' }
    ];

    dom.overviewMetrics.innerHTML = metrics.map((metric) => `
      <article class="metric-card">
        <div class="metric-head">
          <div class="metric-label">${escapeHtml(metric.label)}</div>
          <span class="inline-badge pill-info">${escapeHtml(typeof metric.value === 'number' ? 'Live' : 'KES')}</span>
        </div>
        <div class="metric-value">${escapeHtml(String(metric.value))}</div>
        <div class="metric-note">${escapeHtml(metric.note)}</div>
      </article>
    `).join('');

    const recentOrders = Array.isArray(state.overview.recentOrders) ? state.overview.recentOrders : [];
    if (!recentOrders.length) {
      dom.recentOrdersBody.innerHTML = renderEmptyTableRow(5, 'No orders found yet.');
    } else {
      dom.recentOrdersBody.innerHTML = recentOrders.map((order) => {
        const customer = order.customer_summary || getCustomerSummary(order);
        return `
          <tr>
            <td>${escapeHtml(formatOrderRef(order))}</td>
            <td>
              <div class="row-title">${escapeHtml(customer.name)}</div>
              <div class="row-meta">${escapeHtml(customer.email)}</div>
            </td>
            <td>${escapeHtml(formatCurrency(order.total || 0))}</td>
            <td>${renderStatusPill(order.status)}</td>
            <td>${escapeHtml(formatDate(order.created_at))}</td>
          </tr>
        `;
      }).join('');
    }

    const lowStockProducts = Array.isArray(state.overview.lowStockProducts) ? state.overview.lowStockProducts : [];
    if (!lowStockProducts.length) {
      dom.lowStockList.innerHTML = '<div class="empty-state">No low stock alerts. Inventory is healthy right now.</div>';
      return;
    }

    dom.lowStockList.innerHTML = lowStockProducts
      .sort((a, b) => Number(a.stock_quantity || 0) - Number(b.stock_quantity || 0))
      .slice(0, 8)
      .map((product) => `
        <div class="stack-item">
          <div>
            <strong>${escapeHtml(product.name || 'Untitled Product')}</strong>
            <div class="stack-note">${escapeHtml(getCategoryName(product))}</div>
          </div>
          <span class="status-pill ${Number(product.stock_quantity || 0) <= 0 ? 'pill-danger' : 'pill-warning'}">
            ${escapeHtml(String(product.stock_quantity || 0))} left
          </span>
        </div>
      `).join('');
  }

  function renderProducts() {
    const pageItems = state.products;
    const pagination = state.productPagination || {
      page: state.productPage,
      pageSize: PAGE_SIZE,
      totalItems: pageItems.length,
      totalPages: pageItems.length ? 1 : 0
    };

    if (!pageItems.length) {
      dom.productsTableBody.innerHTML = renderProductEmptyState(Number(pagination.totalItems || 0));
    } else {
      dom.productsTableBody.innerHTML = pageItems.map((product) => `
        <tr>
          <td>${renderProductThumb(product)}</td>
          <td>
            <div class="row-title">${escapeHtml(product.name || 'Untitled Product')}</div>
            <div class="row-meta">${truncateText(product.description || 'No description saved yet.', 92)}</div>
          </td>
          <td>${escapeHtml(getCategoryName(product))}</td>
          <td>${renderProductPrice(product)}</td>
          <td>${escapeHtml(String(product.stock_quantity ?? 0))}</td>
          <td>${renderStatusPill(product.status)}</td>
          <td>
            <div class="row-actions">
              <button data-action="edit-product" data-id="${escapeHtml(String(product.id))}" type="button">Edit</button>
              <button data-action="delete-product" data-id="${escapeHtml(String(product.id))}" type="button">Delete</button>
            </div>
          </td>
        </tr>
      `).join('');
    }

    const startLabel = pagination.totalItems ? ((pagination.page - 1) * pagination.pageSize) + 1 : 0;
    const endLabel = pagination.totalItems ? Math.min(pagination.page * pagination.pageSize, pagination.totalItems) : 0;
    dom.productsPaginationMeta.textContent = `Showing ${startLabel}-${endLabel} of ${pagination.totalItems || 0} products`;
    dom.productsPagination.innerHTML = renderPagination(pagination, 'products');
  }

  function renderProductEmptyState(filteredCount) {
    const hasFilters = Boolean(
      state.productFilters.search
      || state.productFilters.category
      || state.productFilters.stock !== 'all'
    );

    if (!filteredCount && !hasFilters) {
      return `
        <tr>
          <td colspan="7">
            <div class="empty-state">
              <div>No live products have been added yet.</div>
              <div class="empty-state-actions">
                <button class="secondary-button" data-action="import-legacy-products" type="button">Import Starter Catalog</button>
                <button class="primary-button" data-action="create-product" type="button">Add First Product</button>
              </div>
            </div>
          </td>
        </tr>
      `;
    }

    if (!filteredCount && hasFilters) {
      return `
        <tr>
          <td colspan="7">
            <div class="empty-state">
              <div>No products match the current filters.</div>
              <div class="empty-state-actions">
                <button class="secondary-button" data-action="clear-product-filters" type="button">Clear Filters</button>
              </div>
            </div>
          </td>
        </tr>
      `;
    }

    return renderEmptyTableRow(7, 'No products are available right now.');
  }

  function resetProductFiltersToDefault() {
    state.productFilters = {
      search: '',
      category: '',
      stock: 'all',
      sort: 'newest'
    };
    state.productPage = 1;

    if (dom.productSearch) {
      dom.productSearch.value = '';
    }
    if (dom.productCategoryFilter) {
      dom.productCategoryFilter.value = '';
    }
    if (dom.productStockFilter) {
      dom.productStockFilter.value = 'all';
    }
    if (dom.productSort) {
      dom.productSort.value = 'newest';
    }
  }

  function renderOrders() {
    const pagination = state.orderPagination || {
      page: state.orderPage,
      pageSize: PAGE_SIZE,
      totalItems: state.orders.length,
      totalPages: state.orders.length ? 1 : 0
    };
    if (!state.orders.length) {
      dom.ordersTableBody.innerHTML = renderEmptyTableRow(8, 'No orders match the selected search and filters.');
    } else {
      dom.ordersTableBody.innerHTML = state.orders.map((order) => {
        const customer = order.customer_summary || getCustomerSummary(order);
        const itemCount = toArray(order.line_items).reduce((sum, item) => sum + Number(item.qty || 1), 0);
        return `
          <tr>
            <td>${escapeHtml(formatOrderRef(order))}</td>
            <td>
              <div class="row-title">${escapeHtml(customer.name)}</div>
              <div class="row-meta">${escapeHtml(customer.email)}</div>
            </td>
            <td>${escapeHtml(String(itemCount))}</td>
            <td>${escapeHtml(formatCurrency(order.total || 0))}</td>
            <td>${renderPaymentPill(order.payment_status)}</td>
            <td>${renderStatusPill(order.status)}</td>
            <td>${escapeHtml(formatDateTime(order.created_at))}</td>
            <td>
              <div class="row-actions">
                <button data-action="view-order" data-id="${escapeHtml(String(order.id))}" type="button">View</button>
                <button data-action="status-order" data-id="${escapeHtml(String(order.id))}" type="button">Update Status</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const startLabel = pagination.totalItems ? ((pagination.page - 1) * pagination.pageSize) + 1 : 0;
    const endLabel = pagination.totalItems ? Math.min(pagination.page * pagination.pageSize, pagination.totalItems) : 0;
    dom.ordersPaginationMeta.textContent = `Showing ${startLabel}-${endLabel} of ${pagination.totalItems || 0} orders`;
    dom.ordersPagination.innerHTML = renderPagination(pagination, 'orders');
  }

  function renderUsers() {
    const pagination = state.userPagination || {
      page: state.userPage,
      pageSize: PAGE_SIZE,
      totalItems: state.profiles.length,
      totalPages: state.profiles.length ? 1 : 0
    };
    if (!state.profiles.length) {
      dom.usersTableBody.innerHTML = renderEmptyTableRow(7, 'No users match the current search.');
    } else {
      dom.usersTableBody.innerHTML = state.profiles.map((profile) => {
        const isSelf = String(profile.id) === String(state.user?.id || '');
        return `
          <tr>
            <td>
              <div class="table-user">
                ${profile.avatar_url ? `<img class="table-avatar" src="${escapeAttribute(profile.avatar_url)}" alt="${escapeAttribute(getProfileName(profile))}">` : `<div class="table-avatar">${escapeHtml(getInitials(getProfileName(profile) || profile.email || 'User'))}</div>`}
                <div>
                  <div class="row-title">${escapeHtml(getProfileName(profile) || 'Unnamed User')}</div>
                  <div class="row-meta">${escapeHtml(profile.phone || 'No phone saved')}</div>
                </div>
              </div>
            </td>
            <td>${escapeHtml(profile.email || 'No email saved')}</td>
            <td>${escapeHtml(formatDate(profile.created_at))}</td>
            <td>${escapeHtml(String(profile.order_count || 0))}</td>
            <td>${renderBooleanPill(Boolean(profile.is_admin), 'Admin', 'User')}</td>
            <td>${renderBooleanPill(profile.is_active !== false, 'Active', 'Inactive', profile.is_active !== false ? 'pill-success' : 'pill-danger')}</td>
            <td>
              <div class="row-actions">
                <button data-action="view-user" data-id="${escapeHtml(String(profile.id))}" type="button">View</button>
                <button data-action="toggle-admin" data-id="${escapeHtml(String(profile.id))}" type="button" ${isSelf ? 'disabled' : ''}>${profile.is_admin ? 'Revoke Admin' : 'Make Admin'}</button>
                <button data-action="toggle-user-status" data-id="${escapeHtml(String(profile.id))}" type="button" ${isSelf ? 'disabled' : ''}>${profile.is_active === false ? 'Reactivate' : 'Deactivate'}</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const startLabel = pagination.totalItems ? ((pagination.page - 1) * pagination.pageSize) + 1 : 0;
    const endLabel = pagination.totalItems ? Math.min(pagination.page * pagination.pageSize, pagination.totalItems) : 0;
    dom.usersPaginationMeta.textContent = `Showing ${startLabel}-${endLabel} of ${pagination.totalItems || 0} users`;
    dom.usersPagination.innerHTML = renderPagination(pagination, 'users');
  }

  function renderCategories() {
    if (!state.categories.length) {
      dom.categoriesTableBody.innerHTML = renderEmptyTableRow(4, 'No categories found yet. Add the first one to start organizing products.');
      return;
    }

    dom.categoriesTableBody.innerHTML = state.categories.map((category) => {
      return `
        <tr>
          <td>
            <div class="row-title">${escapeHtml(category.name || 'Unnamed Category')}</div>
            <div class="row-meta">${category.image_url ? 'Image saved' : 'No image saved'}</div>
          </td>
          <td>${escapeHtml(category.slug || slugify(category.name || 'category'))}</td>
          <td>${escapeHtml(String(category.product_count || 0))}</td>
          <td>
            <div class="row-actions">
              <button data-action="edit-category" data-id="${escapeHtml(String(category.id))}" type="button">Edit</button>
              <button data-action="delete-category" data-id="${escapeHtml(String(category.id))}" type="button">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderReviews() {
    const pagination = state.reviewPagination || {
      page: state.reviewPage,
      pageSize: PAGE_SIZE,
      totalItems: state.reviews.length,
      totalPages: state.reviews.length ? 1 : 0
    };
    if (!state.reviews.length) {
      dom.reviewsTableBody.innerHTML = renderEmptyTableRow(6, 'No reviews match the current filter.');
    } else {
      dom.reviewsTableBody.innerHTML = state.reviews.map((review) => {
        const reviewerName = getProfileName(review.profiles) || 'Anonymous Reviewer';
        const productName = review.products?.name || `Product #${review.product_id}`;
        return `
          <tr>
            <td>${escapeHtml(productName)}</td>
            <td>
              <div class="row-title">${escapeHtml(reviewerName)}</div>
              <div class="row-meta">${escapeHtml(review.profiles?.email || 'No email saved')}</div>
            </td>
            <td><span class="rating-inline">${escapeHtml(renderStars(review.rating))}</span></td>
            <td>${truncateText(review.review_text || '', 140)}</td>
            <td>${escapeHtml(formatDate(review.created_at))}</td>
            <td>
              <div class="row-actions">
                <button data-action="toggle-review-approval" data-id="${escapeHtml(String(review.id))}" type="button">${review.is_approved ? 'Hide' : 'Approve'}</button>
                <button data-action="delete-review" data-id="${escapeHtml(String(review.id))}" type="button">Delete</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const startLabel = pagination.totalItems ? ((pagination.page - 1) * pagination.pageSize) + 1 : 0;
    const endLabel = pagination.totalItems ? Math.min(pagination.page * pagination.pageSize, pagination.totalItems) : 0;
    dom.reviewsPaginationMeta.textContent = `Showing ${startLabel}-${endLabel} of ${pagination.totalItems || 0} reviews`;
    dom.reviewsPagination.innerHTML = renderPagination(pagination, 'reviews');
  }

  function renderAnalytics() {
    renderSalesChart();
    renderTopProductsChart();
    renderOrderStatusChart();
    renderUsersChart();
  }

  function renderSalesChart() {
    const chartData = state.analytics.sales?.[state.salesRange] || { labels: [], values: [] };
    replaceChart('sales', dom.salesChart, 'line', {
      labels: chartData.labels,
      datasets: [{
        label: 'Revenue',
        data: chartData.values,
        borderColor: '#7dd3fc',
        backgroundColor: 'rgba(125, 211, 252, 0.18)',
        borderWidth: 3,
        fill: true,
        tension: 0.32,
        pointRadius: 3,
        pointHoverRadius: 5
      }]
    }, chartOptions());
  }

  function renderTopProductsChart() {
    const chartData = state.analytics.topProducts || { labels: [], values: [] };
    replaceChart('topProducts', dom.topProductsChart, 'bar', {
      labels: chartData.labels,
      datasets: [{
        label: 'Units Sold',
        data: chartData.values,
        backgroundColor: ['#0ea5e9', '#22c55e', '#f59e0b', '#8b5cf6', '#f97316'],
        borderRadius: 12,
        maxBarThickness: 42
      }]
    }, chartOptions({ indexAxis: 'y' }));
  }

  function renderOrderStatusChart() {
    const chartData = state.analytics.orderStatuses || { labels: [], values: [] };
    replaceChart('orderStatus', dom.orderStatusChart, 'doughnut', {
      labels: chartData.labels,
      datasets: [{
        data: chartData.values,
        backgroundColor: ['#38bdf8', '#fbbf24', '#34d399', '#fb7185', '#a78bfa', '#94a3b8'],
        borderWidth: 0
      }]
    }, chartOptions({ plugins: { legend: { position: 'bottom', labels: { color: '#c2cedf' } } } }));
  }

  function renderUsersChart() {
    const chartData = state.analytics.userRegistrations || { labels: [], values: [] };
    replaceChart('users', dom.usersChart, 'line', {
      labels: chartData.labels,
      datasets: [{
        label: 'New Users',
        data: chartData.values,
        borderColor: '#34d399',
        backgroundColor: 'rgba(52, 211, 153, 0.14)',
        borderWidth: 3,
        fill: true,
        tension: 0.28,
        pointRadius: 3,
        pointHoverRadius: 5
      }]
    }, chartOptions());
  }

  function replaceChart(key, canvas, type, data, options) {
    if (!canvas || typeof window.Chart === 'undefined') {
      return;
    }
    if (state.charts[key]) {
      state.charts[key].destroy();
    }

    state.charts[key] = new window.Chart(canvas, {
      type,
      data,
      options
    });
  }

  function chartOptions(extra = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: '#c2cedf',
            font: { family: 'Manrope' }
          }
        },
        tooltip: {
          backgroundColor: 'rgba(7, 11, 18, 0.92)',
          borderColor: 'rgba(148, 163, 184, 0.14)',
          borderWidth: 1,
          titleColor: '#ecf1f9',
          bodyColor: '#c2cedf'
        }
      },
      scales: {
        x: {
          ticks: { color: '#8ea0b8' },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        },
        y: {
          ticks: { color: '#8ea0b8' },
          grid: { color: 'rgba(148, 163, 184, 0.08)' }
        }
      },
      ...extra
    };
  }

  async function switchSection(sectionId) {
    state.activeSection = sectionId;
    dom.sections.forEach((section) => {
      section.classList.toggle('active', section.dataset.section === sectionId);
    });
    dom.navLinks.forEach((button) => {
      button.classList.toggle('active', button.dataset.sectionTarget === sectionId);
    });

    const meta = SECTION_META[sectionId] || SECTION_META.overview;
    dom.pageTitle.textContent = meta.title;
    dom.pageNote.textContent = meta.note;

    await ensureSectionData(sectionId);
  }

  function toggleSidebar(forceState) {
    const shouldOpen = typeof forceState === 'boolean' ? forceState : !document.body.classList.contains('sidebar-open');
    document.body.classList.toggle('sidebar-open', shouldOpen);
    dom.sidebarOverlay.hidden = !shouldOpen;
  }

  function setLoader(isActive, message) {
    dom.loader.classList.toggle('active', Boolean(isActive));
    if (message) {
      dom.loaderText.textContent = message;
    }
  }

  function showToast(message, tone = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${tone}`;
    toast.innerHTML = `
      <div>
        <strong>${escapeHtml(tone === 'error' ? 'Error' : tone === 'warning' ? 'Notice' : 'Success')}</strong>
        <p>${escapeHtml(message)}</p>
      </div>
    `;
    dom.toastStack.appendChild(toast);
    window.setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  function handleKeydown(event) {
    if (event.key === 'Escape' && !dom.modalBackdrop.classList.contains('hidden')) {
      closeModal();
    }
  }

  function handleActionClick(event) {
    const button = event.target.closest('[data-action], [data-page]');
    if (!button) {
      return;
    }

    if (button.dataset.page) {
      const nextPage = Number(button.dataset.page);
      switch (button.dataset.pageTarget) {
        case 'orders':
          state.orderPage = nextPage;
          loadOrdersPage().catch(handleAdminLoadError);
          break;
        case 'users':
          state.userPage = nextPage;
          loadUsersPage().catch(handleAdminLoadError);
          break;
        case 'reviews':
          state.reviewPage = nextPage;
          loadReviewsPage().catch(handleAdminLoadError);
          break;
        case 'products':
        default:
          state.productPage = nextPage;
          loadProductsPage().catch(handleAdminLoadError);
          break;
      }
      return;
    }

    const id = button.dataset.id || '';
    switch (button.dataset.action) {
      case 'clear-product-filters':
        resetProductFiltersToDefault();
        renderProducts();
        break;
      case 'import-legacy-products':
        importLegacyCatalog();
        break;
      case 'create-product':
        openProductModal(null);
        break;
      case 'edit-product':
        openProductModal(id);
        break;
      case 'delete-product':
        confirmDeleteProduct(id);
        break;
      case 'view-order':
      case 'status-order':
        openOrderModal(id).catch(handleAdminLoadError);
        break;
      case 'view-user':
        openUserModal(id).catch(handleAdminLoadError);
        break;
      case 'toggle-admin':
        toggleAdminForUser(id);
        break;
      case 'toggle-user-status':
        toggleUserStatus(id);
        break;
      case 'edit-category':
        openCategoryModal(id);
        break;
      case 'delete-category':
        confirmDeleteCategory(id);
        break;
      case 'toggle-review-approval':
        toggleReviewApproval(id);
        break;
      case 'delete-review':
        confirmDeleteReview(id);
        break;
      default:
        break;
    }
  }

  function getFilteredProducts() {
    const search = state.productFilters.search.toLowerCase();
    const category = state.productFilters.category;
    const stock = state.productFilters.stock;
    const items = state.products.filter((product) => {
      const matchesSearch = !search || `${product.name || ''} ${product.description || ''}`.toLowerCase().includes(search);
      const matchesCategory = !category || String(product.category_id || '') === String(category);
      const quantity = Number(product.stock_quantity || 0);
      const matchesStock = stock === 'all'
        ? true
        : stock === 'in'
          ? quantity > 0
          : quantity <= 0;
      return matchesSearch && matchesCategory && matchesStock;
    });

    items.sort((a, b) => {
      switch (state.productFilters.sort) {
        case 'name-asc':
          return String(a.name || '').localeCompare(String(b.name || ''));
        case 'name-desc':
          return String(b.name || '').localeCompare(String(a.name || ''));
        case 'price-asc':
          return Number(a.price || 0) - Number(b.price || 0);
        case 'price-desc':
          return Number(b.price || 0) - Number(a.price || 0);
        case 'stock-asc':
          return Number(a.stock_quantity || 0) - Number(b.stock_quantity || 0);
        case 'stock-desc':
          return Number(b.stock_quantity || 0) - Number(a.stock_quantity || 0);
        case 'newest':
        default:
          return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
    });

    return items;
  }

  function getFilteredOrders() {
    const search = state.orderFilters.search.toLowerCase();
    const status = state.orderFilters.status;
    const from = state.orderFilters.from ? new Date(`${state.orderFilters.from}T00:00:00`) : null;
    const to = state.orderFilters.to ? new Date(`${state.orderFilters.to}T23:59:59`) : null;

    return state.orders.filter((order) => {
      const customer = getCustomerSummary(order);
      const searchable = [
        formatOrderRef(order),
        order.id || '',
        customer.name,
        customer.email
      ].join(' ').toLowerCase();

      const createdAt = order.created_at ? new Date(order.created_at) : null;
      const matchesSearch = !search || searchable.includes(search);
      const matchesStatus = !status || String(order.status || '') === status;
      const matchesFrom = !from || (createdAt && createdAt >= from);
      const matchesTo = !to || (createdAt && createdAt <= to);

      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });
  }

  function getFilteredProfiles() {
    const search = state.userSearch.toLowerCase();
    return state.profiles.filter((profile) => {
      if (!search) {
        return true;
      }
      const haystack = [
        getProfileName(profile),
        profile.email || '',
        profile.phone || ''
      ].join(' ').toLowerCase();
      return haystack.includes(search);
    });
  }

  function getFilteredReviews() {
    const search = state.reviewFilters.search.toLowerCase();
    const status = state.reviewFilters.status;
    return state.reviews.filter((review) => {
      const reviewer = getProfileName(review.profiles);
      const productName = review.products?.name || '';
      const matchesSearch = !search || [
        reviewer,
        productName,
        review.review_text || ''
      ].join(' ').toLowerCase().includes(search);

      const matchesStatus = status === 'all'
        ? true
        : status === 'approved'
          ? review.is_approved === true
          : review.is_approved !== true;

      return matchesSearch && matchesStatus;
    });
  }

  function openModal(config) {
    state.modalType = config.type || null;
    if (Object.prototype.hasOwnProperty.call(config, 'state')) {
      state.modalState = config.state;
    }
    dom.modalEyebrow.textContent = config.eyebrow || 'Admin Action';
    dom.modalTitle.textContent = config.title || 'Details';
    dom.modalBody.innerHTML = config.content || '';
    dom.modalBackdrop.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeModal() {
    dom.modalBackdrop.classList.add('hidden');
    dom.modalBody.innerHTML = '';
    state.modalType = null;
    state.modalState = null;
    document.body.classList.remove('modal-open');
  }

  function openProductModal(productId) {
    const existing = productId ? state.productMap.get(String(productId)) : null;
    const suggestedStock = existing?.stock_quantity ?? getSuggestedStockLevel(state.products.length);
    const modalState = {
      currentImages: existing ? [...getProductImages(existing)] : [],
      pendingFiles: []
    };
    state.modalState = modalState;

    openModal({
      type: 'product',
      state: modalState,
      eyebrow: existing ? 'Update Catalog Item' : 'Create Product',
      title: existing ? 'Edit Product' : 'Add New Product',
      content: `
        <form id="product-modal-form">
          <div class="modal-form-grid">
            <label class="field">
              <span>Product Name</span>
              <input id="modal-product-name" type="text" value="${escapeAttribute(existing?.name || '')}" required>
            </label>
            <label class="field">
              <span>Category</span>
              <select id="modal-product-category">
                <option value="">Select category</option>
                ${state.categories.map((category) => `<option value="${escapeAttribute(String(category.id))}" ${String(existing?.category_id || '') === String(category.id) ? 'selected' : ''}>${escapeHtml(category.name || 'Unnamed Category')}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>Price</span>
              <input id="modal-product-price" type="number" min="0" step="0.01" value="${escapeAttribute(existing?.price ?? '')}" required>
            </label>
            <label class="field">
              <span>Discount Price</span>
              <input id="modal-product-discount-price" type="number" min="0" step="0.01" value="${escapeAttribute(existing?.discount_price ?? '')}">
            </label>
            <label class="field">
              <span>Stock Quantity</span>
              <input id="modal-product-stock" type="number" min="0" step="1" value="${escapeAttribute(suggestedStock)}" required>
            </label>
            <label class="field">
              <span>Status</span>
              <select id="modal-product-status">
                <option value="active" ${normalizeStatus(existing?.status) !== 'inactive' ? 'selected' : ''}>Active</option>
                <option value="inactive" ${normalizeStatus(existing?.status) === 'inactive' ? 'selected' : ''}>Inactive</option>
              </select>
            </label>
            <label class="field full">
              <span>Description</span>
              <textarea id="modal-product-description" required>${escapeHtml(existing?.description || '')}</textarea>
            </label>
            <label class="field full">
              <span>Product Images</span>
              <input id="modal-product-images" type="file" accept="image/*" multiple>
            </label>
            <div class="field full">
              <span>Saved Images</span>
              <div class="image-chip-row" id="modal-product-image-chips">${renderImageChips(state.modalState.currentImages)}</div>
            </div>
            <div class="field full">
              <span>Pending Uploads</span>
              <div class="upload-file-list" id="modal-product-file-list"><div class="helper-text">No new files selected.</div></div>
            </div>
          </div>
          <div class="modal-actions">
            <button class="secondary-button" id="cancel-product-modal" type="button">Cancel</button>
            <button class="primary-button" id="save-product-modal" type="submit">${existing ? 'Save Changes' : 'Create Product'}</button>
          </div>
        </form>
      `
    });

    const form = byId('product-modal-form');
    const fileInput = byId('modal-product-images');
    const fileList = byId('modal-product-file-list');
    const chipRow = byId('modal-product-image-chips');

    byId('cancel-product-modal').addEventListener('click', closeModal);

    chipRow.addEventListener('click', (event) => {
      const removeButton = event.target.closest('[data-remove-image-index]');
      if (!removeButton) {
        return;
      }
      const index = Number(removeButton.dataset.removeImageIndex);
      state.modalState.currentImages.splice(index, 1);
      chipRow.innerHTML = renderImageChips(state.modalState.currentImages);
    });

    fileInput.addEventListener('change', () => {
      state.modalState.pendingFiles = Array.from(fileInput.files || []);
      fileList.innerHTML = renderPendingFiles(state.modalState.pendingFiles);
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const saveButton = byId('save-product-modal');
      setButtonBusy(saveButton, true, existing ? 'Saving...' : 'Creating...');

      try {
        const payload = {
          name: byId('modal-product-name').value.trim(),
          description: byId('modal-product-description').value.trim(),
          price: Number(byId('modal-product-price').value),
          discount_price: parseNullableNumber(byId('modal-product-discount-price').value),
          stock_quantity: Number(byId('modal-product-stock').value),
          category_id: parseNullableNumber(byId('modal-product-category').value),
          status: byId('modal-product-status').value === 'inactive' ? 'inactive' : 'active'
        };

        if (!payload.name || !payload.description) {
          throw new Error('Name and description are required.');
        }

        if (payload.discount_price !== null && payload.discount_price > payload.price) {
          throw new Error('Discount price cannot be higher than the regular price.');
        }

        const uploadedUrls = await uploadImages(state.modalState.pendingFiles, 'products');
        payload.image_urls = [...state.modalState.currentImages, ...uploadedUrls];

        if (existing) {
          await apiRequest(`/api/admin/products/${encodeURIComponent(existing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showToast('Product updated successfully.');
        } else {
          await apiRequest('/api/admin/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showToast('Product created successfully.');
        }

        closeModal();
        resetProductFiltersToDefault();
        await refreshAdminSection('products');
        await switchSection('products');
      } catch (error) {
        console.error('Product save error:', error);
        showToast(error.message || 'Could not save the product.', 'error');
      } finally {
        setButtonBusy(saveButton, false, existing ? 'Save Changes' : 'Create Product');
      }
    });
  }

  function confirmDeleteProduct(productId) {
    const product = state.productMap.get(String(productId));
    if (!product) {
      return;
    }

    openConfirmModal({
      title: 'Delete Product',
      message: `Delete "${product.name}"? Historical order rows remain untouched, but this product will be removed from the live catalog.`,
      confirmLabel: 'Delete Product',
      tone: 'danger',
      onConfirm: async () => {
        await apiRequest(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'DELETE'
        });
        showToast('Product deleted successfully.');
        await refreshAdminSection('products');
      }
    });
  }

  async function importLegacyCatalog() {
    const button = dom.importLegacyProductsButton;
    setButtonBusy(button, true, 'Importing...');

    try {
      const payload = await apiRequest('/api/admin/import-legacy-products', {
        method: 'POST'
      });

      resetProductFiltersToDefault();
      await refreshAdminSection('products');
      await switchSection('products');
      showToast(
        payload.imported
          ? `Imported ${payload.imported} starter products with stock levels. ${payload.alreadyPresent} existing products were left unchanged.`
          : 'The starter catalog is already present. Existing products were left unchanged.',
        payload.imported ? 'success' : 'warning'
      );
    } catch (error) {
      console.error('Legacy catalog import error:', error);
      showToast(error.message || 'Could not import the starter catalog.', 'error');
    } finally {
      setButtonBusy(button, false, 'Import Starter Catalog');
    }
  }

  function openCategoryModal(categoryId) {
    const existing = categoryId ? state.categoryMap.get(String(categoryId)) : null;
    const modalState = {
      pendingFiles: [],
      currentImage: existing?.image_url || ''
    };
    state.modalState = modalState;

    openModal({
      type: 'category',
      state: modalState,
      eyebrow: existing ? 'Update Category' : 'Create Category',
      title: existing ? 'Edit Category' : 'Add Category',
      content: `
        <form id="category-modal-form">
          <div class="modal-form-grid">
            <label class="field full">
              <span>Category Name</span>
              <input id="modal-category-name" type="text" value="${escapeAttribute(existing?.name || '')}" required>
            </label>
            <label class="field full">
              <span>Image or Icon</span>
              <input id="modal-category-image" type="file" accept="image/*">
            </label>
            <div class="field full">
              <span>Saved Image</span>
              <div class="image-chip-row" id="modal-category-preview">
                ${state.modalState.currentImage ? renderImageChips([state.modalState.currentImage]) : '<div class="helper-text">No category image saved.</div>'}
              </div>
            </div>
          </div>
          <div class="modal-actions">
            <button class="secondary-button" id="cancel-category-modal" type="button">Cancel</button>
            <button class="primary-button" id="save-category-modal" type="submit">${existing ? 'Save Changes' : 'Create Category'}</button>
          </div>
        </form>
      `
    });

    byId('cancel-category-modal').addEventListener('click', closeModal);
    const fileInput = byId('modal-category-image');
    const preview = byId('modal-category-preview');

    preview.addEventListener('click', (event) => {
      const removeButton = event.target.closest('[data-remove-image-index]');
      if (!removeButton) {
        return;
      }
      state.modalState.currentImage = '';
      preview.innerHTML = '<div class="helper-text">No category image saved.</div>';
    });

    fileInput.addEventListener('change', async () => {
      const files = Array.from(fileInput.files || []);
      state.modalState.pendingFiles = files;
      preview.innerHTML = files.length
        ? `<div class="upload-file-list">${files.map((file) => `<div class="upload-file-item"><span>${escapeHtml(file.name)}</span><span>${escapeHtml(formatFileSize(file.size))}</span></div>`).join('')}</div>`
        : (state.modalState.currentImage ? renderImageChips([state.modalState.currentImage]) : '<div class="helper-text">No category image saved.</div>');
    });

    byId('category-modal-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const saveButton = byId('save-category-modal');
      setButtonBusy(saveButton, true, existing ? 'Saving...' : 'Creating...');

      try {
        const name = byId('modal-category-name').value.trim();
        if (!name) {
          throw new Error('Category name is required.');
        }

        let imageUrl = state.modalState.currentImage || null;
        const uploaded = await uploadImages(state.modalState.pendingFiles, 'categories');
        if (uploaded.length) {
          imageUrl = uploaded[0];
        }

        const payload = {
          name,
          slug: slugify(name),
          image_url: imageUrl
        };

        if (existing) {
          await apiRequest(`/api/admin/categories/${encodeURIComponent(existing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showToast('Category updated successfully.');
        } else {
          await apiRequest('/api/admin/categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showToast('Category created successfully.');
        }

        closeModal();
        await refreshAdminSection('categories');
      } catch (error) {
        console.error('Category save error:', error);
        showToast(error.message || 'Could not save the category.', 'error');
      } finally {
        setButtonBusy(saveButton, false, existing ? 'Save Changes' : 'Create Category');
      }
    });
  }

  function confirmDeleteCategory(categoryId) {
    const category = state.categoryMap.get(String(categoryId));
    if (!category) {
      return;
    }

    const productCount = Number(category.product_count || 0);
    openConfirmModal({
      title: 'Delete Category',
      message: productCount
        ? `Delete "${category.name}"? ${productCount} products are still assigned to it. Those products will become uncategorized.`
        : `Delete "${category.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Category',
      tone: 'danger',
      onConfirm: async () => {
        await apiRequest(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
          method: 'DELETE'
        });
        showToast('Category deleted successfully.');
        await refreshAdminSection('categories');
      }
    });
  }

  async function openOrderModal(orderId) {
    const payload = await apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}`);
    const order = payload.item;
    if (!order) {
      throw new Error('Order details could not be loaded.');
    }

    const customer = order.customer_summary || getCustomerSummary(order);
    const items = toArray(order.line_items);
    const statusOptions = Array.from(new Set([...ORDER_STATUS_OPTIONS, ...state.orders.map((item) => item.status).filter(Boolean)]));

    openModal({
      type: 'order',
      eyebrow: 'Order Details',
      title: formatOrderRef(order),
      content: `
        <div class="detail-grid">
          <section class="modal-detail-card">
            <h3>Customer Details</h3>
            <div class="modal-detail-row"><span>Name</span><strong>${escapeHtml(customer.name)}</strong></div>
            <div class="modal-detail-row"><span>Email</span><strong>${escapeHtml(customer.email)}</strong></div>
            <div class="modal-detail-row"><span>Phone</span><strong>${escapeHtml(customer.phone)}</strong></div>
            <div class="modal-detail-row"><span>Address</span><strong>${escapeHtml(customer.address)}</strong></div>
            <div class="modal-detail-row"><span>Town</span><strong>${escapeHtml(customer.town)}</strong></div>
          </section>

          <section class="modal-detail-card">
            <h3>Order Summary</h3>
            <div class="modal-detail-row"><span>Payment</span><strong>${renderPaymentPill(order.payment_status)}</strong></div>
            <div class="modal-detail-row"><span>Status</span><strong>${renderStatusPill(order.status)}</strong></div>
            <div class="modal-detail-row"><span>Placed</span><strong>${escapeHtml(formatDateTime(order.created_at))}</strong></div>
            <div class="modal-detail-row"><span>Payment Method</span><strong>${escapeHtml(String(order.payment_method || 'N/A').toUpperCase())}</strong></div>
            <div class="modal-detail-row"><span>Reference</span><strong>${escapeHtml(order.payment_reference || 'Not captured')}</strong></div>
          </section>
        </div>

        <section class="modal-detail-card">
          <h3>Ordered Items</h3>
          <div class="order-item-table">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>Line Total</th>
                </tr>
              </thead>
              <tbody>
                ${items.length ? items.map((item) => `
                  <tr>
                    <td>
                      <div class="row-title">${escapeHtml(item.name || 'Product')}</div>
                      <div class="row-meta">${escapeHtml(item.variant || 'Standard')}</div>
                    </td>
                    <td>${escapeHtml(String(item.qty || 1))}</td>
                    <td>${escapeHtml(formatCurrency(item.price || 0))}</td>
                    <td>${escapeHtml(formatCurrency((item.price || 0) * (item.qty || 1)))}</td>
                  </tr>
                `).join('') : `<tr><td colspan="4"><div class="empty-state">No order items were saved for this order.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </section>

        <section class="modal-detail-card">
          <h3>Total Breakdown</h3>
          <div class="summary-line"><span>Subtotal</span><strong>${escapeHtml(formatCurrency(order.subtotal || 0))}</strong></div>
          <div class="summary-line"><span>VAT</span><strong>${escapeHtml(formatCurrency(order.vat || 0))}</strong></div>
          <div class="summary-line"><span>Delivery Fee</span><strong>${escapeHtml(formatCurrency(order.delivery_fee || 0))}</strong></div>
          <div class="summary-line"><span>Total</span><strong>${escapeHtml(formatCurrency(order.total || 0))}</strong></div>
        </section>

        <form id="order-status-form">
          <div class="modal-form-grid">
            <label class="field full">
              <span>Update Order Status</span>
              <select id="modal-order-status">
                ${statusOptions.map((status) => `<option value="${escapeAttribute(status)}" ${String(order.status || '') === String(status) ? 'selected' : ''}>${escapeHtml(status)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="modal-actions">
            <button class="secondary-button" type="button" id="cancel-order-modal">Close</button>
            <button class="primary-button" type="submit" id="save-order-status">Save Status</button>
          </div>
        </form>
      `
    });

    byId('cancel-order-modal').addEventListener('click', closeModal);
    byId('order-status-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = byId('save-order-status');
      setButtonBusy(button, true, 'Saving...');
      try {
        const nextStatus = byId('modal-order-status').value;
        await apiRequest(`/api/admin/orders/${encodeURIComponent(order.id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus })
        });
        showToast('Order status updated successfully.');
        closeModal();
        await refreshAdminSection('orders');
      } catch (error) {
        console.error('Order update error:', error);
        showToast(error.message || 'Could not update the order status.', 'error');
      } finally {
        setButtonBusy(button, false, 'Save Status');
      }
    });
  }

  async function openUserModal(profileId) {
    const payload = await apiRequest(`/api/admin/users/${encodeURIComponent(profileId)}`);
    const profile = payload.profile;
    const stats = payload.stats || { count: 0, totalSpent: 0, orders: [] };
    const orderHistory = [...(stats.orders || [])].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

    openModal({
      type: 'user',
      eyebrow: 'User Details',
      title: getProfileName(profile) || 'User Profile',
      content: `
        <div class="summary-grid">
          <div class="summary-card">
            <strong>Email</strong>
            <div>${escapeHtml(profile.email || 'No email saved')}</div>
          </div>
          <div class="summary-card">
            <strong>Phone</strong>
            <div>${escapeHtml(profile.phone || 'No phone saved')}</div>
          </div>
          <div class="summary-card">
            <strong>Registered</strong>
            <div>${escapeHtml(formatDateTime(profile.created_at))}</div>
          </div>
          <div class="summary-card">
            <strong>Account Status</strong>
            <div>${profile.is_active === false ? 'Inactive' : 'Active'} · ${profile.is_admin ? 'Admin' : 'Customer'}</div>
          </div>
          <div class="summary-card">
            <strong>Total Orders</strong>
            <div>${escapeHtml(String(stats.count || 0))}</div>
          </div>
          <div class="summary-card">
            <strong>Total Spent</strong>
            <div>${escapeHtml(formatCurrency(stats.totalSpent || 0))}</div>
          </div>
        </div>

        <section class="modal-detail-card">
          <h3>Order History</h3>
          <div class="order-item-table">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th>Total</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                ${orderHistory.length ? orderHistory.map((order) => `
                  <tr>
                    <td>${escapeHtml(formatOrderRef(order))}</td>
                    <td>${renderStatusPill(order.status)}</td>
                    <td>${renderPaymentPill(order.payment_status)}</td>
                    <td>${escapeHtml(formatCurrency(order.total || 0))}</td>
                    <td>${escapeHtml(formatDate(order.created_at))}</td>
                  </tr>
                `).join('') : `<tr><td colspan="5"><div class="empty-state">This user has not placed any orders yet.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </section>

        <div class="modal-actions">
          <button class="secondary-button" id="close-user-modal" type="button">Close</button>
        </div>
      `
    });

    byId('close-user-modal').addEventListener('click', closeModal);
  }

  async function toggleAdminForUser(profileId) {
    const profile = state.profileMap.get(String(profileId));
    if (!profile) {
      return;
    }
    openConfirmModal({
      title: profile.is_admin ? 'Revoke Admin Access' : 'Grant Admin Access',
      message: profile.is_admin
        ? `Remove admin privileges from ${getProfileName(profile) || profile.email}?`
        : `Grant admin privileges to ${getProfileName(profile) || profile.email}?`,
      confirmLabel: profile.is_admin ? 'Revoke Admin' : 'Grant Admin',
      onConfirm: async () => {
        await apiRequest(`/api/admin/users/${encodeURIComponent(profile.id)}/admin`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_admin: !profile.is_admin })
        });
        showToast(`Admin access ${profile.is_admin ? 'revoked' : 'granted'} successfully.`);
        await refreshAdminSection('users');
      }
    });
  }

  async function toggleUserStatus(profileId) {
    const profile = state.profileMap.get(String(profileId));
    if (!profile) {
      return;
    }
    const nextActive = profile.is_active === false;
    openConfirmModal({
      title: nextActive ? 'Reactivate User' : 'Deactivate User',
      message: nextActive
        ? `Reactivate ${getProfileName(profile) || profile.email}?`
        : `Deactivate ${getProfileName(profile) || profile.email}? They will be signed out on their next page load.`,
      confirmLabel: nextActive ? 'Reactivate' : 'Deactivate',
      onConfirm: async () => {
        await apiRequest(`/api/admin/users/${encodeURIComponent(profile.id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_active: nextActive })
        });
        showToast(`User account ${nextActive ? 'reactivated' : 'deactivated'} successfully.`);
        await refreshAdminSection('users');
      }
    });
  }

  async function toggleReviewApproval(reviewId) {
    const review = state.reviews.find((item) => String(item.id) === String(reviewId));
    if (!review) {
      return;
    }
    try {
      await apiRequest(`/api/admin/reviews/${encodeURIComponent(review.id)}/approval`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_approved: !review.is_approved })
      });
      showToast(`Review ${review.is_approved ? 'hidden' : 'approved'} successfully.`);
      await refreshAdminSection('reviews');
    } catch (error) {
      console.error('Review moderation error:', error);
      showToast(error.message || 'Could not update the review moderation state.', 'error');
    }
  }

  function confirmDeleteReview(reviewId) {
    const review = state.reviews.find((item) => String(item.id) === String(reviewId));
    if (!review) {
      return;
    }
    openConfirmModal({
      title: 'Delete Review',
      message: `Delete this ${review.rating}-star review? This action cannot be undone.`,
      confirmLabel: 'Delete Review',
      tone: 'danger',
      onConfirm: async () => {
        await apiRequest(`/api/admin/reviews/${encodeURIComponent(review.id)}`, {
          method: 'DELETE'
        });
        showToast('Review deleted successfully.');
        await refreshAdminSection('reviews');
      }
    });
  }

  function openConfirmModal(config) {
    openModal({
      type: 'confirm',
      eyebrow: config.tone === 'danger' ? 'Please Confirm' : 'Confirm Action',
      title: config.title,
      content: `
        <div class="modal-copy">${escapeHtml(config.message)}</div>
        <div class="modal-actions">
          <button class="secondary-button" id="cancel-confirm-modal" type="button">Cancel</button>
          <button class="primary-button" id="confirm-modal-button" type="button">${escapeHtml(config.confirmLabel || 'Confirm')}</button>
        </div>
      `
    });

    byId('cancel-confirm-modal').addEventListener('click', closeModal);
    byId('confirm-modal-button').addEventListener('click', async () => {
      const button = byId('confirm-modal-button');
      setButtonBusy(button, true, 'Working...');
      try {
        await config.onConfirm();
        closeModal();
      } catch (error) {
        console.error('Confirmation action error:', error);
        showToast(error.message || 'Action failed.', 'error');
        setButtonBusy(button, false, config.confirmLabel || 'Confirm');
      }
    });
  }

  async function handleSettingsSubmit(event) {
    event.preventDefault();
    const button = byId('save-settings-button');
    setButtonBusy(button, true, 'Saving...');

    try {
      const payload = {
        id: 1,
        store_name: dom.settingStoreName.value.trim(),
        contact_email: dom.settingContactEmail.value.trim(),
        store_currency: dom.settingStoreCurrency.value.trim().toUpperCase(),
        low_stock_threshold: Number(dom.settingLowStockThreshold.value),
        maintenance_mode: Boolean(dom.settingMaintenanceMode.checked)
      };

      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      showToast('Store settings saved successfully.');
      await refreshAdminSection('settings');
    } catch (error) {
      console.error('Settings save error:', error);
      showToast(error.message || 'Could not save the store settings.', 'error');
    } finally {
      setButtonBusy(button, false, 'Save Settings');
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    const newPassword = byId('new-password').value;
    const confirmPassword = byId('confirm-password').value;
    const button = byId('change-password-button');

    if (newPassword !== confirmPassword) {
      showToast('Password confirmation does not match.', 'error');
      return;
    }

    if (newPassword.length < 8) {
      showToast('Password must be at least 8 characters long.', 'error');
      return;
    }

    setButtonBusy(button, true, 'Updating...');

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        throw error;
      }
      dom.passwordForm.reset();
      showToast('Admin password updated successfully.');
    } catch (error) {
      console.error('Password update error:', error);
      showToast(error.message || 'Could not update the password. You may need to sign in again.', 'error');
    } finally {
      setButtonBusy(button, false, 'Change Password');
    }
  }

  async function uploadImages(files, prefix) {
    if (!files || !files.length) {
      return [];
    }

    const uploads = [];
    for (const file of files) {
      const extension = getFileExtension(file.name);
      const filename = slugify(file.name.replace(/\.[^.]+$/, '')) || 'file';
      const path = `${prefix}/${state.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${filename}.${extension}`;
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
        cacheControl: '3600',
        upsert: false
      });
      if (error) {
        throw error;
      }
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
      uploads.push(data.publicUrl);
    }
    return uploads;
  }

  async function ensureLegacyCategories() {
    return new Map(
      state.categories.map((category) => [String(category.slug || ''), category.id])
    );
  }

  function getSuggestedStockLevel(index) {
    return 8 + ((Number(index || 0) * 7) % 21);
  }

  function aggregateSales(granularity) {
    const buckets = new Map();
    state.orders
      .filter((order) => isCompletedOrder(order))
      .forEach((order) => {
        const key = getPeriodKey(order.created_at, granularity);
        buckets.set(key, (buckets.get(key) || 0) + Number(order.total || 0));
      });

    const keys = Array.from(buckets.keys()).sort();
    return {
      labels: keys.map((key) => formatPeriodLabel(key, granularity)),
      values: keys.map((key) => Number(buckets.get(key).toFixed(2)))
    };
  }

  function aggregateTopProducts() {
    const quantities = new Map();
    state.orders
      .filter((order) => !isCancelledOrder(order))
      .forEach((order) => {
        getOrderItems(order).forEach((item) => {
          const name = item.name || `Product #${item.product_id || 'Unknown'}`;
          quantities.set(name, (quantities.get(name) || 0) + Number(item.qty || 1));
        });
      });

    const sorted = Array.from(quantities.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      labels: sorted.map(([name]) => truncateText(name, 24, true)),
      values: sorted.map(([, value]) => value)
    };
  }

  function aggregateOrderStatuses() {
    const counts = new Map();
    state.orders.forEach((order) => {
      const label = order.status || 'Unknown';
      counts.set(label, (counts.get(label) || 0) + 1);
    });

    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    return {
      labels: sorted.map(([label]) => label),
      values: sorted.map(([, value]) => value)
    };
  }

  function aggregateUserRegistrations() {
    const buckets = new Map();
    state.profiles.forEach((profile) => {
      const key = getPeriodKey(profile.created_at, 'week');
      buckets.set(key, (buckets.get(key) || 0) + 1);
    });

    const keys = Array.from(buckets.keys()).sort();
    return {
      labels: keys.map((key) => formatPeriodLabel(key, 'week')),
      values: keys.map((key) => buckets.get(key))
    };
  }

  function getOrderItems(order) {
    if (Array.isArray(order.line_items) && order.line_items.length) {
      return order.line_items.map((item) => ({
        name: item.name || `Product #${item.id || item.product_id || 'Unknown'}`,
        qty: Number(item.qty || item.quantity || 1),
        price: Number(item.price || item.unit_price || 0),
        variant: item.variant || item.variant_selected || 'Standard',
        product_id: item.id || item.product_id || null
      }));
    }

    if (Array.isArray(order.items) && order.items.length) {
      return order.items.map((item) => ({
        name: item.name || `Product #${item.id || item.product_id || 'Unknown'}`,
        qty: Number(item.qty || item.quantity || 1),
        price: Number(item.price || item.unit_price || 0),
        variant: item.variant || item.variant_selected || 'Standard',
        product_id: item.id || item.product_id || null
      }));
    }

    return [];
  }

  function getCustomerSummary(order) {
    if (order.customer_summary) {
      return order.customer_summary;
    }
    const profile = order.customer_profile || state.profileMap.get(String(order.user_id || ''));
    const delivery = toObject(order.delivery_details);
    const name = getProfileName(profile)
      || [delivery.first_name, delivery.last_name].filter(Boolean).join(' ').trim()
      || 'Unknown Customer';
    return {
      name,
      email: profile?.email || delivery.email || 'No email saved',
      phone: profile?.phone || delivery.phone || 'No phone saved',
      address: delivery.address || 'No address saved',
      town: delivery.town || 'No town saved'
    };
  }

  function getProfileName(profile) {
    if (!profile) {
      return '';
    }
    const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();
    return fullName || '';
  }

  function getCategoryName(product) {
    const relation = normalizeRelation(product.categories);
    if (relation?.name) {
      return relation.name;
    }
    const direct = state.categoryMap.get(String(product.category_id || ''));
    return direct?.name || 'Uncategorized';
  }

  function getProductNameFromId(productId) {
    const product = state.productMap.get(String(productId || ''));
    return product?.name || `Product #${productId || 'Unknown'}`;
  }

  function getProductImages(product) {
    return toArray(product?.image_urls).filter(Boolean);
  }

  function renderProductThumb(product) {
    const image = getProductImages(product)[0];
    if (image) {
      return `<img class="thumb-image" src="${escapeAttribute(image)}" alt="${escapeAttribute(product.name || 'Product image')}">`;
    }
    return '<div class="thumb-fallback">IMG</div>';
  }

  function renderProductPrice(product) {
    const price = formatCurrency(product.price || 0);
    if (product.discount_price) {
      return `
        <div class="row-title">${escapeHtml(formatCurrency(product.discount_price))}</div>
        <div class="row-meta"><s>${escapeHtml(price)}</s></div>
      `;
    }
    return `<div class="row-title">${escapeHtml(price)}</div>`;
  }

  function renderPagination(pagination, target) {
    const totalPages = Number(pagination?.totalPages || 0);
    const currentPage = Number(pagination?.page || 1);

    if (totalPages <= 1) {
      return '';
    }
    const buttons = [];
    buttons.push(`<button data-page="${Math.max(1, currentPage - 1)}" data-page-target="${escapeAttribute(target)}" type="button" ${currentPage === 1 ? 'disabled' : ''}>Prev</button>`);
    for (let page = 1; page <= totalPages; page += 1) {
      buttons.push(`<button data-page="${page}" data-page-target="${escapeAttribute(target)}" type="button" class="${page === currentPage ? 'active' : ''}">${page}</button>`);
    }
    buttons.push(`<button data-page="${Math.min(totalPages, currentPage + 1)}" data-page-target="${escapeAttribute(target)}" type="button" ${currentPage === totalPages ? 'disabled' : ''}>Next</button>`);
    return buttons.join('');
  }

  function renderStatusPill(status) {
    const normalized = normalizeStatus(status);
    let className = 'pill-neutral';
    if (normalized === 'delivered' || normalized === 'confirmed') {
      className = 'pill-success';
    } else if (normalized === 'cancelled' || normalized === 'payment failed') {
      className = 'pill-danger';
    } else if (normalized === 'awaiting payment' || normalized === 'pending' || normalized === 'pending confirmation') {
      className = 'pill-warning';
    } else if (normalized === 'processing' || normalized === 'shipped' || normalized === 'in transit' || normalized === 'active') {
      className = 'pill-info';
    } else if (normalized === 'inactive') {
      className = 'pill-neutral';
    }
    return `<span class="status-pill ${className}">${escapeHtml(String(status || 'Unknown'))}</span>`;
  }

  function renderPaymentPill(status) {
    const normalized = normalizeStatus(status);
    let className = 'pill-neutral';
    if (normalized === 'paid') {
      className = 'pill-success';
    } else if (normalized === 'cancelled' || normalized === 'failed' || normalized === 'timeout') {
      className = 'pill-danger';
    } else if (normalized.includes('pending') || normalized === 'stk_sent' || normalized === 'querying') {
      className = 'pill-warning';
    } else {
      className = 'pill-info';
    }
    return `<span class="payment-pill ${className}">${escapeHtml(String(status || 'Unknown'))}</span>`;
  }

  function renderBooleanPill(value, yesLabel, noLabel, trueClass = 'pill-success') {
    return `<span class="status-pill ${value ? trueClass : 'pill-neutral'}">${escapeHtml(value ? yesLabel : noLabel)}</span>`;
  }

  function renderEmptyTableRow(colspan, message) {
    return `<tr><td colspan="${colspan}"><div class="empty-state">${escapeHtml(message)}</div></td></tr>`;
  }

  function renderStars(value) {
    const rating = Math.max(1, Math.min(5, Number(value || 0)));
    return '★'.repeat(Math.round(rating)).padEnd(5, '☆');
  }

  function renderImageChips(urls) {
    if (!urls.length) {
      return '<div class="helper-text">No images saved yet.</div>';
    }
    return urls.map((url, index) => `
      <div class="image-chip">
        <img src="${escapeAttribute(url)}" alt="Saved image ${index + 1}">
        <button data-remove-image-index="${index}" type="button" aria-label="Remove image">×</button>
      </div>
    `).join('');
  }

  function renderPendingFiles(files) {
    if (!files.length) {
      return '<div class="helper-text">No new files selected.</div>';
    }
    return files.map((file) => `
      <div class="upload-file-item">
        <span>${escapeHtml(file.name)}</span>
        <span>${escapeHtml(formatFileSize(file.size))}</span>
      </div>
    `).join('');
  }

  function isCompletedOrder(order) {
    const status = normalizeStatus(order.status);
    const payment = normalizeStatus(order.payment_status);
    if (isCancelledOrder(order)) {
      return false;
    }
    return status === 'delivered' || payment === 'paid';
  }

  function isPendingOrder(order) {
    return !isCompletedOrder(order) && !isCancelledOrder(order);
  }

  function isCancelledOrder(order) {
    const status = normalizeStatus(order.status);
    const payment = normalizeStatus(order.payment_status);
    return status === 'cancelled'
      || status === 'payment failed'
      || payment === 'cancelled'
      || payment === 'failed'
      || payment === 'timeout';
  }

  function normalizeStatus(value) {
    return String(value || '').trim().toLowerCase();
  }

  function formatCurrency(value) {
    const currency = String(state.settings.store_currency || DEFAULT_SETTINGS.store_currency || 'KES').toUpperCase();
    try {
      return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }).format(Number(value || 0));
    } catch (error) {
      return `${currency} ${Number(value || 0).toLocaleString()}`;
    }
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

  function formatDateTime(value) {
    if (!value) {
      return 'N/A';
    }
    return new Intl.DateTimeFormat('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date(value));
  }

  function formatOrderRef(order) {
    if (order.order_ref) {
      return order.order_ref;
    }
    const id = String(order.id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
    return id ? `JNG-${id}` : 'Order';
  }

  function getInitials(value) {
    const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return 'AD';
    }
    return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
  }

  function truncateText(value, maxLength, stripHtmlOnly) {
    const source = String(value || '');
    const clipped = source.length <= maxLength
      ? source
      : `${source.slice(0, maxLength - 1)}…`;

    if (stripHtmlOnly) {
      return clipped;
    }

    return escapeHtml(clipped);
  }

  function getPeriodKey(value, granularity) {
    const date = new Date(value || Date.now());
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    if (granularity === 'month') {
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    }

    if (granularity === 'week') {
      const weekStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
      const day = weekStart.getUTCDay() || 7;
      weekStart.setUTCDate(weekStart.getUTCDate() - day + 1);
      return weekStart.toISOString().slice(0, 10);
    }

    return date.toISOString().slice(0, 10);
  }

  function formatPeriodLabel(key, granularity) {
    if (!key) {
      return 'N/A';
    }

    if (granularity === 'month') {
      const [year, month] = key.split('-');
      return new Intl.DateTimeFormat('en-KE', { month: 'short', year: 'numeric' }).format(new Date(`${year}-${month}-01T00:00:00Z`));
    }

    if (granularity === 'week') {
      const start = new Date(`${key}T00:00:00Z`);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      return `${new Intl.DateTimeFormat('en-KE', { month: 'short', day: 'numeric' }).format(start)} - ${new Intl.DateTimeFormat('en-KE', { month: 'short', day: 'numeric' }).format(end)}`;
    }

    return formatDate(`${key}T00:00:00Z`);
  }

  function parseNullableNumber(value) {
    if (value === '' || value === null || value === undefined) {
      return null;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function setButtonBusy(button, isBusy, busyLabel) {
    if (!button) {
      return;
    }
    if (isBusy) {
      button.dataset.originalLabel = button.textContent;
      button.disabled = true;
      button.textContent = busyLabel;
    } else {
      button.disabled = false;
      button.textContent = button.dataset.originalLabel || button.textContent;
      delete button.dataset.originalLabel;
    }
  }

  function isMissingSchemaError(error) {
    return error?.code === 'PGRST205'
      || /schema cache/i.test(String(error?.message || ''))
      || /could not find the table/i.test(String(error?.message || ''));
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

  function toObject(value) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value;
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch (error) {
        return {};
      }
    }
    return {};
  }

  function slugify(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function normalizeCatalogName(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function getFileExtension(name) {
    const cleaned = String(name || '').trim();
    const extension = cleaned.includes('.') ? cleaned.split('.').pop() : 'jpg';
    return String(extension || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  }

  function formatFileSize(bytes) {
    const size = Number(bytes || 0);
    if (size >= 1024 * 1024) {
      return `${(size / (1024 * 1024)).toFixed(1)} MB`;
    }
    if (size >= 1024) {
      return `${Math.round(size / 1024)} KB`;
    }
    return `${size} B`;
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
