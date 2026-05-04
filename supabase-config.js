const LEGACY_ALIAS_DOMAIN = 'jengosupplies.local';
const API_BASE_STORAGE_KEY = 'jengo_api_base_url';
let supabaseClient = window.supabaseClient || null;
let supabaseReadyPromise = null;

async function fetchPublicSupabaseConfig() {
  const response = await fetch(buildApiUrl('/api/config'));
  const payload = await response.json().catch(() => ({}));

  if (!response.ok || payload.ok === false) {
    throw new Error(payload.message || 'Could not load site configuration.');
  }

  if (!payload.supabaseUrl || !payload.supabasePublishableKey) {
    throw new Error('Supabase public configuration is missing from the server environment.');
  }

  return payload;
}

async function ensureSupabaseClient() {
  if (window.supabaseClient) {
    supabaseClient = window.supabaseClient;
    return supabaseClient;
  }

  if (!supabaseReadyPromise) {
    supabaseReadyPromise = (async () => {
      const payload = await fetchPublicSupabaseConfig();
      supabaseClient = window.supabase.createClient(payload.supabaseUrl, payload.supabasePublishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
      window.supabaseClient = supabaseClient;

      if (window.JengoSupabase) {
        window.JengoSupabase.supabase = supabaseClient;
      }

      return supabaseClient;
    })().catch((error) => {
      supabaseReadyPromise = null;
      throw error;
    });
  }

  return supabaseReadyPromise;
}

supabaseReadyPromise = ensureSupabaseClient();

if (!window.CartManager) {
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
      localStorage.setItem(this.key, JSON.stringify(normalizedCart));
    },

    add(newItem) {
      const normalized = this._normalizeItem(newItem);
      if (!normalized) {
        return false;
      }

      const cart = this.get();
      const index = cart.findIndex((item) => this._itemKey(item) === this._itemKey(normalized));
      const stockCap = this._resolveStockCap(index > -1 ? cart[index] : null, normalized);

      if (index > -1) {
        cart[index] = {
          ...cart[index],
          ...normalized,
          qty: cart[index].qty + normalized.qty
        };
        if (stockCap !== null) {
          cart[index].qty = Math.min(cart[index].qty, stockCap);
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
      document.querySelectorAll('#cart-count').forEach((el) => {
        el.textContent = totalQty;
        el.style.display = totalQty > 0 ? 'inline-flex' : 'none';
      });
    }
  };
}

function getCurrentPageName() {
  const path = window.location.pathname.split('/').filter(Boolean).pop();
  return path || 'index.html';
}

function sanitizeNextPath(rawPath) {
  const fallback = 'account.html';

  if (!rawPath) {
    return fallback;
  }

  try {
    const url = new URL(rawPath, window.location.origin);
    if (url.origin !== window.location.origin) {
      return fallback;
    }

    const filename = url.pathname.split('/').filter(Boolean).pop() || fallback;
    if (!/^[a-z0-9._-]+\.html$/i.test(filename)) {
      return fallback;
    }

    return `${filename}${url.search}${url.hash}`;
  } catch (error) {
    return fallback;
  }
}

function readStoredApiBaseUrl() {
  try {
    return localStorage.getItem(API_BASE_STORAGE_KEY) || '';
  } catch (_error) {
    return '';
  }
}

function normalizeApiBaseUrl(rawValue) {
  const trimmed = String(rawValue || '').trim();

  if (!trimmed) {
    return '';
  }

  try {
    const url = new URL(trimmed, window.location.origin);
    if (!/^https?:$/i.test(url.protocol)) {
      return '';
    }

    return url.href.replace(/\/+$/, '');
  } catch (_error) {
    return '';
  }
}

function getConfiguredApiBaseUrl() {
  const globalValue = window.JENGO_CONFIG?.apiBaseUrl || window.JENGO_API_BASE_URL || '';
  const metaValue = document.querySelector('meta[name="jengo-api-base"]')?.getAttribute('content') || '';
  return normalizeApiBaseUrl(globalValue || metaValue || readStoredApiBaseUrl());
}

function getDefaultApiBaseUrl() {
  const { protocol, hostname, port } = window.location;

  if (!/^https?:$/i.test(protocol)) {
    return '';
  }

  if (['localhost', '127.0.0.1'].includes(hostname) && port && port !== '3000') {
    return `${protocol}//${hostname}:3000`;
  }

  return '';
}

function getApiBaseUrl() {
  return getConfiguredApiBaseUrl() || getDefaultApiBaseUrl();
}

function buildApiUrl(rawPath = '') {
  const normalizedPath = `/${String(rawPath || '').replace(/^\/+/, '')}`;
  const apiBaseUrl = getApiBaseUrl();

  if (!apiBaseUrl) {
    return normalizedPath;
  }

  return new URL(normalizedPath.replace(/^\/+/, ''), `${apiBaseUrl}/`).toString();
}

function buildAuthPageUrl(mode = 'login', nextPath = 'account.html') {
  const params = new URLSearchParams();
  params.set('mode', mode === 'signup' ? 'signup' : 'login');
  params.set('next', sanitizeNextPath(nextPath));
  return `auth.html?${params.toString()}`;
}

function getAuthModeFromUrl() {
  return new URLSearchParams(window.location.search).get('mode') === 'signup' ? 'signup' : 'login';
}

function getPostAuthRedirect() {
  return sanitizeNextPath(new URLSearchParams(window.location.search).get('next'));
}

function isAdminProfile(profile) {
  return Boolean(profile && profile.is_admin === true && profile.is_active !== false);
}

async function resolvePostAuthRedirect(sessionOverride) {
  const requestedPath = getPostAuthRedirect();
  const session = sessionOverride || (await supabaseClient.auth.getSession()).data.session;

  if (!session?.user) {
    return requestedPath;
  }

  try {
    const profile = await ensureUserProfile(session.user);
    if (isAdminProfile(profile)) {
      return 'admin.html';
    }
    if (sanitizeNextPath(requestedPath) === 'admin.html') {
      return 'account.html';
    }
  } catch (error) {
    console.warn('Post-auth redirect warning:', error?.message || error);
  }

  return requestedPath;
}

function redirectTo(path) {
  window.location.href = path;
}

function redirectToAuthPage(mode = 'login', nextPath = 'account.html') {
  redirectTo(buildAuthPageUrl(mode, nextPath));
}

function normalizePhone(rawValue) {
  const digitsOnly = String(rawValue || '').replace(/\D/g, '');

  if (!digitsOnly) {
    return '';
  }

  if (digitsOnly.startsWith('254') && digitsOnly.length === 12) {
    return `0${digitsOnly.slice(3)}`;
  }

  if ((digitsOnly.startsWith('7') || digitsOnly.startsWith('1')) && digitsOnly.length === 9) {
    return `0${digitsOnly}`;
  }

  return digitsOnly;
}

function isKenyanPhone(rawValue) {
  return /^(07|01)\d{8}$/.test(normalizePhone(rawValue));
}

function buildLegacyAliasEmail(phone) {
  return `${normalizePhone(phone)}@${LEGACY_ALIAS_DOMAIN}`;
}

function isLegacyAliasEmail(email) {
  return String(email || '').toLowerCase().endsWith(`@${LEGACY_ALIAS_DOMAIN}`);
}

function titleCase(value) {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function switchAuthForm(targetFormId, shouldUpdateUrl = true, options = {}) {
  const authTabs = document.querySelectorAll('.auth-tab');
  const authForms = document.querySelectorAll('.auth-form');
  const shouldFocus = options.focus === true;

  authTabs.forEach((tab) => {
    const isActive = tab.dataset.target === targetFormId;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    tab.tabIndex = isActive ? 0 : -1;
  });

  authForms.forEach((form) => {
    const isActive = form.id === targetFormId;
    form.classList.toggle('active', isActive);
    form.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    if (isActive) {
      form.removeAttribute('hidden');
    } else {
      form.setAttribute('hidden', '');
    }
  });

  if (shouldUpdateUrl && getCurrentPageName() === 'auth.html') {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', targetFormId === 'form-register' ? 'signup' : 'login');
    window.history.replaceState({}, '', url.toString());
  }

  if (shouldFocus) {
    const activeForm = document.getElementById(targetFormId);
    const firstField = activeForm?.querySelector('input, select, textarea, button');
    firstField?.focus();
  }
}

function mapAuthFields() {
  const loginForm = document.getElementById('form-login');
  const registerForm = document.getElementById('form-register');

  if (loginForm) {
    const loginInputs = loginForm.querySelectorAll('.form-input');
    const identifierInput = loginInputs[0];
    const passwordInput = loginInputs[1];
    const label = identifierInput?.closest('.form-group')?.querySelector('label');

    if (identifierInput) {
      identifierInput.dataset.authLogin = 'true';
      identifierInput.type = 'text';
      identifierInput.placeholder = 'your@email.com or 07XX XXX XXX';
      identifierInput.setAttribute('autocomplete', 'username');
    }

    if (passwordInput) {
      passwordInput.dataset.authPassword = 'true';
      passwordInput.setAttribute('autocomplete', 'current-password');
    }

    if (label) {
      label.textContent = 'Email Address or Phone';
    }
  }

  if (registerForm) {
    const textInputs = Array.from(registerForm.querySelectorAll('.form-input[type="text"]'));
    const emailInput = registerForm.querySelector('.form-input[type="email"]');
    const phoneInput = registerForm.querySelector('.form-input[type="tel"]');
    const passwordInput = registerForm.querySelector('.form-input[type="password"]');

    if (textInputs[0]) {
      textInputs[0].dataset.authFirstName = 'true';
      textInputs[0].setAttribute('autocomplete', 'given-name');
    }

    if (textInputs[1]) {
      textInputs[1].dataset.authLastName = 'true';
      textInputs[1].setAttribute('autocomplete', 'family-name');
    }

    if (emailInput) {
      emailInput.dataset.authEmail = 'true';
      emailInput.setAttribute('autocomplete', 'email');
    }

    if (phoneInput) {
      phoneInput.dataset.authPhone = 'true';
      phoneInput.placeholder = '07XX XXX XXX';
      phoneInput.setAttribute('autocomplete', 'tel');
    }

    if (passwordInput) {
      passwordInput.dataset.authRegisterPassword = 'true';
      passwordInput.setAttribute('autocomplete', 'new-password');
    }
  }
}

function getFeedbackEl(form) {
  if (!form) {
    return null;
  }

  let feedback = form.querySelector('.auth-feedback');

  if (!feedback) {
    feedback = document.createElement('div');
    feedback.className = 'auth-feedback';
    feedback.style.cssText = 'display:none; margin-bottom:12px; border-radius:10px; padding:10px 12px; font-size:13px; line-height:1.4;';
    feedback.tabIndex = -1;
    feedback.setAttribute('aria-live', 'polite');
    feedback.setAttribute('aria-atomic', 'true');
    form.insertBefore(feedback, form.firstChild);
  }

  return feedback;
}

function setFormFeedback(form, message, tone) {
  const feedback = getFeedbackEl(form);
  if (!feedback) {
    return;
  }

  if (!message) {
    feedback.style.display = 'none';
    feedback.textContent = '';
    return;
  }

  const palette = {
    error: {
      background: 'rgba(196, 80, 26, 0.08)',
      color: '#9C3C10',
      border: '1px solid rgba(196, 80, 26, 0.18)'
    },
    success: {
      background: 'rgba(26, 92, 48, 0.08)',
      color: '#0F3B1E',
      border: '1px solid rgba(26, 92, 48, 0.18)'
    },
    info: {
      background: 'rgba(212, 160, 23, 0.12)',
      color: '#7A5A08',
      border: '1px solid rgba(212, 160, 23, 0.22)'
    }
  };

  const activePalette = palette[tone] || palette.info;
  feedback.style.display = 'block';
  feedback.style.background = activePalette.background;
  feedback.style.color = activePalette.color;
  feedback.style.border = activePalette.border;
  feedback.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  feedback.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
  feedback.textContent = message;
  feedback.focus();
}

function getLoginCandidates(identifier) {
  const trimmed = String(identifier || '').trim().toLowerCase();

  if (!trimmed) {
    return [];
  }

  if (trimmed.includes('@')) {
    return [trimmed];
  }

  if (isKenyanPhone(trimmed)) {
    return [buildLegacyAliasEmail(trimmed)];
  }

  return [trimmed];
}

async function upsertUserProfile(user, profileInput) {
  const profilePayload = {
    id: user.id,
    email: profileInput.email || (!isLegacyAliasEmail(user.email) ? user.email : null),
    first_name: titleCase(profileInput.first_name || ''),
    last_name: titleCase(profileInput.last_name || ''),
    phone: normalizePhone(profileInput.phone || '')
  };

  const { error } = await supabaseClient
    .from('profiles')
    .upsert([profilePayload], { onConflict: 'id' });

  return { error, profile: profilePayload };
}

async function fetchUserProfile(userId) {
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  return { data, error };
}

async function ensureUserProfile(user) {
  const existing = await fetchUserProfile(user.id);

  if (existing.data) {
    return existing.data;
  }

  if (existing.error && !String(existing.error.message || '').toLowerCase().includes('0 rows')) {
    return null;
  }

  const metadata = user.user_metadata || {};
  const fallbackProfile = {
    email: !isLegacyAliasEmail(user.email) ? user.email : '',
    first_name: metadata.first_name || metadata.firstName || '',
    last_name: metadata.last_name || metadata.lastName || '',
    phone: metadata.phone || ''
  };

  const upsertResult = await upsertUserProfile(user, fallbackProfile);
  return upsertResult.error ? null : upsertResult.profile;
}

function getPreferredContact(user, profile) {
  if (profile?.email) {
    return profile.email;
  }

  if (user?.email && !isLegacyAliasEmail(user.email)) {
    return user.email;
  }

  if (profile?.phone) {
    return profile.phone;
  }

  return '';
}

function isMissingSchemaError(error) {
  return error?.code === 'PGRST205'
    || /schema cache/i.test(String(error?.message || ''))
    || /could not find the table/i.test(String(error?.message || ''));
}

async function fetchStoreSettings() {
  const { data, error } = await supabaseClient
    .from('settings')
    .select('id, store_name, maintenance_mode')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return null;
    }

    console.warn('Settings fetch warning:', error.message);
    return null;
  }

  return data || null;
}

