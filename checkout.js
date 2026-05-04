(function () {
  const helpers = window.JengoSupabase || {};
  const STORAGE_KEY = 'jengo_active_mpesa_payment';
  const FREE_DELIVERY_THRESHOLD = 50000;
  const EXPRESS_DELIVERY_CHARGE = 1500;

  const DELIVERY_FEES = {
    cbd: 0,
    westlands: 0,
    industrial: 0,
    eastlands: 0,
    langata: 0,
    kasarani: 0,
    kiambu: 800,
    thika: 1200,
    ngong: 1000,
    machakos: 1500,
    nakuru: 2500,
    eldoret: 3000,
    kisumu: 3500,
    mombasa: 4500
  };

  const FREE_ZONES = ['cbd', 'westlands', 'industrial', 'eastlands', 'langata', 'kasarani'];

  const state = {
    selectedPayment: 'mpesa',
    selectedDeliveryType: 'standard',
    cartItems: [],
    quote: null,
    orderId: null,
    orderRef: null,
    checkoutRequestId: null,
    merchantRequestId: null,
    paymentStatus: null,
    pollingHandle: null,
    placingOrder: false,
    lastPaymentRecord: null
  };
  let lastFocusedElement = null;

  const FEEDBACK_PRESETS = {
    info: {
      title: 'Payment update',
      icon: 'i'
    },
    success: {
      title: 'Success',
      icon: 'OK'
    },
    error: {
      title: 'Action needed',
      icon: '!'
    },
    progress: {
      title: 'Working',
      icon: '...'
    }
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function syncChoiceCards(selector, activeId) {
    document.querySelectorAll(selector).forEach((card) => {
      const isActive = card.id === activeId;
      card.setAttribute('aria-checked', isActive ? 'true' : 'false');
      card.tabIndex = isActive ? 0 : -1;
    });
  }

  function bindChoiceCards(selector, datasetKey, onSelect) {
    const cards = Array.from(document.querySelectorAll(selector));

    cards.forEach((card) => {
      if (card.dataset.keyboardBound === 'true') {
        return;
      }

      card.dataset.keyboardBound = 'true';
      card.addEventListener('click', () => {
        onSelect(card.dataset[datasetKey]);
      });
      card.addEventListener('keydown', (event) => {
        const currentIndex = cards.indexOf(card);
        let nextIndex = null;

        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          onSelect(card.dataset[datasetKey]);
          return;
        }

        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          nextIndex = (currentIndex + 1) % cards.length;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          nextIndex = (currentIndex - 1 + cards.length) % cards.length;
        }

        if (nextIndex === null) {
          return;
        }

        event.preventDefault();
        const nextCard = cards[nextIndex];
        onSelect(nextCard.dataset[datasetKey]);
        nextCard.focus();
      });
    });
  }

  function toKES(value) {
    return `KES ${Math.round(Number(value || 0)).toLocaleString()}`;
  }

  function getCartItems() {
    return (window.CartManager && typeof window.CartManager.get === 'function')
      ? window.CartManager.get()
      : [];
  }

  function buildAuthHeaders(session) {
    return session?.access_token
      ? { Authorization: `Bearer ${session.access_token}` }
      : {};
  }

  function getApiUrl(url) {
    return helpers.buildApiUrl ? helpers.buildApiUrl(url) : url;
  }

  async function requestJson(url, options = {}) {
    let response;

    try {
      response = await fetch(getApiUrl(url), options);
    } catch (_error) {
      throw new Error('Could not reach the checkout API. If you are using Live Server, keep the Node server running on port 3000.');
    }

    const payload = await response.json().catch(() => ({}));

    if (!response.ok || payload.ok === false) {
      if (response.status === 404 && !payload.message) {
        throw new Error('The checkout API route was not found. Static hosting still needs the backend API.');
      }

      throw new Error(payload.message || payload.errorMessage || payload.error || 'The request could not be completed.');
    }

    return payload;
  }

  function normalizeLocalPhone(value) {
    return helpers.normalizePhone ? helpers.normalizePhone(value) : String(value || '').replace(/\D/g, '');
  }

  function normalizeMpesaMsisdn(value) {
    const local = normalizeLocalPhone(value);

    if (!local) {
      return '';
    }

    if (local.startsWith('254') && local.length === 12) {
      return local;
    }

    if (local.startsWith('0') && local.length === 10) {
      return `254${local.slice(1)}`;
    }

    if ((local.startsWith('7') || local.startsWith('1')) && local.length === 9) {
      return `254${local}`;
    }

    return '';
  }

  function isKenyanPhone(value) {
    return helpers.isKenyanPhone ? helpers.isKenyanPhone(value) : /^(07|01)\d{8}$/.test(normalizeLocalPhone(value));
  }

  function calculateTotals() {
    state.cartItems = getCartItems();
    const subtotal = state.cartItems.reduce((sum, item) => {
      return sum + (Number(item.price || 0) * Number(item.qty || 0));
    }, 0);
    const vat = subtotal * 0.16;
    const town = byId('town') ? byId('town').value : '';
    const baseDeliveryFee = DELIVERY_FEES[town] || 0;
    const freeStandardDelivery = subtotal >= FREE_DELIVERY_THRESHOLD || FREE_ZONES.includes(town);
    const standardDeliveryFee = town ? (freeStandardDelivery ? 0 : baseDeliveryFee) : 0;
    const expressFee = state.selectedDeliveryType === 'express' ? EXPRESS_DELIVERY_CHARGE : 0;
    const deliveryFee = standardDeliveryFee + expressFee;

    return {
      subtotal,
      vat,
      town,
      standardDeliveryFee,
      expressFee,
      deliveryFee,
      total: subtotal + vat + deliveryFee,
      freeStandardDelivery
    };
  }

  function ensureCheckoutScaffold() {
    const summaryCard = document.querySelector('.summary-card');
    const summaryHead = document.querySelector('.summary-head-bar');
    const mpesaDetail = document.querySelector('#pay-mpesa .payment-detail');

    if (summaryCard && summaryHead && !byId('order-items-container')) {
      summaryHead.insertAdjacentHTML('afterend', `
        <div id="order-items-container" style="margin: 18px 0 20px;"></div>
        <div class="summary-breakdown" style="display:grid;gap:12px;margin-bottom:20px;">
          <div class="summary-row" style="display:flex;justify-content:space-between;gap:16px;color:var(--mid);font-size:14px;">
            <span>Subtotal</span>
            <span id="sum-subtotal">KES 0</span>
          </div>
          <div class="summary-row" style="display:flex;justify-content:space-between;gap:16px;color:var(--mid);font-size:14px;">
            <span>VAT (16%)</span>
            <span id="sum-vat">KES 0</span>
          </div>
          <div class="summary-row" id="sum-delivery-row" style="display:flex;justify-content:space-between;gap:16px;color:var(--mid);font-size:14px;">
            <span>Delivery</span>
            <span id="sum-delivery">Select your area</span>
          </div>
          <div class="summary-row" style="display:flex;justify-content:space-between;gap:16px;padding-top:12px;border-top:1px solid var(--border);font-weight:700;color:var(--dark);font-size:16px;">
            <span>Total</span>
            <span id="sum-total">KES 0</span>
          </div>
        </div>
      `);
    }

    if (mpesaDetail && !byId('mpesa-amount')) {
      mpesaDetail.insertAdjacentHTML('beforeend', `
        <div style="display:grid;gap:10px;margin-top:14px;">
          <div style="display:flex;justify-content:space-between;gap:16px;padding:12px 14px;border:1px solid var(--border);border-radius:14px;background:#fff;">
            <span style="color:var(--mid);font-size:13px;">Amount to be charged</span>
            <strong id="mpesa-amount" style="color:var(--dark);">${toKES(0)}</strong>
          </div>
          <div id="payment-feedback" class="checkout-feedback" style="display:none;" role="status" aria-live="polite" aria-atomic="true">
            <div class="checkout-feedback-icon" id="payment-feedback-icon" aria-hidden="true">i</div>
            <div class="checkout-feedback-body">
              <strong class="checkout-feedback-title" id="payment-feedback-title">Payment update</strong>
              <p class="checkout-feedback-message" id="payment-feedback-message"></p>
            </div>
          </div>
        </div>
      `);
    }

    const continueShoppingLink = document.querySelector('.confirm-actions .btn-track');
    const trackOrderLink = document.querySelector('.confirm-actions .btn-cont');
    if (continueShoppingLink) {
      continueShoppingLink.href = 'products.html';
    }
    if (trackOrderLink) {
      trackOrderLink.href = 'account.html';
      trackOrderLink.textContent = 'View My Dashboard';
    }
  }

  function renderOrderItems() {
    const container = byId('order-items-container');

    if (!container) {
      return;
    }

    container.innerHTML = state.cartItems.map((item) => `
      <div style="display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid rgba(226,221,213,0.8);">
        <div style="display:flex;gap:10px;min-width:0;">
          <div style="font-size:20px;line-height:1;">${item.emoji || '📦'}</div>
          <div style="min-width:0;">
            <div style="font-weight:700;color:var(--dark);font-size:14px;">${item.name}</div>
            <div style="color:var(--muted);font-size:12px;">${item.variant || 'Standard'} x ${Number(item.qty || 1)}</div>
          </div>
        </div>
        <div style="font-weight:700;color:var(--dark);font-size:14px;white-space:nowrap;">${toKES(Number(item.price || 0) * Number(item.qty || 0))}</div>
      </div>
    `).join('');
  }

  function updateOrderSummary() {
    const totals = state.quote || calculateTotals();

    if (byId('sum-subtotal')) {
      byId('sum-subtotal').textContent = toKES(totals.subtotal);
    }

    if (byId('sum-vat')) {
      byId('sum-vat').textContent = toKES(totals.vat);
    }

    if (byId('sum-total')) {
      byId('sum-total').textContent = toKES(totals.total);
    }

    if (byId('mpesa-amount')) {
      byId('mpesa-amount').textContent = toKES(totals.total);
    }

    if (byId('sum-delivery')) {
      if (!totals.town) {
        byId('sum-delivery').textContent = 'Select your area';
      } else if (totals.deliveryFee === 0) {
        byId('sum-delivery').textContent = 'FREE';
        byId('sum-delivery').style.color = 'var(--green)';
      } else if (totals.expressFee > 0 && totals.standardDeliveryFee > 0) {
        byId('sum-delivery').textContent = `${toKES(totals.standardDeliveryFee)} + ${toKES(totals.expressFee)} express`;
        byId('sum-delivery').style.color = '';
      } else {
        byId('sum-delivery').textContent = toKES(totals.deliveryFee);
        byId('sum-delivery').style.color = '';
      }
    }

    if (byId('std-price')) {
      if (!totals.town) {
        byId('std-price').textContent = 'Select area first';
      } else {
        byId('std-price').textContent = totals.freeStandardDelivery ? 'Free' : toKES(totals.standardDeliveryFee);
      }
    }

    return totals;
  }

  async function refreshQuote(options = {}) {
    state.cartItems = getCartItems();

    if (!state.cartItems.length) {
      state.quote = null;
      updateOrderSummary();
      return null;
    }

    try {
      const payload = await requestJson('/api/checkout/quote', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          cartItems: state.cartItems,
          town: byId('town') ? byId('town').value : '',
          deliveryType: state.selectedDeliveryType
        })
      });

      state.quote = payload.quote || null;
      updateOrderSummary();
      return state.quote;
    } catch (error) {
      state.quote = null;
      updateOrderSummary();

      if (!options.silent) {
        throw error;
      }

      return null;
    }
  }

  function setFeedback(message, tone = 'info', options = {}) {
    const feedback = byId('payment-feedback');
    const title = byId('payment-feedback-title');
    const body = byId('payment-feedback-message');
    const icon = byId('payment-feedback-icon');

    if (!feedback || !title || !body || !icon) {
      return;
    }

    const preset = FEEDBACK_PRESETS[tone] || FEEDBACK_PRESETS.info;

    if (!message) {
      feedback.style.display = 'none';
      feedback.className = 'checkout-feedback';
      body.textContent = '';
      return;
    }

    feedback.style.display = 'grid';
    feedback.className = `checkout-feedback is-${tone}`;
    feedback.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    title.textContent = options.title || preset.title;
    body.textContent = message;
    icon.textContent = options.icon || preset.icon;

    if (options.scroll !== false) {
      requestAnimationFrame(() => {
        feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  function setActionButtonsLoading(isLoading, label) {
    document.querySelectorAll('.place-order-btn').forEach((button) => {
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent.trim();
      }

      button.disabled = isLoading;
      button.textContent = isLoading ? label : button.dataset.originalText;
      button.classList.toggle('is-busy', isLoading);
      button.setAttribute('aria-busy', isLoading ? 'true' : 'false');
    });
  }

  function setStkButtonLoading(isLoading, label) {
    const button = byId('stk-push-btn');

    if (!button) {
      return;
    }

    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent.trim();
    }

    button.disabled = isLoading;
    button.textContent = isLoading ? label : button.dataset.originalText;
    button.classList.toggle('is-busy', isLoading);
    button.setAttribute('aria-busy', isLoading ? 'true' : 'false');
  }

  function syncMpesaPhoneFromContact() {
    const contactPhone = byId('phone');
    const mpesaPhone = byId('mpesa-phone');

    if (!contactPhone || !mpesaPhone || mpesaPhone.value.trim()) {
      return;
    }

    mpesaPhone.value = normalizeLocalPhone(contactPhone.value);
  }

  function selectPayment(type) {
    state.selectedPayment = type;
    ['mpesa', 'card', 'bank', 'pod'].forEach((paymentType) => {
      const card = byId(`pay-${paymentType}`);
      if (!card) {
        return;
      }

      card.classList.toggle('selected', paymentType === type);
      const radio = card.querySelector('input[type=radio]');
      if (radio) {
        radio.checked = paymentType === type;
      }
    });
    syncChoiceCards('[data-payment-option]', `pay-${type}`);

    if (type === 'mpesa') {
      syncMpesaPhoneFromContact();
      setFeedback('The full order total will be charged through the M-Pesa prompt.', 'info', {
        title: 'M-Pesa selected',
        scroll: false
      });
    } else if (type === 'card') {
      setFeedback('Online card charging is not active on this page yet. If you continue, we will save the order and follow up with secure payment instructions instead of collecting card details here.', 'info', {
        title: 'Card follow-up only',
        scroll: false
      });
    } else if (type === 'bank') {
      setFeedback('Bank transfer orders stay pending until your transfer is confirmed by the team.', 'info', {
        title: 'Bank transfer selected',
        scroll: false
      });
    } else if (type === 'pod') {
      setFeedback('Pay on delivery is only confirmed after our team verifies the delivery area and order value.', 'info', {
        title: 'Cash on delivery selected',
        scroll: false
      });
    } else {
      setFeedback('');
    }
  }

  function selectDelivery(type) {
    state.selectedDeliveryType = type;
    ['standard', 'express'].forEach((deliveryType) => {
      const option = byId(`opt-${deliveryType}`);
      if (option) {
        option.classList.toggle('selected', deliveryType === type);
      }
    });
    syncChoiceCards('[data-delivery-option]', `opt-${type}`);

    state.quote = null;
    updateOrderSummary();
    refreshQuote({ silent: true }).catch(() => {});
  }

  function setFieldValidity(id, isValid, message) {
    const field = byId(id);
    const error = byId(`err-${id}`);

    if (field) {
      field.classList.toggle('error', !isValid);
      field.setAttribute('aria-invalid', isValid ? 'false' : 'true');
    }

    if (error) {
      error.textContent = message || error.textContent;
      error.classList.toggle('show', !isValid);
      error.setAttribute('aria-hidden', isValid ? 'true' : 'false');
    }
  }

  function validateForm(options = {}) {
    const requireMpesaPhone = Boolean(options.requireMpesaPhone);
    const feedbackContext = options.feedbackContext || 'checkout';
    let isValid = true;

    const requiredTextFields = [
      ['first-name', String(byId('first-name')?.value || '').trim().length > 0, 'Please enter your first name'],
      ['last-name', String(byId('last-name')?.value || '').trim().length > 0, 'Please enter your last name'],
      ['phone', isKenyanPhone(byId('phone')?.value || ''), 'Enter a valid Kenyan number (07XX or 01XX)'],
      ['address', String(byId('address')?.value || '').trim().length > 5, 'Please enter your delivery address'],
      ['town', String(byId('town')?.value || '').trim().length > 0, 'Please select your area']
    ];

    requiredTextFields.forEach(([id, fieldOk, message]) => {
      setFieldValidity(id, fieldOk, message);
      isValid = fieldOk && isValid;
    });

    if (requireMpesaPhone) {
      const phoneOk = Boolean(normalizeMpesaMsisdn(byId('mpesa-phone')?.value || ''));
      const mpesaField = byId('mpesa-phone');
      if (mpesaField) {
        mpesaField.classList.toggle('error', !phoneOk);
        mpesaField.setAttribute('aria-invalid', phoneOk ? 'false' : 'true');
      }
      if (!phoneOk) {
        setFeedback('Enter the M-Pesa number that should receive the STK push.', 'error');
      }
      isValid = phoneOk && isValid;
    }

    const termsCheck = byId('terms-check');
    if (termsCheck) {
      termsCheck.style.outline = termsCheck.checked ? '' : '2px solid var(--clay)';
      termsCheck.setAttribute('aria-invalid', termsCheck.checked ? 'false' : 'true');
      isValid = termsCheck.checked && isValid;
    }

    if (!isValid) {
      if (feedbackContext === 'stk') {
        setFeedback('Complete your contact details, delivery address, M-Pesa number, and accept the terms before sending the STK push.', 'error');
      } else if (feedbackContext === 'order') {
        setFeedback('Complete the highlighted checkout details before placing your order.', 'error');
      }

      const firstError = document.querySelector('.form-input.error, .form-select.error, #terms-check[aria-invalid="true"]');
      if (firstError && typeof firstError.scrollIntoView === 'function') {
        firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (typeof firstError.focus === 'function') {
          firstError.focus();
        }
      }
    }

    return isValid;
  }

  async function ensurePaymentServerReady(options = {}) {
    const requireDaraja = options.requireDaraja !== false;

    if (!/^https?:$/i.test(window.location.protocol)) {
      throw new Error('Open checkout through the app server at http://localhost:3000/checkout.html so M-Pesa can reach Daraja.');
    }

    const response = await fetch(getApiUrl('/api/health')).catch(() => null);
    if (!response || !response.ok) {
      throw new Error('Payment server is not reachable. Start the app with npm start, then open http://localhost:3000/checkout.html.');
    }

    const payload = await response.json().catch(() => ({}));
    if (!payload.commerceConfigured) {
      throw new Error('Supabase server access is not configured on the payment server yet.');
    }

    if (requireDaraja && !payload.darajaConfigured) {
      throw new Error('Daraja is not configured on the payment server yet.');
    }
  }

  async function getRequiredSession() {
    const { data: { session }, error } = await window.supabaseClient.auth.getSession();

    if (error) {
      throw error;
    }

    if (!session) {
      if (helpers.redirectToAuthPage) {
        helpers.redirectToAuthPage('login', 'checkout.html');
      }
      throw new Error('Please sign in before placing your order.');
    }

    return session;
  }

  function buildDeliveryDetails() {
    return {
      first_name: String(byId('first-name')?.value || '').trim(),
      last_name: String(byId('last-name')?.value || '').trim(),
      phone: normalizeLocalPhone(byId('phone')?.value || ''),
      email: String(byId('email')?.value || '').trim(),
      address: String(byId('address')?.value || '').trim(),
      town: String(byId('town')?.value || '').trim(),
      landmark: String(byId('landmark')?.value || '').trim(),
      notes: String(byId('notes')?.value || '').trim(),
      delivery_type: state.selectedDeliveryType
    };
  }

  function formatCheckoutError(error) {
    const raw = String(error?.message || error || '').trim();

    if (!raw) {
      return 'Something went wrong while processing your checkout. Please try again.';
    }

    const missingColumnMatch = raw.match(/Could not find the '([^']+)' column of '([^']+)' in the schema cache/i);
    if (missingColumnMatch) {
      const [, columnName, tableName] = missingColumnMatch;
      return `Your Supabase ${tableName} table is missing the "${columnName}" column. Run the latest supabase-account-setup.sql in Supabase SQL Editor, refresh this page, then try again.`;
    }

    if (/schema cache/i.test(raw) && /orders/i.test(raw)) {
      return 'Your Supabase orders table is out of date for the STK flow. Run the latest supabase-account-setup.sql in Supabase SQL Editor, refresh this page, then try again.';
    }

    return raw;
  }

  async function ensureProfileSynced(session, deliveryDetails) {
    if (!helpers.upsertUserProfile) {
      return;
    }

    await helpers.upsertUserProfile(session.user, {
      email: deliveryDetails.email,
      first_name: deliveryDetails.first_name,
      last_name: deliveryDetails.last_name,
      phone: deliveryDetails.phone
    });
  }

  async function createDraftOrder(session, paymentMethod) {
    const deliveryDetails = buildDeliveryDetails();
    await ensureProfileSynced(session, deliveryDetails);
    const payload = await requestJson('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(session)
      },
      body: JSON.stringify({
        paymentMethod,
        mpesaPhone: paymentMethod === 'mpesa' ? (byId('mpesa-phone')?.value || deliveryDetails.phone) : '',
        deliveryDetails,
        cartItems: state.cartItems
      })
    });

    const order = payload.order;
    const totals = payload.quote || state.quote || updateOrderSummary();

    state.orderId = order.id;
    state.orderRef = order.order_ref || `JNG-${String(order.id).slice(0, 8).toUpperCase()}`;
    state.quote = payload.quote || state.quote;
    updateOrderSummary();
    return { order, totals, deliveryDetails };
  }

  function persistPaymentState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      orderId: state.orderId,
      orderRef: state.orderRef,
      checkoutRequestId: state.checkoutRequestId,
      merchantRequestId: state.merchantRequestId,
      paymentStatus: state.paymentStatus
    }));
  }

  function clearPaymentState() {
    localStorage.removeItem(STORAGE_KEY);
    state.checkoutRequestId = null;
    state.merchantRequestId = null;
    state.paymentStatus = null;
    state.lastPaymentRecord = null;
  }

  function restorePaymentState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!parsed || typeof parsed !== 'object') {
        return;
      }

      state.orderId = parsed.orderId || null;
      state.orderRef = parsed.orderRef || null;
      state.checkoutRequestId = parsed.checkoutRequestId || null;
      state.merchantRequestId = parsed.merchantRequestId || null;
      state.paymentStatus = parsed.paymentStatus || null;
    } catch (error) {
      clearPaymentState();
    }
  }

  function stopPolling() {
    if (state.pollingHandle) {
      clearInterval(state.pollingHandle);
      state.pollingHandle = null;
    }
  }

  function hideConfirmationOverlay() {
    const overlay = byId('confirm-overlay');

    if (!overlay) {
      return;
    }

    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';

    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }

  function showConfirmationOverlay({ title, message, paymentPending }) {
    const overlay = byId('confirm-overlay');
    const modal = overlay ? overlay.querySelector('.confirm-modal') : null;
    const titleEl = overlay ? overlay.querySelector('h2') : null;
    const bodyEl = overlay ? overlay.querySelector('p') : null;
    const refEl = byId('order-ref');
    const phoneEl = byId('confirm-phone');
    const mpesaBlock = byId('mpesa-confirm-block');

    if (!overlay) {
      return;
    }

    if (titleEl) {
      titleEl.textContent = title;
    }

    if (bodyEl) {
      bodyEl.textContent = message;
    }

    if (refEl) {
      refEl.textContent = state.orderRef || 'JNG-PENDING';
    }

    if (phoneEl) {
      phoneEl.textContent = normalizeLocalPhone(byId('phone')?.value || byId('mpesa-phone')?.value || '07XX XXX XXX');
    }

    if (mpesaBlock) {
      mpesaBlock.style.display = paymentPending ? 'block' : 'none';
    }

    lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      (modal?.querySelector('.btn-cont, .btn-track') || modal)?.focus();
    });
  }

  async function fetchPaymentStatus(session, refresh = true) {
    if (!state.orderId) {
      return null;
    }

    return requestJson(`/api/orders/${encodeURIComponent(state.orderId)}/payment-status?refresh=${refresh ? '1' : '0'}`, {
      headers: {
        ...buildAuthHeaders(session)
      }
    });
  }

  async function handlePaymentResolution(payment, order) {
    if (!payment) {
      return;
    }

    state.lastPaymentRecord = payment;
    state.paymentStatus = payment.status;
    if (order?.order_ref) {
      state.orderRef = order.order_ref;
    }
    persistPaymentState();

    if (payment.status === 'paid') {
      stopPolling();
      if (window.CartManager && typeof window.CartManager.clear === 'function') {
        window.CartManager.clear();
      }
      clearPaymentState();
      setFeedback(`Payment received${payment.mpesaReceiptNumber ? ` • Receipt ${payment.mpesaReceiptNumber}` : ''}. Your order is confirmed.`, 'success');
      showConfirmationOverlay({
        title: 'Order Confirmed',
        message: 'Your M-Pesa payment was received and your order is now confirmed for fulfilment.',
        paymentPending: false
      });
      return;
    }

    if (payment.status === 'cancelled' || payment.status === 'failed' || payment.status === 'timeout') {
      stopPolling();
      setFeedback(`Payment was not completed. ${payment.resultDesc || 'You can send the STK push again and retry.'}`, 'error');
      showConfirmationOverlay({
        title: 'Payment Pending Retry',
        message: 'We saved your order, but the M-Pesa payment did not complete. You can retry the STK push from this checkout page.',
        paymentPending: false
      });
      return;
    }

    setFeedback('STK push sent. Complete the payment prompt on your phone and we will confirm the order automatically.', 'info');
    showConfirmationOverlay({
      title: 'Payment Prompt Sent',
      message: 'We created your order and sent an M-Pesa prompt to your phone. Complete it to confirm the order.',
      paymentPending: true
    });
  }

  async function beginPolling(session) {
    stopPolling();

    state.pollingHandle = setInterval(async () => {
      try {
        const payload = await fetchPaymentStatus(session, true);
        if (!payload?.payment) {
          return;
        }

        if (!isPendingPayment(payload.payment.status)) {
          await handlePaymentResolution(payload.payment, payload.order);
        }
      } catch (error) {
        console.warn('Payment polling warning:', error.message);
      }
    }, 5000);
  }

  function isPendingPayment(status) {
    return ['pending', 'stk_sent', 'querying'].includes(String(status || '').toLowerCase());
  }

  async function startMpesaPayment() {
    setFeedback('Checking your checkout details before sending the M-Pesa prompt.', 'progress', {
      title: 'Starting STK push'
    });

    if (!validateForm({ requireMpesaPhone: true, feedbackContext: 'stk' })) {
      return null;
    }

    setStkButtonLoading(true, 'Checking...');
    setFeedback('Checking the payment gateway...', 'progress', {
      title: 'Starting STK push'
    });

    try {
      await ensurePaymentServerReady({ requireDaraja: true });
      setStkButtonLoading(true, 'Sending...');
      setFeedback('Preparing your secure M-Pesa prompt...', 'progress', {
        title: 'Sending STK push'
      });

      const session = await getRequiredSession();
      const orderContext = state.orderId ? null : await createDraftOrder(session, 'mpesa');
      const deliveryDetails = orderContext ? orderContext.deliveryDetails : buildDeliveryDetails();

      if (!state.orderRef && orderContext?.order) {
        state.orderRef = orderContext.order.order_ref || `JNG-${String(orderContext.order.id).slice(0, 8).toUpperCase()}`;
      }

      const payload = await requestJson(`/api/orders/${encodeURIComponent(state.orderId)}/payments/mpesa`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(session)
        },
        body: JSON.stringify({
          phone: byId('mpesa-phone')?.value || deliveryDetails.phone
        })
      });

      const payment = payload.payment;
      const order = payload.order;
      if (order?.order_ref) {
        state.orderRef = order.order_ref;
      }
      state.checkoutRequestId = payment.checkoutRequestId;
      state.merchantRequestId = payment.merchantRequestId;
      state.paymentStatus = payment.status;
      state.lastPaymentRecord = payment;
      persistPaymentState();

      await handlePaymentResolution(payment, order);
      await beginPolling(session);
      return payment;
    } catch (error) {
      setFeedback(formatCheckoutError(error), 'error', {
        title: 'STK push failed'
      });
      return null;
    } finally {
      setStkButtonLoading(false);
    }
  }

  async function placeOrder(triggerButton) {
    if (state.placingOrder) {
      return;
    }

    setFeedback(
      state.selectedPayment === 'mpesa'
        ? 'We are checking your details before creating the order and sending the M-Pesa prompt.'
        : 'We are checking your details before placing the order.',
      'progress',
      {
        title: 'Placing your order'
      }
    );

    if (!validateForm({ requireMpesaPhone: state.selectedPayment === 'mpesa', feedbackContext: 'order' })) {
      return;
    }

    state.placingOrder = true;
    setActionButtonsLoading(true, state.selectedPayment === 'mpesa' ? 'Sending STK Push...' : 'Placing Order...');

    try {
      const session = await getRequiredSession();
      await ensurePaymentServerReady({ requireDaraja: state.selectedPayment === 'mpesa' });

      if (state.selectedPayment === 'mpesa') {
        const existingPayload = state.checkoutRequestId ? await fetchPaymentStatus(session, true).catch(() => null) : null;
        const existingPayment = existingPayload?.payment || null;

        if (existingPayment && existingPayment.status === 'paid') {
          await handlePaymentResolution(existingPayment, existingPayload?.order);
        } else if (existingPayment && isPendingPayment(existingPayment.status)) {
          setFeedback('Your order is awaiting M-Pesa confirmation. Complete the prompt on your phone.', 'info', {
            title: 'Payment still pending'
          });
          showConfirmationOverlay({
            title: 'Payment Prompt Sent',
            message: 'We are still waiting for the M-Pesa confirmation from your phone.',
            paymentPending: true
          });
          await beginPolling(session);
        } else {
          await startMpesaPayment();
        }

        return;
      }

      const orderContext = await createDraftOrder(session, state.selectedPayment);

      if (window.CartManager && typeof window.CartManager.clear === 'function') {
        window.CartManager.clear();
      }

      clearPaymentState();
      state.orderRef = orderContext.order.order_ref || state.orderRef;
      let orderPlacedMessage = 'Order placed successfully. You can track it from your dashboard.';
      let overlayMessage = 'Your order has been placed successfully and is now visible in your account dashboard.';

      if (state.selectedPayment === 'card') {
        orderPlacedMessage = 'Order saved. Our team will follow up with secure card payment instructions before fulfilment.';
        overlayMessage = 'Your order has been saved. We will contact you with secure card payment options instead of collecting card details on this page.';
      } else if (state.selectedPayment === 'bank') {
        orderPlacedMessage = 'Order saved. It will remain pending until your bank transfer is confirmed.';
        overlayMessage = 'Your order has been saved and is awaiting bank transfer confirmation from our team.';
      } else if (state.selectedPayment === 'pod') {
        orderPlacedMessage = 'Order placed. Our team will confirm delivery eligibility before cash collection.';
        overlayMessage = 'Your order has been placed and will be confirmed once we verify the delivery area for pay on delivery.';
      }

      setFeedback(orderPlacedMessage, 'success', {
        title: 'Order placed'
      });
      showConfirmationOverlay({
        title: 'Order Placed',
        message: overlayMessage,
        paymentPending: false
      });

      state.orderRef = orderContext.order.order_ref || state.orderRef;
    } catch (error) {
      setFeedback(formatCheckoutError(error), 'error', {
        title: 'Could not place order'
      });
      if (triggerButton) {
        triggerButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } finally {
      state.placingOrder = false;
      setActionButtonsLoading(false);
    }
  }

  async function prefillFromProfile() {
    try {
      const { data: { session } } = await window.supabaseClient.auth.getSession();

      if (!session) {
        return;
      }

      const profile = helpers.ensureUserProfile ? await helpers.ensureUserProfile(session.user) : null;
      const firstName = profile?.first_name || session.user.user_metadata?.first_name || '';
      const lastName = profile?.last_name || session.user.user_metadata?.last_name || '';
      const phone = profile?.phone || session.user.user_metadata?.phone || '';
      const email = profile?.email || (helpers.isLegacyAliasEmail && helpers.isLegacyAliasEmail(session.user.email) ? '' : session.user.email) || '';

      if (byId('first-name') && !byId('first-name').value) {
        byId('first-name').value = firstName;
      }
      if (byId('last-name') && !byId('last-name').value) {
        byId('last-name').value = lastName;
      }
      if (byId('phone') && !byId('phone').value) {
        byId('phone').value = phone;
      }
      if (byId('email') && !byId('email').value) {
        byId('email').value = email;
      }
      syncMpesaPhoneFromContact();
    } catch (error) {
      console.warn('Checkout prefill warning:', error.message);
    }
  }

  async function resumePendingPaymentIfNeeded() {
    if (!state.orderId || !state.checkoutRequestId) {
      return;
    }

    try {
      const session = await getRequiredSession();
      const payload = await fetchPaymentStatus(session, true);
      const payment = payload?.payment || null;

      if (!payment) {
        return;
      }

      state.lastPaymentRecord = payment;
      state.paymentStatus = payment.status;
      persistPaymentState();

      if (isPendingPayment(payment.status)) {
        setFeedback('Resumed your pending M-Pesa payment. Complete the prompt on your phone if it is still active.', 'info', {
          title: 'Pending payment found'
        });
        await beginPolling(session);
      } else {
        await handlePaymentResolution(payment, payload?.order);
      }
    } catch (error) {
      console.warn('Pending payment resume warning:', error.message);
    }
  }

  function bindEvents() {
    const town = byId('town');
    const phone = byId('phone');
    const mpesaPhone = byId('mpesa-phone');
    const overlay = byId('confirm-overlay');
    const stkButton = byId('stk-push-btn');
    const placeOrderButton = byId('place-order-btn');
    const mobilePlaceOrderButton = byId('mobile-place-order');

    if (town) {
      town.addEventListener('change', () => {
        state.quote = null;
        updateOrderSummary();
        refreshQuote({ silent: true }).catch(() => {});
      });
    }

    if (phone) {
      phone.addEventListener('blur', () => {
        setFieldValidity('phone', isKenyanPhone(phone.value), 'Enter a valid Kenyan number (07XX or 01XX)');
        syncMpesaPhoneFromContact();
      });
    }

    if (mpesaPhone) {
      mpesaPhone.addEventListener('blur', () => {
        const valid = Boolean(normalizeMpesaMsisdn(mpesaPhone.value));
        mpesaPhone.classList.toggle('error', !valid);
        mpesaPhone.setAttribute('aria-invalid', valid ? 'false' : 'true');
      });
    }

    bindChoiceCards('[data-delivery-option]', 'deliveryOption', selectDelivery);
    bindChoiceCards('[data-payment-option]', 'paymentOption', selectPayment);

    if (stkButton) {
      stkButton.addEventListener('click', () => {
        startMpesaPayment();
      });
    }

    if (placeOrderButton) {
      placeOrderButton.addEventListener('click', () => {
        placeOrder(placeOrderButton);
      });
    }

    if (mobilePlaceOrderButton) {
      mobilePlaceOrderButton.addEventListener('click', () => {
        placeOrder(mobilePlaceOrderButton);
      });
    }

    ['first-name', 'last-name', 'address'].forEach((fieldId) => {
      const field = byId(fieldId);
      if (!field) {
        return;
      }

      field.addEventListener('blur', () => {
        const valid = String(field.value || '').trim().length > (fieldId === 'address' ? 5 : 0);
        setFieldValidity(fieldId, valid);
      });
    });

    if (overlay) {
      overlay.addEventListener('click', (event) => {
        if (event.target === overlay) {
          hideConfirmationOverlay();
        }
      });
      overlay.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          hideConfirmationOverlay();
        }
      });
    }
  }

  async function bootstrap() {
    try {
      await (helpers.ready || helpers.getClient?.());
    } catch (error) {
      console.error('Checkout bootstrap error:', error);
      return;
    }

    ensureCheckoutScaffold();
    state.cartItems = getCartItems();

    if (!state.cartItems.length) {
      window.location.href = 'cart.html';
      return;
    }

    restorePaymentState();
    renderOrderItems();
    selectPayment('mpesa');
    selectDelivery('standard');
    updateOrderSummary();
    bindEvents();
    await prefillFromProfile();
    await refreshQuote({ silent: true });
    await resumePendingPaymentIfNeeded();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
