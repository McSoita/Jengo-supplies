(function () {
  const THEME_STORAGE_KEY = 'jengo_account_theme';
  const SECTION_META = {
    profile: {
      title: 'My Profile'
    },
    orders: {
      title: 'Order History'
    },
    addresses: {
      title: 'Saved Addresses'
    }
  };

  const state = {
    activeTab: 'profile',
    theme: 'light',
    user: null,
    profile: null,
    displayName: 'User',
    preferredEmail: '',
    orders: [],
    addresses: []
  };

  const dom = {};

  function buildApiUrl(path) {
    return window.JengoSupabase?.buildApiUrl ? window.JengoSupabase.buildApiUrl(path) : path;
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function qsa(selector) {
    return Array.from(document.querySelectorAll(selector));
  }

  function cacheDom() {
    dom.guestPanel = byId('account-guest');
    dom.dashboard = byId('account-dashboard');
    dom.sidebarName = byId('sidebar-name');
    dom.sidebarEmail = byId('sidebar-email');
    dom.toolbarTitle = byId('account-toolbar-title');
    dom.toolbarNote = byId('account-toolbar-note');
    dom.themeToggle = byId('theme-toggle');
    dom.themeToggleLabel = byId('theme-toggle-label');
    dom.saveButton = byId('save-profile-btn');
    dom.logoutButton = byId('logout-btn');
    dom.ordersContainer = byId('orders-container');
    dom.addressesContainer = byId('addresses-container');
    dom.overview = byId('account-overview');
    dom.profileFirst = byId('prof-first');
    dom.profileLast = byId('prof-last');
    dom.profileEmail = byId('prof-email');
    dom.profilePhone = byId('prof-phone');
    dom.guestSignIn = byId('guest-signin-btn');
    dom.guestRegister = byId('guest-register-btn');
    dom.tabButtons = qsa('[data-account-tab]');
    dom.tabSections = qsa('.tab-section');
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseJsonObject(value, fallback = {}) {
    if (!value) {
      return fallback;
    }

    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch (error) {
        return fallback;
      }
    }

    return value;
  }

  function buildOrderRef(order) {
    if (order.order_ref) {
      return order.order_ref;
    }

    return order.id ? `JNG-${String(order.id).slice(0, 8).toUpperCase()}` : 'JNG-PENDING';
  }

  function humanizePaymentStatus(status) {
    const normalized = String(status || '').trim().toLowerCase();

    if (!normalized) {
      return 'Pending';
    }

    if (normalized === 'paid') {
      return 'Paid';
    }

    if (normalized === 'pending_manual') {
      return 'Awaiting Manual Confirmation';
    }

    if (normalized === 'stk_sent') {
      return 'STK Sent';
    }

    if (normalized === 'querying') {
      return 'Checking Payment';
    }

    if (normalized === 'cancelled') {
      return 'Cancelled';
    }

    if (normalized === 'timeout') {
      return 'Timed Out';
    }

    if (normalized === 'failed') {
      return 'Failed';
    }

    return normalized
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  function getStatusMeta(rawStatus) {
    const normalized = String(rawStatus || 'Processing').trim().toLowerCase();

    if (['delivered', 'completed'].includes(normalized)) {
      return { label: 'Delivered', className: 'status-delivered', stage: 4 };
    }

    if (['out for delivery', 'in transit', 'shipped'].includes(normalized)) {
      return { label: 'In Transit', className: 'status-transit', stage: 3 };
    }

    if (['confirmed', 'packed', 'ready for dispatch'].includes(normalized)) {
      return { label: 'Confirmed', className: 'status-processing', stage: 2 };
    }

    if (['awaiting payment', 'pending payment'].includes(normalized)) {
      return { label: 'Awaiting Payment', className: 'status-processing', stage: 1 };
    }

    if (['payment failed', 'cancelled', 'failed'].includes(normalized)) {
      return { label: 'Payment Failed', className: 'status-cancelled', stage: 0 };
    }

    if (['pending confirmation'].includes(normalized)) {
      return { label: 'Pending Confirmation', className: 'status-processing', stage: 1 };
    }

    return { label: 'Processing', className: 'status-processing', stage: 1 };
  }

  function parseFallbackItems(order) {
    if (Array.isArray(order.items)) {
      return order.items;
    }

    if (typeof order.items === 'string') {
      try {
        return JSON.parse(order.items);
      } catch (error) {
        return [];
      }
    }

    return [];
  }

  function enrichLineItems(order, orderItems) {
    const fallbackItems = parseFallbackItems(order);

    if (!Array.isArray(orderItems) || !orderItems.length) {
      return fallbackItems;
    }

    const fallbackByKey = new Map();
    fallbackItems.forEach((item, index) => {
      const key = `${item.id || ''}:${item.variant || 'Standard'}`;
      fallbackByKey.set(key, item);
      fallbackByKey.set(`index:${index}`, item);
    });

    return orderItems.map((item, index) => {
      const key = `${item.product_id || ''}:${item.variant_selected || 'Standard'}`;
      const fallback = fallbackByKey.get(key) || fallbackByKey.get(`index:${index}`) || {};
      return {
        ...fallback,
        ...item,
        name: item.product_name || fallback.name || fallback.product_name || '',
        variant: item.variant_selected || fallback.variant || item.variant || 'Standard',
        qty: Number(item.qty || fallback.qty || 1),
        unit_price: Number(item.unit_price || fallback.price || 0)
      };
    });
  }

  async function loadOrdersForUser(userId) {
    const { data: orders, error } = await window.supabaseClient
      .from('orders')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    const orderIds = (orders || []).map((order) => order.id).filter(Boolean);
    const itemsByOrderId = {};

    if (orderIds.length > 0) {
      const { data: orderItems, error: orderItemsError } = await window.supabaseClient
        .from('order_items')
        .select('*')
        .in('order_id', orderIds)
        .order('id', { ascending: true });

      if (!orderItemsError && Array.isArray(orderItems)) {
        orderItems.forEach((item) => {
          if (!itemsByOrderId[item.order_id]) {
            itemsByOrderId[item.order_id] = [];
          }

          itemsByOrderId[item.order_id].push(item);
        });
      }
    }

    return (orders || []).map((order) => ({
      ...order,
      delivery_details: parseJsonObject(order.delivery_details, {}),
      payment_meta: parseJsonObject(order.payment_meta, {}),
      line_items: enrichLineItems(order, itemsByOrderId[order.id] || [])
    }));
  }

  function buildOrderPatchFromPayment(payment) {
    if (!payment) {
      return null;
    }

    const patch = {
      payment_phone: payment.phone || null,
      payment_channel: 'daraja',
      payment_reference: payment.mpesaReceiptNumber || null,
      payment_meta: {
        checkout_request_id: payment.checkoutRequestId || null,
        merchant_request_id: payment.merchantRequestId || null,
        result_code: payment.resultCode ?? null,
        result_desc: payment.resultDesc || null,
        mpesa_receipt_number: payment.mpesaReceiptNumber || null,
        transaction_date: payment.transactionDate || null,
        callback_received_at: payment.callbackReceivedAt || null,
        initiated_at: payment.initiatedAt || null,
        updated_at: payment.updatedAt || null
      },
      mpesa_checkout_request_id: payment.checkoutRequestId || null,
      mpesa_merchant_request_id: payment.merchantRequestId || null
    };

    if (payment.status === 'paid') {
      return {
        ...patch,
        status: 'Confirmed',
        payment_status: 'paid'
      };
    }

    if (payment.status === 'cancelled') {
      return {
        ...patch,
        status: 'Payment Failed',
        payment_status: 'cancelled'
      };
    }

    if (payment.status === 'timeout' || payment.status === 'failed') {
      return {
        ...patch,
        status: 'Payment Failed',
        payment_status: payment.status
      };
    }

    return {
      ...patch,
      status: 'Awaiting Payment',
      payment_status: payment.status || 'pending'
    };
  }

  async function syncPendingMpesaOrders(orders, userId) {
    const pendingOrders = orders.filter((order) => {
      const paymentMethod = String(order.payment_method || '').toLowerCase();
      const paymentStatus = String(order.payment_status || '').toLowerCase();
      return paymentMethod === 'mpesa'
        && order.id
        && !['paid', 'cancelled', 'failed', 'timeout'].includes(paymentStatus);
    });

    if (!pendingOrders.length) {
      return orders;
    }

    const { data: { session } } = await window.supabaseClient.auth.getSession();
    if (!session?.access_token) {
      return orders;
    }

    const byId = new Map(orders.map((order) => [order.id, { ...order }]));

    for (const order of pendingOrders) {
      try {
        const response = await fetch(buildApiUrl(`/api/orders/${encodeURIComponent(order.id)}/payment-status?refresh=1`), {
          headers: {
            Authorization: `Bearer ${session.access_token}`
          }
        });
        const payload = await response.json().catch(() => ({}));

        if (!response.ok || !payload.payment) {
          continue;
        }

        const existing = byId.get(order.id) || order;
        const nextOrder = payload.order || {
          ...existing,
          ...(payload.orderPatch || buildOrderPatchFromPayment(payload.payment))
        };

        byId.set(order.id, {
          ...existing,
          ...nextOrder,
          delivery_details: parseJsonObject(nextOrder.delivery_details, existing.delivery_details || {}),
          payment_meta: parseJsonObject(nextOrder.payment_meta, existing.payment_meta || {})
        });

        const activePayment = parseJsonObject(localStorage.getItem('jengo_active_mpesa_payment'), null);
        if (payload.payment.status === 'paid' && activePayment && activePayment.orderId === order.id) {
          localStorage.removeItem('jengo_active_mpesa_payment');
          if (window.CartManager && typeof window.CartManager.clear === 'function') {
            window.CartManager.clear();
          }
        }
      } catch (error) {
        console.warn('Pending payment sync warning:', error.message);
      }
    }

    return orders.map((order) => byId.get(order.id) || order);
  }

  function getDisplayName(user, profile) {
    const name = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();
    if (name) {
      return name;
    }

    const metadata = user?.user_metadata || {};
    const fallback = `${metadata.first_name || ''} ${metadata.last_name || ''}`.trim();
    return fallback || 'User';
  }

  function getPreferredEmail(user, profile, helpers) {
    if (profile?.email) {
      return profile.email;
    }

    if (user?.email && !helpers.isLegacyAliasEmail?.(user.email)) {
      return user.email;
    }

    return '';
  }

  function getPreferredPhone(user, profile) {
    return profile?.phone || user?.user_metadata?.phone || '';
  }

  function buildSavedAddresses(orders, profile) {
    const seen = new Set();
    const addresses = [];

    orders.forEach((order) => {
      const delivery = order.delivery_details || {};
      const addressKey = [delivery.address, delivery.town, delivery.landmark].filter(Boolean).join('|');

      if (!delivery.address || seen.has(addressKey)) {
        return;
      }

      seen.add(addressKey);
      addresses.push({
        label: buildOrderRef(order),
        address: delivery.address,
        town: delivery.town || '',
        landmark: delivery.landmark || '',
        phone: delivery.phone || getPreferredPhone(state.user, profile)
      });
    });

    return addresses;
  }

  function getActiveDeliveryCount(orders) {
    return orders.filter((order) => {
      const stage = getStatusMeta(order.status).stage;
      return stage > 0 && stage < 4;
    }).length;
  }

  function getSectionNote(tabId) {
    if (tabId === 'profile') {
      if (state.preferredEmail) {
        return `Signed in as ${state.preferredEmail}. Update your contact details for faster checkout.`;
      }

      return 'Manage your personal details and preferred contact information.';
    }

    if (tabId === 'orders') {
      if (!state.orders.length) {
        return 'Track current deliveries and review past purchases from one place.';
      }

      const activeDeliveries = getActiveDeliveryCount(state.orders);
      const ordersLabel = `${state.orders.length} order${state.orders.length === 1 ? '' : 's'}`;
      const deliveriesLabel = `${activeDeliveries} active deliver${activeDeliveries === 1 ? 'y' : 'ies'}`;
      return `${ordersLabel} on file with ${deliveriesLabel}.`;
    }

    if (state.addresses.length) {
      return `${state.addresses.length} saved delivery ${state.addresses.length === 1 ? 'address' : 'addresses'} captured from recent checkouts.`;
    }

    return 'Delivery locations captured from your recent orders will appear here.';
  }

  function updateToolbar() {
    const meta = SECTION_META[state.activeTab] || SECTION_META.profile;

    if (dom.toolbarTitle) {
      dom.toolbarTitle.textContent = meta.title;
    }

    if (dom.toolbarNote) {
      dom.toolbarNote.textContent = getSectionNote(state.activeTab);
    }
  }

  function getRequestedTab() {
    const hash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
    return SECTION_META[hash] ? hash : 'profile';
  }

  function switchTab(tabId, options = {}) {
    const nextTab = SECTION_META[tabId] ? tabId : 'profile';
    state.activeTab = nextTab;

    dom.tabButtons.forEach((button) => {
      const isActive = button.dataset.accountTab === nextTab;
      button.classList.toggle('active', isActive);
      button.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    dom.tabSections.forEach((section) => {
      const isActive = section.id === `tab-${nextTab}`;
      section.classList.toggle('active', isActive);
      section.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    });

    updateToolbar();

    if (options.updateHash !== false) {
      const url = new URL(window.location.href);
      url.hash = nextTab;
      window.history.replaceState({}, '', url.toString());
    }
  }

  function getInitialTheme() {
    const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === 'light' || storedTheme === 'dark') {
      return storedTheme;
    }

    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function updateThemeToggle() {
    const isDark = state.theme === 'dark';

    if (dom.themeToggle) {
      dom.themeToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      dom.themeToggle.title = `Switch to ${isDark ? 'light' : 'dark'} mode`;
    }

    if (dom.themeToggleLabel) {
      dom.themeToggleLabel.textContent = isDark ? 'Dark mode' : 'Light mode';
    }
  }

  function applyTheme(theme, persist = true) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.body.dataset.theme = state.theme;
    document.documentElement.style.colorScheme = state.theme;
    updateThemeToggle();

    if (persist) {
      localStorage.setItem(THEME_STORAGE_KEY, state.theme);
    }
  }

  function toggleTheme() {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  }

  function renderOverview(orders, addresses) {
    const activeOrders = getActiveDeliveryCount(orders);
    const lifetimeSpend = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const latestOrder = orders[0];
    const latestStatus = latestOrder ? getStatusMeta(latestOrder.status).label : 'No orders yet';
    const latestAddress = addresses[0];

    dom.overview.innerHTML = `
      <div class="overview-card">
        <div class="overview-label">Total Orders</div>
        <div class="overview-value">${orders.length}</div>
        <div class="overview-note">${latestOrder ? `Latest: ${escapeHtml(buildOrderRef(latestOrder))}` : 'Your orders will appear here.'}</div>
      </div>
      <div class="overview-card">
        <div class="overview-label">Active Deliveries</div>
        <div class="overview-value">${activeOrders}</div>
        <div class="overview-note">${escapeHtml(latestStatus)}</div>
      </div>
      <div class="overview-card">
        <div class="overview-label">Saved Addresses</div>
        <div class="overview-value">${addresses.length}</div>
        <div class="overview-note">${latestAddress ? escapeHtml(latestAddress.town || 'Latest delivery point saved.') : 'Captured after each checkout.'}</div>
      </div>
      <div class="overview-card">
        <div class="overview-label">Lifetime Spend</div>
        <div class="overview-value">KES ${Math.round(lifetimeSpend).toLocaleString()}</div>
        <div class="overview-note">Across all completed checkouts on this account.</div>
      </div>
    `;
  }

  function renderOrders(orders) {
    if (!orders.length) {
      dom.ordersContainer.innerHTML = `
        <div class="empty-panel">
          <div style="font-size: 18px; font-family: var(--font-head); color: var(--account-text); margin-bottom: 8px;">No orders yet</div>
          <p style="margin-bottom: 18px; color: var(--account-soft-text);">When you place your first order, it will show up here with live status updates.</p>
          <a href="products.html" class="btn-secondary" style="display: inline-block;">Start Shopping</a>
        </div>
      `;
      return;
    }

    dom.ordersContainer.innerHTML = orders.map((order) => {
      const delivery = order.delivery_details || {};
      const status = getStatusMeta(order.status);
      const itemCount = (order.line_items || []).reduce((sum, item) => sum + Number(item.qty || item.quantity || 1), 0);
      const createdAt = order.created_at ? new Date(order.created_at) : null;
      const date = createdAt && !Number.isNaN(createdAt.getTime())
        ? createdAt.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Date unavailable';
      const paymentStatus = humanizePaymentStatus(order.payment_status);
      const paymentReference = order.payment_reference ? `Receipt: ${escapeHtml(order.payment_reference)}` : '';
      const itemsMarkup = (order.line_items || []).length
        ? `
          <ul class="order-items-list">
            ${(order.line_items || []).map((item) => {
              const label = item.name || item.product_name || (item.product_id ? `Product #${item.product_id}` : 'Site item');
              const variant = item.variant_selected || item.variant || '';
              const qty = Number(item.qty || item.quantity || 1);
              const unitPrice = Number(item.unit_price || item.price || 0);

              return `<li>${qty} x ${escapeHtml(label)}${variant ? ` (${escapeHtml(variant)})` : ''}${unitPrice ? ` - KES ${Math.round(unitPrice).toLocaleString()} each` : ''}</li>`;
            }).join('')}
          </ul>
        `
        : '<p style="color: var(--account-soft-text); font-size: 14px; margin-top: 12px;">Item details will appear here once the related order items table is available.</p>';

      return `
        <div class="order-card">
          <div class="order-header">
            <div>
              <div style="font-weight: 700; font-family: var(--font-head); color: var(--account-text);">${escapeHtml(buildOrderRef(order))}</div>
              <div style="font-size: 13px; color: var(--account-soft-text);">${escapeHtml(date)}</div>
            </div>
            <div class="status-pill ${status.className}">${escapeHtml(status.label)}</div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
            <div style="font-size: 14px; color: var(--account-muted);">${itemCount || 0} ${itemCount === 1 ? 'item' : 'items'} | ${escapeHtml(delivery.town || 'Delivery zone pending')}</div>
            <div style="font-weight: 700; color: var(--account-text);">KES ${Math.round(Number(order.total || 0)).toLocaleString()}</div>
          </div>
          <div class="tracker">
            <div class="tracker-step ${status.stage >= 1 ? 'active' : ''}">Placed</div>
            <div class="tracker-step ${status.stage >= 2 ? 'active' : ''}">Confirmed</div>
            <div class="tracker-step ${status.stage >= 3 ? 'active' : ''}">Dispatch</div>
            <div class="tracker-step ${status.stage >= 4 ? 'active' : ''}">Delivered</div>
          </div>
          <div class="order-summary">
            <div class="order-summary-block">
              <div class="order-summary-label">Delivery Address</div>
              <div style="font-size: 14px; color: var(--account-text);">${escapeHtml(delivery.address || 'Address not captured yet')}</div>
              <div style="font-size: 13px; color: var(--account-soft-text); margin-top: 6px;">${escapeHtml(delivery.landmark || delivery.notes || '')}</div>
            </div>
            <div class="order-summary-block">
              <div class="order-summary-label">Payment</div>
              <div style="font-size: 14px; color: var(--account-text);">${escapeHtml(String(order.payment_method || 'mpesa').toUpperCase())} | ${escapeHtml(paymentStatus)}</div>
              <div style="font-size: 13px; color: var(--account-soft-text); margin-top: 6px;">VAT: KES ${Math.round(Number(order.vat || 0)).toLocaleString()} | Delivery: KES ${Math.round(Number(order.delivery_fee || 0)).toLocaleString()}${paymentReference ? ` | ${paymentReference}` : ''}</div>
            </div>
          </div>
          ${itemsMarkup}
        </div>
      `;
    }).join('');
  }

  function renderAddresses(addresses) {
    if (!addresses.length) {
      dom.addressesContainer.innerHTML = `
        <div class="empty-panel" style="grid-column: 1 / -1;">
          Saved delivery addresses will start appearing here after you place your first order.
        </div>
      `;
      return;
    }

    dom.addressesContainer.innerHTML = addresses.map((address) => `
      <div class="address-card">
        <div style="font-size: 12px; color: var(--account-soft-text); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 8px;">${escapeHtml(address.label)}</div>
        <div style="font-weight: 700; margin-bottom: 8px; color: var(--account-text);">${escapeHtml(address.town || 'Saved Address')}</div>
        <div style="color: var(--account-muted); font-size: 14px; line-height: 1.6;">${escapeHtml(address.address)}</div>
        ${address.landmark ? `<div style="margin-top: 8px; color: var(--account-soft-text); font-size: 13px;">Landmark: ${escapeHtml(address.landmark)}</div>` : ''}
        ${address.phone ? `<div style="margin-top: 6px; color: var(--account-soft-text); font-size: 13px;">Phone: ${escapeHtml(address.phone)}</div>` : ''}
      </div>
    `).join('');
  }

  function showGuestState() {
    dom.guestPanel.classList.add('active');
    dom.dashboard.classList.add('hidden');
    dom.sidebarName.textContent = 'Guest';
    dom.sidebarEmail.textContent = 'Sign in to access your dashboard';
    dom.toolbarTitle.textContent = 'Guest Access';
    dom.toolbarNote.textContent = 'Sign in to view your profile, saved addresses, and live order updates.';
  }

  function showDashboardState() {
    dom.guestPanel.classList.remove('active');
    dom.dashboard.classList.remove('hidden');
  }

  function updateIdentity() {
    dom.sidebarName.textContent = state.displayName;
    dom.sidebarEmail.textContent = state.preferredEmail || getPreferredPhone(state.user, state.profile) || 'No email saved';
  }

  function populateProfileForm() {
    dom.profileFirst.value = state.profile?.first_name || state.user?.user_metadata?.first_name || '';
    dom.profileLast.value = state.profile?.last_name || state.user?.user_metadata?.last_name || '';
    dom.profileEmail.value = state.preferredEmail || '';
    dom.profilePhone.value = getPreferredPhone(state.user, state.profile);
  }

  async function handleProfileSave(helpers) {
    const originalText = dom.saveButton.textContent;
    const updates = {
      email: state.preferredEmail,
      first_name: dom.profileFirst.value.trim(),
      last_name: dom.profileLast.value.trim(),
      phone: dom.profilePhone.value.trim()
    };

    dom.saveButton.disabled = true;
    dom.saveButton.textContent = 'Saving...';

    try {
      const result = await helpers.upsertUserProfile(state.user, updates);

      if (result.error) {
        throw result.error;
      }

      state.profile = {
        ...(state.profile || {}),
        ...updates,
        phone: helpers.normalizePhone ? helpers.normalizePhone(updates.phone) : updates.phone
      };
      state.displayName = getDisplayName(state.user, state.profile);
      state.addresses = buildSavedAddresses(state.orders, state.profile);
      updateIdentity();
      renderAddresses(state.addresses);
      updateToolbar();

      dom.saveButton.textContent = 'Saved';
      dom.saveButton.style.background = 'var(--green)';
    } catch (error) {
      console.error('Profile save error:', error.message || error);
      dom.saveButton.textContent = 'Save Failed';
      dom.saveButton.style.background = '#c0392b';
    } finally {
      window.setTimeout(() => {
        dom.saveButton.disabled = false;
        dom.saveButton.textContent = originalText;
        dom.saveButton.style.background = '';
      }, 1800);
    }
  }

  async function handleLogout(event) {
    event.preventDefault();

    try {
      await window.supabaseClient.auth.signOut();
    } catch (error) {
      console.warn('Sign out warning:', error);
    } finally {
      window.location.href = 'index.html';
    }
  }

  function bindSectionNav() {
    dom.tabButtons.forEach((button) => {
      button.addEventListener('click', () => {
        switchTab(button.dataset.accountTab);
      });
    });

    window.addEventListener('hashchange', () => {
      switchTab(getRequestedTab(), { updateHash: false });
    });

    window.switchTab = (tabId) => switchTab(tabId);
  }

  function bindStaticActions(helpers) {
    if (dom.themeToggle) {
      dom.themeToggle.addEventListener('click', toggleTheme);
    }

    if (dom.guestSignIn) {
      dom.guestSignIn.addEventListener('click', () => helpers.redirectToAuthPage('login', 'account.html'));
    }

    if (dom.guestRegister) {
      dom.guestRegister.addEventListener('click', () => helpers.redirectToAuthPage('signup', 'account.html'));
    }

    if (dom.logoutButton) {
      dom.logoutButton.addEventListener('click', handleLogout);
    }

    if (dom.saveButton) {
      dom.saveButton.addEventListener('click', () => handleProfileSave(helpers));
    }
  }

  async function bootstrap() {
    try {
      await (window.JengoSupabase?.ready || window.JengoSupabase?.getClient?.());
    } catch (error) {
      console.error('Account bootstrap error:', error);
      return;
    }

    cacheDom();
    bindSectionNav();
    applyTheme(getInitialTheme(), false);
    switchTab(getRequestedTab(), { updateHash: false });

    const helpers = window.JengoSupabase || {};
    bindStaticActions(helpers);

    const { data: { session } } = await window.supabaseClient.auth.getSession();

    if (!session) {
      showGuestState();
      if (helpers.redirectToAuthPage) {
        helpers.redirectToAuthPage('login', 'account.html');
      } else {
        window.location.href = 'auth.html?mode=login&next=account.html';
      }
      return;
    }

    showDashboardState();

    state.user = session.user;
    state.profile = await helpers.ensureUserProfile(state.user);
    state.preferredEmail = getPreferredEmail(state.user, state.profile, helpers);
    state.displayName = getDisplayName(state.user, state.profile);

    updateIdentity();
    populateProfileForm();
    updateToolbar();

    dom.ordersContainer.innerHTML = '<p style="color: var(--account-soft-text); text-align: center; padding: 20px;">Loading orders...</p>';

    try {
      let orders = await loadOrdersForUser(state.user.id);
      orders = await syncPendingMpesaOrders(orders, state.user.id);
      state.orders = orders;
      state.addresses = buildSavedAddresses(orders, state.profile);
      renderOverview(state.orders, state.addresses);
      renderOrders(state.orders);
      renderAddresses(state.addresses);
      updateToolbar();
    } catch (error) {
      console.error('Orders fetch error:', error.message || error);
      state.orders = [];
      state.addresses = [];
      dom.overview.innerHTML = `
        <div class="overview-card">
          <div class="overview-label">Account Status</div>
          <div class="overview-value" style="font-size: 22px;">Setup Needed</div>
          <div class="overview-note">Apply the SQL file in this repo so orders and profiles can be stored safely in Supabase.</div>
        </div>
      `;
      dom.ordersContainer.innerHTML = '<div class="empty-panel">Could not load orders yet. Apply supabase-account-setup.sql and confirm the orders and order_items tables exist.</div>';
      dom.addressesContainer.innerHTML = '<div class="empty-panel" style="grid-column: 1 / -1;">Addresses will appear here after the database setup is complete.</div>';
      updateToolbar();
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