async function enforceActiveSession(sessionOverride) {
  const session = sessionOverride || (await supabaseClient.auth.getSession()).data.session;

  if (!session) {
    return { blocked: false, profile: null, session: null };
  }

  const profileResult = await fetchUserProfile(session.user.id);

  if (profileResult.error && !isMissingSchemaError(profileResult.error)) {
    console.warn('Profile guard warning:', profileResult.error.message);
  }

  if (profileResult.data && profileResult.data.is_active === false) {
    await supabaseClient.auth.signOut();
    return { blocked: true, profile: profileResult.data, session: null };
  }

  return { blocked: false, profile: profileResult.data || null, session };
}

function isMaintenanceExemptPage() {
  return ['auth.html', 'admin.html'].includes(getCurrentPageName());
}

function renderMaintenanceOverlay(storeName) {
  if (!document.body || document.body.dataset.maintenanceMounted === 'true') {
    return;
  }

  document.body.dataset.maintenanceMounted = 'true';
  document.body.style.overflow = 'hidden';

  const overlay = document.createElement('div');
  overlay.setAttribute('aria-live', 'polite');
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9999',
    'display:grid',
    'place-items:center',
    'padding:24px',
    'background:rgba(7,11,18,0.88)',
    'backdrop-filter:blur(18px)'
  ].join(';');

  overlay.innerHTML = `
    <div style="width:min(560px,100%);padding:32px;border-radius:28px;background:#fff;color:#1a1a18;box-shadow:0 24px 60px rgba(0,0,0,0.24);text-align:left;">
      <div style="display:inline-flex;align-items:center;justify-content:center;min-width:116px;padding:8px 14px;border-radius:999px;background:#f5e6dc;color:#9c3c10;font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">Maintenance Mode</div>
      <h1 style="margin:18px 0 10px;font-family:Syne,system-ui,sans-serif;font-size:clamp(2rem,4vw,2.8rem);line-height:1.02;">${storeName ? `${storeName} is temporarily offline` : 'The storefront is temporarily offline'}</h1>
      <p style="margin:0;color:#4a4a44;font-size:1rem;line-height:1.7;">The store team is making updates right now. Please check back shortly. Existing admins can still access <strong>admin.html</strong> and customer sign-in remains available on <strong>auth.html</strong>.</p>
    </div>
  `;

  document.body.appendChild(overlay);
}

async function initMaintenanceMode() {
  if (isMaintenanceExemptPage()) {
    return;
  }

  const settings = await fetchStoreSettings();
  if (settings?.maintenance_mode) {
    renderMaintenanceOverlay(settings.store_name || 'Jengo Supplies');
  }
}

function buildAbsoluteRedirectUrl(nextPath = 'account.html') {
  return new URL(sanitizeNextPath(nextPath), window.location.href).href;
}

async function handleRegisterSubmit(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const firstName = form.querySelector('[data-auth-first-name]')?.value.trim() || '';
  const lastName = form.querySelector('[data-auth-last-name]')?.value.trim() || '';
  const email = form.querySelector('[data-auth-email]')?.value.trim().toLowerCase() || '';
  const phone = form.querySelector('[data-auth-phone]')?.value.trim() || '';
  const password = form.querySelector('[data-auth-register-password]')?.value || '';

  setFormFeedback(form, '', '');

  if (!email) {
    setFormFeedback(form, 'Enter a valid email address to create your account.', 'error');
    return;
  }

  if (!isKenyanPhone(phone)) {
    setFormFeedback(form, 'Enter a valid Kenyan phone number in the format 07XX XXX XXX or 01XX XXX XXX.', 'error');
    return;
  }

  button.disabled = true;
  button.textContent = 'Creating Account...';

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: buildAbsoluteRedirectUrl(getPostAuthRedirect()),
        data: {
          first_name: titleCase(firstName),
          last_name: titleCase(lastName),
          phone: normalizePhone(phone)
        }
      }
    });

    if (error) {
      throw error;
    }

    if (data.user) {
      const profileResult = await upsertUserProfile(data.user, {
        email,
        first_name: firstName,
        last_name: lastName,
        phone
      });

      if (profileResult.error) {
        setFormFeedback(form, `Account created, but profile setup still needs the database SQL applied: ${profileResult.error.message}`, 'info');
      }
    }

    if (data.session) {
      redirectTo(await resolvePostAuthRedirect(data.session));
      return;
    }

    form.reset();
    mapAuthFields();
    setFormFeedback(form, 'Account created. Check your email for a confirmation link, then sign in.', 'success');
    switchAuthForm('form-login');
  } catch (error) {
    if (error?.status === 429 || /rate limit/i.test(error?.message || '')) {
      setFormFeedback(form, 'Too many account emails have been requested in a short time. Please wait a few minutes, then try again.', 'error');
      return;
    }

    if (error?.code === 'user_already_exists' || /already registered|already been registered/i.test(error?.message || '')) {
      setFormFeedback(form, 'That email already has an account. Sign in instead, or confirm the email if you just created it.', 'info');
      switchAuthForm('form-login');
      return;
    }

    setFormFeedback(form, `Registration failed: ${error.message}`, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Create Account';
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const identifier = form.querySelector('[data-auth-login]')?.value.trim() || '';
  const password = form.querySelector('[data-auth-password]')?.value || '';
  const candidates = getLoginCandidates(identifier);

  setFormFeedback(form, '', '');

  if (!candidates.length) {
    setFormFeedback(form, 'Enter your email address or phone number.', 'error');
    return;
  }

  button.disabled = true;
  button.textContent = 'Signing In...';

  try {
    let success = null;
    let lastError = null;

    for (const email of candidates) {
      const result = await supabaseClient.auth.signInWithPassword({ email, password });
      if (!result.error && result.data?.session) {
        success = result;
        break;
      }

      lastError = result.error;
    }

    if (!success) {
      throw lastError || new Error('Invalid login credentials.');
    }

    redirectTo(await resolvePostAuthRedirect(success.data.session));
  } catch (error) {
    if (error?.status === 429 || /rate limit/i.test(error?.message || '')) {
      setFormFeedback(form, 'Too many sign-in attempts were made just now. Please wait a minute, then try again.', 'error');
      return;
    }

    if (error?.code === 'email_not_confirmed' || /email not confirmed/i.test(error?.message || '')) {
      setFormFeedback(form, 'Your account exists, but your email address still needs to be confirmed. Open the Supabase confirmation email, then sign in again.', 'info');
      return;
    }

    setFormFeedback(form, `Login failed: ${error.message}`, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Secure Sign In';
  }
}

function bindAuthForms() {
  const loginForm = document.getElementById('form-login');
  const registerForm = document.getElementById('form-register');
  const authTabs = document.querySelectorAll('.auth-tab');

  if (!loginForm && !registerForm) {
    return;
  }

  mapAuthFields();
  switchAuthForm(getAuthModeFromUrl() === 'signup' ? 'form-register' : 'form-login', false);

  authTabs.forEach((tab) => {
    if (tab.dataset.authBound === 'true') {
      return;
    }

    tab.dataset.authBound = 'true';
    tab.addEventListener('click', () => {
      switchAuthForm(tab.dataset.target, true, { focus: true });
    });
    tab.addEventListener('keydown', (event) => {
      const tabs = Array.from(authTabs);
      const currentIndex = tabs.indexOf(tab);
      let nextIndex = null;

      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = (currentIndex + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = tabs.length - 1;
      }

      if (nextIndex === null) {
        return;
      }

      event.preventDefault();
      const nextTab = tabs[nextIndex];
      nextTab.focus();
      switchAuthForm(nextTab.dataset.target, true);
    });
  });

  if (registerForm && registerForm.dataset.authBound !== 'true') {
    registerForm.dataset.authBound = 'true';
    registerForm.addEventListener('submit', handleRegisterSubmit);
  }

  if (loginForm && loginForm.dataset.authBound !== 'true') {
    loginForm.dataset.authBound = 'true';
    loginForm.addEventListener('submit', handleLoginSubmit);
  }
}

function initAccountEntryPoints() {
  document.querySelectorAll('.open-auth').forEach((btn) => {
    btn.setAttribute('href', 'auth.html');

    if (btn.dataset.authBound === 'true') {
      return;
    }

    btn.dataset.authBound = 'true';
    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      const { data: { session } } = await supabaseClient.auth.getSession();

      if (session) {
        redirectTo(await resolvePostAuthRedirect(session));
        return;
      }

      redirectToAuthPage('login', 'account.html');
    });
  });
}

async function initAuthPage() {
  if (getCurrentPageName() !== 'auth.html') {
    return;
  }

  const destinationLabel = document.getElementById('auth-destination');
  if (destinationLabel) {
    destinationLabel.textContent = getPostAuthRedirect();
  }

  const { data: { session } } = await supabaseClient.auth.getSession();
  const activeState = await enforceActiveSession(session);

  if (activeState.blocked) {
    setFormFeedback(document.getElementById('form-login'), 'This account has been deactivated. Contact support if you believe this is a mistake.', 'error');
    bindAuthForms();
    return;
  }

  if (activeState.session) {
    redirectTo(await resolvePostAuthRedirect(activeState.session));
    return;
  }

  supabaseClient.auth.onAuthStateChange(async (event, nextSession) => {
    const guardState = await enforceActiveSession(nextSession);
    if (guardState.blocked) {
      return;
    }

    if (guardState.session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
      redirectTo(await resolvePostAuthRedirect(guardState.session));
    }
  });

  bindAuthForms();
}

function initGlobalSearch() {
  const searchInput = document.getElementById('global-search-input');
  const searchBtn = document.getElementById('global-search-btn');

  function doSearch() {
    const query = searchInput ? searchInput.value.trim() : '';
    if (query) {
      window.location.href = `products.html?q=${encodeURIComponent(query)}`;
    }
  }

  if (searchInput && searchBtn && searchBtn.dataset.searchBound !== 'true') {
    searchBtn.dataset.searchBound = 'true';
    searchBtn.addEventListener('click', (event) => {
      event.preventDefault();
      doSearch();
    });

    searchInput.addEventListener('keypress', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        doSearch();
      }
    });
  }
}

window.JengoSupabase = {
  supabase: supabaseClient,
  ready: supabaseReadyPromise,
  getClient: ensureSupabaseClient,
  normalizePhone,
  isKenyanPhone,
  buildLegacyAliasEmail,
  isLegacyAliasEmail,
  ensureUserProfile,
  fetchUserProfile,
  upsertUserProfile,
  getPreferredContact,
  sanitizeNextPath,
  getApiBaseUrl,
  buildApiUrl,
  buildAuthPageUrl,
  getPostAuthRedirect,
  resolvePostAuthRedirect,
  switchAuthForm,
  bindAuthForms,
  redirectToAuthPage,
  fetchStoreSettings
};

document.addEventListener('DOMContentLoaded', async () => {
  window.CartManager.updateCounter();
  initGlobalSearch();

  try {
    await ensureSupabaseClient();
  } catch (error) {
    console.error('Supabase bootstrap error:', error);
    return;
  }

  const sessionState = await enforceActiveSession();
  if (sessionState.blocked && getCurrentPageName() !== 'auth.html') {
    redirectTo(buildAuthPageUrl('login', 'index.html'));
    return;
  }
  initAccountEntryPoints();
  await initAuthPage();
  await initMaintenanceMode();
});
