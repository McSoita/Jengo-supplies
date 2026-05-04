const fs = require('fs/promises');
const path = require('path');
const express = require('express');
const dotenv = require('dotenv');
const legacyCatalog = require('./legacy-catalog.js');

// Keep committed env files safe and let developers store real secrets in .env.local.
dotenv.config({ path: path.join(__dirname, '.env.local') });
dotenv.config();

const app = express();
const ROOT_DIR = __dirname;

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const CORS_ALLOWED_ORIGINS = String(process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const DARAJA_ENVIRONMENT = String(process.env.DARAJA_ENVIRONMENT || 'sandbox').toLowerCase();
const DARAJA_CONSUMER_KEY = process.env.DARAJA_CONSUMER_KEY || '';
const DARAJA_CONSUMER_SECRET = process.env.DARAJA_CONSUMER_SECRET || '';
const DARAJA_SHORTCODE = String(process.env.DARAJA_SHORTCODE || '174379');
const DARAJA_PASSKEY = process.env.DARAJA_PASSKEY || '';
const DARAJA_TRANSACTION_TYPE = process.env.DARAJA_TRANSACTION_TYPE || 'CustomerPayBillOnline';
const CALLBACK_URL = `${PUBLIC_BASE_URL}/api/mpesa/callback`;
const NETLIFY_FUNCTION_API_PREFIX = '/.netlify/functions/api';
const LOCAL_PAYMENT_STORE_FILE = path.join(ROOT_DIR, 'data', 'payment-attempts.local.json');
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
const BULK_BREAKS = [
  { min: 50, pct: 0.12 },
  { min: 10, pct: 0.05 }
];

const tokenCache = {
  accessToken: null,
  expiresAt: 0
};

app.use((req, res, next) => {
  const origin = String(req.headers.origin || '').trim();
  const corsApplied = applyCorsHeaders(res, origin);

  if (req.method === 'OPTIONS') {
    res.sendStatus(origin && !corsApplied ? 403 : 204);
    return;
  }

  next();
});

app.use((req, _res, next) => {
  if (req.url === NETLIFY_FUNCTION_API_PREFIX || req.url.startsWith(`${NETLIFY_FUNCTION_API_PREFIX}/`)) {
    const suffix = req.url.slice(NETLIFY_FUNCTION_API_PREFIX.length);
    req.url = suffix ? `/api${suffix}` : '/api';
  }

  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

function toJsonResponse(res, status, payload) {
  res.status(status).json(payload);
}

function getOriginFromUrl(rawValue) {
  try {
    return new URL(String(rawValue || '').trim()).origin;
  } catch (_error) {
    return '';
  }
}

function isLocalBrowserOrigin(origin) {
  try {
    const url = new URL(origin);
    return ['localhost', '127.0.0.1'].includes(url.hostname);
  } catch (_error) {
    return false;
  }
}

function isAllowedCorsOrigin(origin) {
  if (!origin) {
    return true;
  }

  if (isLocalBrowserOrigin(origin)) {
    return true;
  }

  const publicOrigin = getOriginFromUrl(PUBLIC_BASE_URL);
  if (publicOrigin && origin === publicOrigin) {
    return true;
  }

  return CORS_ALLOWED_ORIGINS.includes(origin);
}

function applyCorsHeaders(res, origin) {
  if (!origin || !isAllowedCorsOrigin(origin)) {
    return false;
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  return true;
}

function darajaBaseUrl() {
  return DARAJA_ENVIRONMENT === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

function hasDarajaCredentials() {
  return Boolean(DARAJA_CONSUMER_KEY && DARAJA_CONSUMER_SECRET && DARAJA_SHORTCODE && DARAJA_PASSKEY);
}

function formatDarajaNetworkError(error, targetLabel) {
  const code = String(error?.cause?.code || error?.code || '').toUpperCase();

  if (code === 'EAI_AGAIN' || code === 'ENOTFOUND') {
    return `Could not reach ${targetLabel} because the hostname could not be resolved. Check your internet or DNS settings and try again.`;
  }

  if (code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT') {
    return `Connection to ${targetLabel} timed out. Check your internet connection and try again.`;
  }

  if (code === 'ECONNRESET' || code === 'ECONNREFUSED') {
    return `Connection to ${targetLabel} was interrupted. Try again in a moment.`;
  }

  return error?.message || `Could not reach ${targetLabel}.`;
}

function isPendingStatus(status) {
  return ['pending', 'stk_sent', 'querying'].includes(String(status || '').toLowerCase());
}

function normalizeMsisdn(rawValue) {
  const digits = String(rawValue || '').replace(/\D/g, '');

  if (!digits) {
    return '';
  }

  if (digits.startsWith('254') && digits.length === 12) {
    return digits;
  }

  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }

  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }

  return '';
}

function darajaTimestamp(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');

  return `${year}${month}${day}${hours}${minutes}${seconds}`;
}

function darajaPassword(timestamp) {
  return Buffer.from(`${DARAJA_SHORTCODE}${DARAJA_PASSKEY}${timestamp}`).toString('base64');
}

function sanitizePaymentRecord(record) {
  if (!record) {
    return null;
  }

  return {
    orderId: record.orderId || null,
    orderRef: record.orderRef || null,
    amount: record.amount || null,
    phone: record.phone || null,
    checkoutRequestId: record.checkoutRequestId || null,
    merchantRequestId: record.merchantRequestId || null,
    status: record.status || 'pending',
    resultCode: record.resultCode ?? null,
    resultDesc: record.resultDesc || null,
    mpesaReceiptNumber: record.mpesaReceiptNumber || null,
    transactionDate: record.transactionDate || null,
    callbackReceivedAt: record.callbackReceivedAt || null,
    initiatedAt: record.initiatedAt || null,
    updatedAt: record.updatedAt || null,
    warning: record.warning || null
  };
}

function paymentStatusFromResultCode(resultCode, resultDesc = '') {
  const code = String(resultCode ?? '');
  const text = String(resultDesc || '').toLowerCase();

  if (code === '0') {
    return 'paid';
  }

  if (code === '1032' || text.includes('cancel')) {
    return 'cancelled';
  }

  if (code === '1037' || text.includes('timeout')) {
    return 'timeout';
  }

  return 'failed';
}

function hasSupabaseAdmin() {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabaseClientKey() {
  return SUPABASE_PUBLISHABLE_KEY || SUPABASE_SERVICE_ROLE_KEY;
}

function hasSupabaseCommerceAccess() {
  return Boolean(SUPABASE_URL && getSupabaseClientKey());
}

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getBearerToken(req) {
  const header = String(req.headers.authorization || '').trim();
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : '';
}

function normalizeLocalPhone(rawValue) {
  const digits = String(rawValue || '').replace(/\D/g, '');

  if (!digits) {
    return '';
  }

  if (digits.startsWith('254') && digits.length === 12) {
    return `0${digits.slice(3)}`;
  }

  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `0${digits}`;
  }

  return digits;
}

function isKenyanLocalPhone(rawValue) {
  return /^(07|01)\d{8}$/.test(normalizeLocalPhone(rawValue));
}

function normalizeDeliveryType(rawValue) {
  return String(rawValue || '').trim().toLowerCase() === 'express' ? 'express' : 'standard';
}

function normalizeTownKey(rawValue) {
  return String(rawValue || '').trim().toLowerCase();
}

function normalizeOrderPaymentMethod(rawValue) {
  const value = String(rawValue || '').trim().toLowerCase();
  if (['mpesa', 'card', 'bank', 'pod'].includes(value)) {
    return value;
  }
  return '';
}

function resolveBulkUnitPrice(basePrice, qty) {
  const price = Math.max(0, Number(basePrice || 0));
  const quantity = Math.max(1, Number(qty || 1));

  for (const level of BULK_BREAKS) {
    if (quantity >= level.min) {
      return Number((price * (1 - level.pct)).toFixed(2));
    }
  }

  return Number(price.toFixed(2));
}

function buildInitialOrderState(paymentMethod) {
  if (paymentMethod === 'mpesa') {
    return {
      status: 'Awaiting Payment',
      payment_status: 'pending',
      payment_channel: 'daraja'
    };
  }

  if (paymentMethod === 'pod') {
    return {
      status: 'Confirmed',
      payment_status: 'pending_manual',
      payment_channel: 'pod'
    };
  }

  return {
    status: 'Pending Confirmation',
    payment_status: 'pending_manual',
    payment_channel: paymentMethod
  };
}

async function parseJsonResponse(response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (_error) {
    return text;
  }
}

function buildSupabasePreferHeader(baseValue = '', additions = []) {
  const values = String(baseValue || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  additions.forEach((value) => {
    if (value && !values.includes(value)) {
      values.push(value);
    }
  });

  return values.join(',');
}

function parseContentRangeCount(value) {
  const match = String(value || '').match(/\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

async function supabaseRestFetch(pathname, authHeaders, options = {}) {
  const {
    method = 'GET',
    query = {},
    headers = {},
    body
  } = options;

  const url = new URL(pathname, SUPABASE_URL);
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, value);
    }
  });

  const requestHeaders = {
    ...authHeaders,
    ...headers
  };

  let payloadBody = body;
  if (body !== undefined && body !== null && !Buffer.isBuffer(body) && typeof body !== 'string') {
    requestHeaders['Content-Type'] = requestHeaders['Content-Type'] || 'application/json';
    payloadBody = JSON.stringify(body);
  }

  const response = await fetch(url.toString(), {
    method,
    headers: requestHeaders,
    body: payloadBody
  });
  const payload = await parseJsonResponse(response);

  if (!response.ok) {
    const message =
      payload?.message ||
      payload?.error_description ||
      payload?.hint ||
      payload?.details ||
      payload?.error ||
      response.statusText ||
      'Supabase request failed.';
    const error = createHttpError(response.status, message);
    error.payload = payload;
    throw error;
  }

  return { response, payload };
}

async function supabaseAdminFetch(pathname, options = {}) {
  if (!hasSupabaseAdmin()) {
    throw createHttpError(503, 'Supabase service role key is missing from the server environment.');
  }

  return supabaseRestFetch(pathname, {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
  }, options);
}

async function supabaseAdminRequest(pathname, options = {}) {
  const { payload } = await supabaseAdminFetch(pathname, options);
  return payload;
}

async function supabaseClientFetch(pathname, options = {}) {
  const apiKey = getSupabaseClientKey();
  if (!SUPABASE_URL || !apiKey) {
    throw createHttpError(503, 'Supabase client access is not configured on the server.');
  }

  return supabaseRestFetch(pathname, {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`
  }, options);
}

async function supabaseClientRequest(pathname, options = {}) {
  const { payload } = await supabaseClientFetch(pathname, options);
  return payload;
}

async function supabaseUserFetch(pathname, accessToken, options = {}) {
  const apiKey = getSupabaseClientKey();
  if (!SUPABASE_URL || !apiKey) {
    throw createHttpError(503, 'Supabase client access is not configured on the server.');
  }
  if (!accessToken) {
    throw createHttpError(401, 'Please sign in before continuing.');
  }

  return supabaseRestFetch(pathname, {
    apikey: apiKey,
    Authorization: `Bearer ${accessToken}`
  }, options);
}

async function supabaseUserRequest(pathname, accessToken, options = {}) {
  const { payload } = await supabaseUserFetch(pathname, accessToken, options);
  return payload;
}

async function supabaseAdminList(pathname, options = {}) {
  const page = Math.max(1, Number(options.page || 1));
  const pageSize = Math.max(1, Math.min(100, Number(options.pageSize || 10)));
  const offset = (page - 1) * pageSize;
  const headers = {
    ...options.headers,
    Prefer: buildSupabasePreferHeader(options.headers?.Prefer, ['count=exact'])
  };
  const query = {
    ...(options.query || {}),
    limit: String(pageSize),
    offset: String(offset)
  };

  const { response, payload } = await supabaseAdminFetch(pathname, {
    ...options,
    headers,
    query
  });

  const count = parseContentRangeCount(response.headers.get('content-range'));
  const items = Array.isArray(payload) ? payload : [];

  return {
    data: items,
    count: Number.isFinite(count) ? count : items.length,
    page,
    pageSize
  };
}

function mapPaymentRecord(row) {
  if (!row) {
    return null;
  }

  return {
    orderId: row.order_id || null,
    orderRef: row.order_ref || null,
    amount: row.amount || null,
    phone: row.phone || null,
    checkoutRequestId: row.checkout_request_id || null,
    merchantRequestId: row.merchant_request_id || null,
    status: row.status || 'pending',
    resultCode: row.result_code ?? null,
    resultDesc: row.result_desc || null,
    mpesaReceiptNumber: row.mpesa_receipt_number || null,
    transactionDate: row.transaction_date || null,
    callbackReceivedAt: row.callback_received_at || null,
    initiatedAt: row.initiated_at || null,
    updatedAt: row.updated_at || null,
    warning: row.warning || null
  };
}

function buildPaymentRecordRow(record) {
  return {
    checkout_request_id: record.checkoutRequestId,
    order_id: record.orderId || null,
    order_ref: record.orderRef || null,
    provider: 'daraja',
    amount: Number(record.amount || 0),
    phone: record.phone || null,
    merchant_request_id: record.merchantRequestId || null,
    status: record.status || 'pending',
    result_code: record.resultCode ?? null,
    result_desc: record.resultDesc || null,
    mpesa_receipt_number: record.mpesaReceiptNumber || null,
    transaction_date: record.transactionDate || null,
    callback_received_at: record.callbackReceivedAt || null,
    initiated_at: record.initiatedAt || null,
    warning: record.warning || null
  };
}

function paymentRecordTimestamp(record) {
  return Date.parse(
    record?.updatedAt ||
    record?.callbackReceivedAt ||
    record?.initiatedAt ||
    0
  ) || 0;
}

function normalizeLocalPaymentRecord(record, fallback = null) {
  const merged = {
    ...(fallback || {}),
    ...(record || {})
  };
  const sanitized = sanitizePaymentRecord(merged) || {};

  return {
    ...sanitized,
    amount: merged.amount === null || merged.amount === undefined || merged.amount === ''
      ? null
      : Number(merged.amount),
    initiatedAt: merged.initiatedAt || fallback?.initiatedAt || null,
    updatedAt: merged.updatedAt || fallback?.updatedAt || null,
    warning: merged.warning || null
  };
}

async function readLocalPaymentRecords() {
  try {
    const raw = await fs.readFile(LOCAL_PAYMENT_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map((record) => normalizeLocalPaymentRecord(record))
      .filter((record) => record?.checkoutRequestId);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

async function writeLocalPaymentRecords(records) {
  await fs.mkdir(path.dirname(LOCAL_PAYMENT_STORE_FILE), { recursive: true });
  await fs.writeFile(
    LOCAL_PAYMENT_STORE_FILE,
    `${JSON.stringify(records, null, 2)}\n`,
    'utf8'
  );
}

async function upsertLocalPaymentRecord(record) {
  if (!record?.checkoutRequestId) {
    return record;
  }

  const records = await readLocalPaymentRecords();
  const index = records.findIndex((item) => item.checkoutRequestId === record.checkoutRequestId);
  const current = index > -1 ? records[index] : null;
  const next = normalizeLocalPaymentRecord({
    ...current,
    ...record,
    initiatedAt: record.initiatedAt || current?.initiatedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }, current);

  if (index > -1) {
    records[index] = next;
  } else {
    records.push(next);
  }

  records.sort((left, right) => paymentRecordTimestamp(right) - paymentRecordTimestamp(left));
  await writeLocalPaymentRecords(records);
  return next;
}

async function findLocalPaymentRecordByCheckoutRequestId(checkoutRequestId) {
  if (!checkoutRequestId) {
    return null;
  }

  const records = await readLocalPaymentRecords();
  return records.find((record) => record.checkoutRequestId === checkoutRequestId) || null;
}

async function findLocalPaymentRecordByOrderId(orderId) {
  if (!orderId) {
    return null;
  }

  const records = await readLocalPaymentRecords();
  return records
    .filter((record) => String(record.orderId || '') === String(orderId))
    .sort((left, right) => paymentRecordTimestamp(right) - paymentRecordTimestamp(left))[0] || null;
}

async function upsertPaymentRecord(record) {
  if (!record?.checkoutRequestId) {
    return record;
  }

  if (!hasSupabaseAdmin()) {
    return upsertLocalPaymentRecord(record);
  }

  const rows = await supabaseAdminRequest('/rest/v1/payment_attempts', {
    method: 'POST',
    query: {
      on_conflict: 'checkout_request_id',
      select: '*'
    },
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation'
    },
    body: [buildPaymentRecordRow(record)]
  });

  return mapPaymentRecord(Array.isArray(rows) ? rows[0] : rows);
}

async function findPaymentRecordByCheckoutRequestId(checkoutRequestId) {
  if (!checkoutRequestId) {
    return null;
  }

  if (!hasSupabaseAdmin()) {
    return findLocalPaymentRecordByCheckoutRequestId(checkoutRequestId);
  }

  const rows = await supabaseAdminRequest('/rest/v1/payment_attempts', {
    query: {
      select: '*',
      checkout_request_id: `eq.${checkoutRequestId}`,
      limit: '1'
    }
  });

  return mapPaymentRecord(Array.isArray(rows) ? rows[0] : rows);
}

async function updatePaymentRecord(checkoutRequestId, patch) {
  const current = (await findPaymentRecordByCheckoutRequestId(checkoutRequestId)) || {
    checkoutRequestId
  };
  const nextPatch = typeof patch === 'function' ? patch(current) : patch;
  return upsertPaymentRecord({
    ...current,
    ...nextPatch,
    checkoutRequestId
  });
}

async function findPaymentRecordByOrderId(orderId) {
  if (!orderId) {
    return null;
  }

  if (!hasSupabaseAdmin()) {
    return findLocalPaymentRecordByOrderId(orderId);
  }

  const rows = await supabaseAdminRequest('/rest/v1/payment_attempts', {
    query: {
      select: '*',
      order_id: `eq.${orderId}`,
      order: 'updated_at.desc',
      limit: '1'
    }
  });

  return mapPaymentRecord(Array.isArray(rows) ? rows[0] : rows);
}

async function requireAuthenticatedUser(req) {
  const apiKey = getSupabaseClientKey();
  if (!SUPABASE_URL || !apiKey) {
    throw createHttpError(503, 'Supabase client access is not configured on the server.');
  }

  const accessToken = getBearerToken(req);
  if (!accessToken) {
    throw createHttpError(401, 'Please sign in before continuing.');
  }

  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${accessToken}`
    }
  });
  const payload = await parseJsonResponse(response);

  if (!response.ok || !payload?.id) {
    throw createHttpError(401, 'Your session has expired. Please sign in again and retry.');
  }

  return payload;
}

async function fetchProfileById(userId, select = '*') {
  const rows = await supabaseAdminRequest('/rest/v1/profiles', {
    query: {
      select,
      id: `eq.${userId}`,
      limit: '1'
    }
  });

  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function requireAdminUser(req) {
  const user = await requireAuthenticatedUser(req);
  const profile = await fetchProfileById(user.id, 'id,email,first_name,last_name,is_admin,is_active');

  if (!profile || profile.is_admin !== true || profile.is_active === false) {
    throw createHttpError(403, 'Admin access is required for this action.');
  }

  return { user, profile };
}

function validateDeliveryDetails(rawDetails) {
  const details = rawDetails && typeof rawDetails === 'object' ? rawDetails : {};

  const normalized = {
    first_name: String(details.first_name || '').trim(),
    last_name: String(details.last_name || '').trim(),
    phone: normalizeLocalPhone(details.phone || ''),
    email: String(details.email || '').trim(),
    address: String(details.address || '').trim(),
    town: normalizeTownKey(details.town || ''),
    landmark: String(details.landmark || '').trim(),
    notes: String(details.notes || '').trim(),
    delivery_type: normalizeDeliveryType(details.delivery_type || details.deliveryType || 'standard')
  };

  if (!normalized.first_name) {
    throw createHttpError(400, 'Please enter your first name.');
  }

  if (!normalized.last_name) {
    throw createHttpError(400, 'Please enter your last name.');
  }

  if (!isKenyanLocalPhone(normalized.phone)) {
    throw createHttpError(400, 'Enter a valid Kenyan phone number.');
  }

  if (!normalized.address || normalized.address.length <= 5) {
    throw createHttpError(400, 'Please enter your delivery address.');
  }

  if (!normalized.town) {
    throw createHttpError(400, 'Please select your delivery area.');
  }

  return normalized;
}

function resolveDatabaseProductId(item) {
  const direct = Number(item?.product_id);
  if (Number.isFinite(direct) && direct > 0) {
    return direct;
  }

  const key = String(item?.catalog_key || '');
  const match = key.match(/^db-(\d+)$/i);
  return match ? Number(match[1]) : null;
}

function resolveLegacyProduct(item) {
  const explicitLegacyId = Number(item?.legacy_id);
  if (Number.isFinite(explicitLegacyId) && explicitLegacyId > 0) {
    return legacyCatalog.getByLegacyId(explicitLegacyId);
  }

  const catalogKey = String(item?.catalog_key || '');
  const keyMatch = catalogKey.match(/^legacy-(\d+)$/i);
  if (keyMatch) {
    return legacyCatalog.getByLegacyId(Number(keyMatch[1]));
  }

  const itemId = Number(item?.id);
  if (Number.isFinite(itemId) && itemId > 0 && !item?.product_id) {
    const byId = legacyCatalog.getByLegacyId(itemId);
    if (byId) {
      return byId;
    }
  }

  if (item?.name) {
    return legacyCatalog.getByName(item.name);
  }

  return null;
}

async function fetchProductsByIds(ids) {
  const uniqueIds = Array.from(new Set(
    (Array.isArray(ids) ? ids : [])
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0)
  ));

  if (!uniqueIds.length) {
    return new Map();
  }

  const requester = hasSupabaseAdmin() ? supabaseAdminRequest : supabaseClientRequest;
  const data = await requester('/rest/v1/products', {
    query: {
      select: 'id,name,price,discount_price,stock_quantity,status',
      id: `in.(${uniqueIds.join(',')})`
    }
  });

  return new Map(
    (Array.isArray(data) ? data : []).map((product) => [Number(product.id), product])
  );
}

async function buildOrderQuote(payload = {}) {
  const cartItems = Array.isArray(payload.cartItems) ? payload.cartItems : [];
  if (!cartItems.length) {
    throw createHttpError(400, 'Your cart is empty.');
  }

  const requestedDbIds = cartItems
    .map((item) => resolveDatabaseProductId(item))
    .filter((value) => Number.isFinite(value) && value > 0);
  const dbProductsById = await fetchProductsByIds(requestedDbIds);

  const normalizedItems = cartItems.map((item, index) => {
    const quantity = Math.max(1, Math.floor(Number(item?.qty || 1)));
    const variant = String(item?.variant || 'Standard').trim() || 'Standard';
    const dbId = resolveDatabaseProductId(item);
    const dbProduct = dbId ? dbProductsById.get(dbId) : null;
    const legacyProduct = dbProduct ? legacyCatalog.getByName(dbProduct.name) : resolveLegacyProduct(item);

    if (!dbProduct && !legacyProduct) {
      throw createHttpError(400, `${item?.name || 'An item in your cart'} could not be matched to the catalog anymore.`);
    }

    const sourceName = dbProduct?.name || legacyProduct.name || item.name || 'Product';
    const basePrice = Number(dbProduct?.discount_price || dbProduct?.price || legacyProduct?.discountPrice || legacyProduct?.price || 0);
    const regularPrice = Number(dbProduct?.price || legacyProduct?.regularPrice || basePrice);
    const stockQuantity = Math.max(0, Number(dbProduct?.stock_quantity || legacyProduct?.stock_quantity || legacyCatalog.defaultStockFor(index)));
    const status = String(dbProduct?.status || legacyProduct?.status || 'active').trim().toLowerCase();

    if (status !== 'active') {
      throw createHttpError(400, `${sourceName} is no longer available for checkout.`);
    }

    if (stockQuantity < quantity) {
      throw createHttpError(400, `${sourceName} only has ${stockQuantity} left in stock.`);
    }

    const unitPrice = resolveBulkUnitPrice(basePrice, quantity);

    return {
      id: dbId || Number(legacyProduct?.legacyId || item?.id || index),
      product_id: dbId || null,
      legacy_id: dbId ? Number(legacyProduct?.legacyId || item?.legacy_id || 0) || null : Number(legacyProduct?.legacyId || item?.legacy_id || item?.id || 0) || null,
      catalog_key: dbId ? `db-${dbId}` : `legacy-${legacyProduct?.legacyId || item?.id || index}`,
      name: sourceName,
      brand: legacyProduct?.brand || String(item?.brand || '').trim() || 'Jengo Supplies',
      category: legacyProduct?.category || legacyProduct?.cat || '',
      unit: legacyProduct?.unit || String(item?.unit || '').trim() || 'item',
      variant,
      qty: quantity,
      price: basePrice,
      oldPrice: regularPrice > basePrice ? regularPrice : null,
      unit_price: unitPrice,
      line_total: Number((unitPrice * quantity).toFixed(2)),
      stock_quantity: stockQuantity,
      source: dbId ? 'database' : 'legacy'
    };
  });

  const subtotal = Number(normalizedItems.reduce((sum, item) => sum + item.line_total, 0).toFixed(2));
  const vat = Number((subtotal * 0.16).toFixed(2));
  const town = normalizeTownKey(payload.town || payload.deliveryDetails?.town || '');
  const deliveryType = normalizeDeliveryType(payload.deliveryType || payload.deliveryDetails?.delivery_type || 'standard');
  const baseDeliveryFee = DELIVERY_FEES[town] || 0;
  const freeStandardDelivery = subtotal >= FREE_DELIVERY_THRESHOLD || FREE_ZONES.includes(town);
  const standardDeliveryFee = town ? (freeStandardDelivery ? 0 : baseDeliveryFee) : 0;
  const expressFee = deliveryType === 'express' ? EXPRESS_DELIVERY_CHARGE : 0;
  const deliveryFee = standardDeliveryFee + expressFee;

  return {
    items: normalizedItems,
    itemCount: normalizedItems.reduce((sum, item) => sum + item.qty, 0),
    subtotal,
    vat,
    town,
    deliveryType,
    standardDeliveryFee,
    expressFee,
    deliveryFee,
    freeStandardDelivery,
    total: Number((subtotal + vat + deliveryFee).toFixed(2))
  };
}

async function fetchOrderByIdForUser(orderId, userId, accessToken = '') {
  const query = {
    select: '*',
    id: `eq.${orderId}`,
    user_id: `eq.${userId}`
  };
  const data = hasSupabaseAdmin()
    ? await supabaseAdminRequest('/rest/v1/orders', { query })
    : await supabaseUserRequest('/rest/v1/orders', accessToken, { query });

  return Array.isArray(data) && data.length ? data[0] : null;
}

async function createOrderDraftForUser(user, payload = {}, accessToken = '') {
  const paymentMethod = normalizeOrderPaymentMethod(payload.paymentMethod);
  if (!paymentMethod) {
    throw createHttpError(400, 'Select a valid payment method before placing the order.');
  }

  const deliveryDetails = validateDeliveryDetails(payload.deliveryDetails || {});
  const quote = await buildOrderQuote({
    cartItems: payload.cartItems,
    town: deliveryDetails.town,
    deliveryType: deliveryDetails.delivery_type
  });
  const orderState = buildInitialOrderState(paymentMethod);
  const paymentPhone = paymentMethod === 'mpesa'
    ? normalizeMsisdn(payload.mpesaPhone || deliveryDetails.phone)
    : deliveryDetails.phone;

  const orderRequest = hasSupabaseAdmin()
    ? supabaseAdminRequest
    : (pathname, options) => supabaseUserRequest(pathname, accessToken, options);

  const orderRows = await orderRequest('/rest/v1/orders', {
    method: 'POST',
    query: {
      select: '*'
    },
    headers: {
      Prefer: 'return=representation'
    },
    body: [{
      user_id: user.id,
      subtotal: quote.subtotal,
      vat: quote.vat,
      delivery_fee: quote.deliveryFee,
      total: quote.total,
      payment_method: paymentMethod,
      status: orderState.status,
      payment_status: orderState.payment_status,
      payment_channel: orderState.payment_channel,
      payment_phone: paymentPhone || null,
      delivery_details: deliveryDetails,
      items: quote.items
    }]
  });

  const order = Array.isArray(orderRows) ? orderRows[0] : orderRows;
  if (!order?.id) {
    throw createHttpError(500, 'The order could not be created.');
  }

  const orderItems = quote.items.map((item) => ({
    order_id: order.id,
    product_id: Number.isFinite(Number(item.product_id)) ? Number(item.product_id) : null,
    legacy_id: Number.isFinite(Number(item.legacy_id)) ? Number(item.legacy_id) : null,
    catalog_key: item.catalog_key || null,
    product_name: item.name || null,
    qty: Number(item.qty || 1),
    unit_price: Number(item.unit_price || 0),
    variant_selected: item.variant || 'Standard'
  }));

  if (orderItems.length && hasSupabaseAdmin()) {
    await supabaseAdminRequest('/rest/v1/order_items', {
      method: 'POST',
      headers: {
        Prefer: 'return=minimal'
      },
      body: orderItems
    });
  }

  return { order, quote };
}

function normalizeStatus(value) {
  return String(value || '').trim().toLowerCase();
}

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_error) {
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
    } catch (_error) {
      return {};
    }
  }

  return {};
}

function parsePage(value, fallback = 1) {
  const page = Number(value);
  return Number.isFinite(page) && page >= 1 ? Math.floor(page) : fallback;
}

function parsePageSize(value, fallback = 10) {
  const size = Number(value);
  if (!Number.isFinite(size) || size < 1) {
    return fallback;
  }
  return Math.min(100, Math.floor(size));
}

function paginateCollection(items, page = 1, pageSize = 10) {
  const totalItems = Array.isArray(items) ? items.length : 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: (items || []).slice(start, start + pageSize),
    pagination: {
      page: safePage,
      pageSize,
      totalItems,
      totalPages,
      hasPrev: safePage > 1,
      hasNext: safePage < totalPages
    }
  };
}

function buildOrderRef(order) {
  if (order?.order_ref) {
    return order.order_ref;
  }

  const id = String(order?.id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
  return id ? `JNG-${id}` : 'Order';
}

function getProfileName(profile) {
  return [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim();
}

function getCustomerSummary(order, profile) {
  const delivery = toObject(order?.delivery_details);
  return {
    name: getProfileName(profile)
      || [delivery.first_name, delivery.last_name].filter(Boolean).join(' ').trim()
      || 'Unknown Customer',
    email: profile?.email || delivery.email || 'No email saved',
    phone: profile?.phone || delivery.phone || 'No phone saved',
    address: delivery.address || 'No address saved',
    town: delivery.town || 'No town saved'
  };
}

function isCancelledAdminOrder(order) {
  const status = normalizeStatus(order?.status);
  const payment = normalizeStatus(order?.payment_status);
  return status === 'cancelled'
    || status === 'payment failed'
    || payment === 'cancelled'
    || payment === 'failed'
    || payment === 'timeout';
}

function isCompletedAdminOrder(order) {
  const status = normalizeStatus(order?.status);
  const payment = normalizeStatus(order?.payment_status);
  if (isCancelledAdminOrder(order)) {
    return false;
  }
  return status === 'delivered' || payment === 'paid';
}

function isPendingAdminOrder(order) {
  return !isCompletedAdminOrder(order) && !isCancelledAdminOrder(order);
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
    return new Intl.DateTimeFormat('en-KE', { month: 'short', year: 'numeric' }).format(
      new Date(`${year}-${month}-01T00:00:00Z`)
    );
  }

  if (granularity === 'week') {
    const start = new Date(`${key}T00:00:00Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    const shortDate = new Intl.DateTimeFormat('en-KE', { month: 'short', day: 'numeric' });
    return `${shortDate.format(start)} - ${shortDate.format(end)}`;
  }

  return new Intl.DateTimeFormat('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(new Date(`${key}T00:00:00Z`));
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeCatalogName(value) {
  if (legacyCatalog && typeof legacyCatalog.normalizeName === 'function') {
    return legacyCatalog.normalizeName(value);
  }

  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getSuggestedStockLevel(index) {
  if (legacyCatalog && typeof legacyCatalog.defaultStockFor === 'function') {
    return Math.max(0, Number(legacyCatalog.defaultStockFor(index) || 0));
  }

  return 8 + ((Number(index || 0) * 7) % 21);
}

function buildOrderLineItems(order, orderItemsByOrderId = new Map(), productsById = new Map()) {
  const inlineItems = toArray(order?.items);
  if (inlineItems.length) {
    return inlineItems.map((item) => ({
      name: item.name || `Product #${item.id || item.product_id || 'Unknown'}`,
      qty: Number(item.qty || item.quantity || 1),
      price: Number(item.price || item.unit_price || 0),
      variant: item.variant || item.variant_selected || 'Standard',
      product_id: item.product_id || item.id || null
    }));
  }

  return (orderItemsByOrderId.get(String(order?.id || '')) || []).map((item) => ({
    name: item.product_name || productsById.get(String(item.product_id || ''))?.name || `Product #${item.product_id || 'Unknown'}`,
    qty: Number(item.qty || 1),
    price: Number(item.unit_price || 0),
    variant: item.variant_selected || 'Standard',
    product_id: item.product_id || null
  }));
}

async function fetchAdminSettings() {
  const rows = await supabaseAdminRequest('/rest/v1/settings', {
    query: {
      select: '*',
      id: 'eq.1',
      limit: '1'
    }
  });

  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function fetchAdminCategories() {
  const rows = await supabaseAdminRequest('/rest/v1/categories', {
    query: {
      select: '*',
      order: 'name.asc'
    }
  });

  return Array.isArray(rows) ? rows : [];
}

async function fetchAdminProducts() {
  const rows = await supabaseAdminRequest('/rest/v1/products', {
    query: {
      select: '*,categories(id,name,slug,image_url)',
      order: 'created_at.desc'
    }
  });

  return (Array.isArray(rows) ? rows : []).map((product) => ({
    ...product,
    image_urls: toArray(product.image_urls),
    categories: Array.isArray(product.categories) ? product.categories[0] || null : product.categories || null
  }));
}

async function fetchAdminProfiles() {
  const rows = await supabaseAdminRequest('/rest/v1/profiles', {
    query: {
      select: '*',
      order: 'created_at.desc'
    }
  });

  return Array.isArray(rows) ? rows : [];
}

async function fetchAdminOrders() {
  const rows = await supabaseAdminRequest('/rest/v1/orders', {
    query: {
      select: '*',
      order: 'created_at.desc'
    }
  });

  return (Array.isArray(rows) ? rows : []).map((order) => ({
    ...order,
    delivery_details: toObject(order.delivery_details),
    items: toArray(order.items)
  }));
}

async function fetchAdminOrderItems(orderIds = []) {
  const normalizedIds = Array.from(new Set(
    (Array.isArray(orderIds) ? orderIds : [])
      .map((value) => String(value || '').trim())
      .filter(Boolean)
  ));

  if (!normalizedIds.length) {
    return [];
  }

  const rows = await supabaseAdminRequest('/rest/v1/order_items', {
    query: {
      select: '*',
      order_id: `in.(${normalizedIds.join(',')})`,
      order: 'created_at.desc'
    }
  });

  return Array.isArray(rows) ? rows : [];
}

async function fetchAdminReviews() {
  const rows = await supabaseAdminRequest('/rest/v1/reviews', {
    query: {
      select: '*',
      order: 'created_at.desc'
    }
  });

  return Array.isArray(rows) ? rows : [];
}

function buildUserOrderStats(orders) {
  const stats = new Map();

  (orders || []).forEach((order) => {
    const key = String(order.user_id || '');
    const current = stats.get(key) || { count: 0, totalSpent: 0, orders: [] };
    current.count += 1;
    current.totalSpent += Number(order.total || 0);
    current.orders.push(order);
    stats.set(key, current);
  });

  return stats;
}

function enrichOrdersForAdmin(orders, profilesById, orderItemsByOrderId = new Map(), productsById = new Map()) {
  return (orders || []).map((order) => {
    const profile = profilesById.get(String(order.user_id || '')) || null;
    return {
      ...order,
      customer_profile: profile,
      customer_summary: getCustomerSummary(order, profile),
      line_items: buildOrderLineItems(order, orderItemsByOrderId, productsById)
    };
  });
}

function buildAdminAnalytics(orders, profiles) {
  const salesBuckets = new Map();
  const quantities = new Map();
  const statusCounts = new Map();
  const userBuckets = new Map();

  (orders || []).forEach((order) => {
    if (isCompletedAdminOrder(order)) {
      ['day', 'week', 'month'].forEach((granularity) => {
        const key = getPeriodKey(order.created_at, granularity);
        const bucketKey = `${granularity}:${key}`;
        salesBuckets.set(bucketKey, (salesBuckets.get(bucketKey) || 0) + Number(order.total || 0));
      });
    }

    const statusLabel = order.status || 'Unknown';
    statusCounts.set(statusLabel, (statusCounts.get(statusLabel) || 0) + 1);

    if (!isCancelledAdminOrder(order)) {
      buildOrderLineItems(order).forEach((item) => {
        const name = item.name || `Product #${item.product_id || 'Unknown'}`;
        quantities.set(name, (quantities.get(name) || 0) + Number(item.qty || 1));
      });
    }
  });

  (profiles || []).forEach((profile) => {
    const key = getPeriodKey(profile.created_at, 'week');
    userBuckets.set(key, (userBuckets.get(key) || 0) + 1);
  });

  const salesFor = (granularity) => {
    const prefix = `${granularity}:`;
    const keys = Array.from(salesBuckets.keys())
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length))
      .sort();

    return {
      labels: keys.map((key) => formatPeriodLabel(key, granularity)),
      values: keys.map((key) => Number((salesBuckets.get(`${granularity}:${key}`) || 0).toFixed(2)))
    };
  };

  const topProducts = Array.from(quantities.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const orderStatuses = Array.from(statusCounts.entries()).sort((a, b) => b[1] - a[1]);
  const userKeys = Array.from(userBuckets.keys()).sort();

  return {
    sales: {
      day: salesFor('day'),
      week: salesFor('week'),
      month: salesFor('month')
    },
    topProducts: {
      labels: topProducts.map(([name]) => name),
      values: topProducts.map(([, value]) => value)
    },
    orderStatuses: {
      labels: orderStatuses.map(([label]) => label),
      values: orderStatuses.map(([, value]) => value)
    },
    userRegistrations: {
      labels: userKeys.map((key) => formatPeriodLabel(key, 'week')),
      values: userKeys.map((key) => userBuckets.get(key))
    }
  };
}

async function loadAdminBootstrapData() {
  const [settings, categories, products, orders, profiles] = await Promise.all([
    fetchAdminSettings(),
    fetchAdminCategories(),
    fetchAdminProducts(),
    fetchAdminOrders(),
    fetchAdminProfiles()
  ]);

  const categoryCounts = new Map();
  products.forEach((product) => {
    const key = String(product.category_id || '');
    categoryCounts.set(key, (categoryCounts.get(key) || 0) + 1);
  });

  const lowStockThreshold = Number(settings?.low_stock_threshold ?? 5);
  const totalRevenue = orders
    .filter((order) => isCompletedAdminOrder(order))
    .reduce((sum, order) => sum + Number(order.total || 0), 0);
  const pendingOrders = orders.filter((order) => isPendingAdminOrder(order)).length;
  const outOfStockProducts = products.filter((product) => Number(product.stock_quantity || 0) <= 0).length;
  const lowStockProducts = products
    .filter((product) => Number(product.stock_quantity || 0) < lowStockThreshold)
    .sort((a, b) => Number(a.stock_quantity || 0) - Number(b.stock_quantity || 0))
    .slice(0, 8);

  const profilesById = new Map((profiles || []).map((profile) => [String(profile.id), profile]));
  const recentOrders = orders
    .slice(0, 10)
    .map((order) => ({
      ...order,
      customer_summary: getCustomerSummary(order, profilesById.get(String(order.user_id || '')) || null)
    }));

  return {
    settings,
    categories: categories.map((category) => ({
      ...category,
      product_count: categoryCounts.get(String(category.id)) || 0
    })),
    overview: {
      metrics: {
        totalProducts: products.length,
        registeredUsers: profiles.length,
        allOrders: orders.length,
        totalRevenue,
        pendingOrders,
        outOfStockProducts
      },
      recentOrders,
      lowStockProducts
    },
    analytics: buildAdminAnalytics(orders, profiles)
  };
}
async function startMpesaPaymentForUser(userId, orderId, phone, accessToken = '') {
  const order = await fetchOrderByIdForUser(orderId, userId, accessToken);

  if (!order) {
    throw createHttpError(404, 'That order could not be found for your account.');
  }

  const paymentMethod = normalizeOrderPaymentMethod(order.payment_method);
  if (paymentMethod && paymentMethod !== 'mpesa') {
    throw createHttpError(400, 'This order was not created for M-Pesa payment.');
  }

  const payment = await initiateStkPush({
    amount: order.total,
    phone: phone || order.payment_phone || order.delivery_details?.phone || '',
    orderId: order.id,
    orderRef: order.order_ref || `JNG-${String(order.id).slice(0, 8).toUpperCase()}`,
    description: 'Jengo Supplies order'
  });

  if (hasSupabaseAdmin()) {
    await patchSupabaseOrder(payment);
  }

  const refreshedOrder = await fetchOrderByIdForUser(orderId, userId, accessToken);
  return {
    order: refreshedOrder || order,
    payment
  };
}

function callbackMetadataToObject(items = []) {
  return (items || []).reduce((acc, item) => {
    if (!item || typeof item.Name !== 'string') {
      return acc;
    }

    acc[item.Name] = item.Value;
    return acc;
  }, {});
}

function buildSupabaseOrderPatch(record) {
  if (!record || !record.orderId) {
    return null;
  }

  const shared = {
    payment_phone: record.phone || null,
    payment_channel: 'daraja',
    payment_reference: record.mpesaReceiptNumber || null,
    payment_meta: {
      checkout_request_id: record.checkoutRequestId || null,
      merchant_request_id: record.merchantRequestId || null,
      result_code: record.resultCode ?? null,
      result_desc: record.resultDesc || null,
      mpesa_receipt_number: record.mpesaReceiptNumber || null,
      transaction_date: record.transactionDate || null,
      callback_received_at: record.callbackReceivedAt || null,
      initiated_at: record.initiatedAt || null,
      updated_at: record.updatedAt || null
    },
    mpesa_checkout_request_id: record.checkoutRequestId || null,
    mpesa_merchant_request_id: record.merchantRequestId || null
  };

  if (record.status === 'paid') {
    return {
      ...shared,
      status: 'Confirmed',
      payment_status: 'paid'
    };
  }

  if (record.status === 'cancelled') {
    return {
      ...shared,
      status: 'Payment Failed',
      payment_status: 'cancelled'
    };
  }

  if (record.status === 'timeout' || record.status === 'failed') {
    return {
      ...shared,
      status: 'Payment Failed',
      payment_status: record.status
    };
  }

  return {
    ...shared,
    status: 'Awaiting Payment',
    payment_status: record.status || 'pending'
  };
}

async function patchSupabaseOrder(record) {
  const patch = buildSupabaseOrderPatch(record);

  if (!patch || !SUPABASE_SERVICE_ROLE_KEY) {
    return false;
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(record.orderId)}`,
    {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(patch)
    }
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Supabase sync failed: ${body || response.statusText}`);
  }

  return true;
}

async function getDarajaAccessToken() {
  if (tokenCache.accessToken && Date.now() < tokenCache.expiresAt) {
    return tokenCache.accessToken;
  }

  const credentials = Buffer.from(`${DARAJA_CONSUMER_KEY}:${DARAJA_CONSUMER_SECRET}`).toString('base64');
  let response;

  try {
    response = await fetch(
      `${darajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: {
          Authorization: `Basic ${credentials}`
        }
      }
    );
  } catch (error) {
    throw new Error(formatDarajaNetworkError(error, 'the Safaricom Daraja token service'));
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.errorMessage || payload.error_description || 'Could not get Daraja access token.');
  }

  const expiresIn = Number(payload.expires_in || 3599);
  tokenCache.accessToken = payload.access_token;
  tokenCache.expiresAt = Date.now() + Math.max(30000, (expiresIn - 60) * 1000);
  return tokenCache.accessToken;
}

async function postToDaraja(endpoint, payload) {
  const accessToken = await getDarajaAccessToken();
  let response;

  try {
    response = await fetch(`${darajaBaseUrl()}${endpoint}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
  } catch (error) {
    throw new Error(formatDarajaNetworkError(error, 'the Safaricom Daraja API'));
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.errorMessage ||
      result.ResponseDescription ||
      result.errorCode ||
      response.statusText ||
      'Daraja request failed.'
    );
  }

  return result;
}

async function initiateStkPush({ amount, phone, orderId, orderRef, description }) {
  const msisdn = normalizeMsisdn(phone);

  if (!msisdn) {
    throw new Error('Enter a valid Kenyan M-Pesa number.');
  }

  if (!orderId || !orderRef) {
    throw new Error('Create the order first before requesting payment.');
  }

  const amountValue = Math.max(1, Math.round(Number(amount || 0)));
  const timestamp = darajaTimestamp();
  const payload = {
    BusinessShortCode: DARAJA_SHORTCODE,
    Password: darajaPassword(timestamp),
    Timestamp: timestamp,
    TransactionType: DARAJA_TRANSACTION_TYPE,
    Amount: amountValue,
    PartyA: msisdn,
    PartyB: DARAJA_SHORTCODE,
    PhoneNumber: msisdn,
    CallBackURL: CALLBACK_URL,
    AccountReference: String(orderRef).slice(0, 20),
    TransactionDesc: String(description || 'Jengo Supplies order').slice(0, 32)
  };

  const result = await postToDaraja('/mpesa/stkpush/v1/processrequest', payload);

  if (String(result.ResponseCode || '') !== '0') {
    throw new Error(result.ResponseDescription || 'Daraja rejected the STK push request.');
  }

  const warning = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(PUBLIC_BASE_URL)
    ? 'Callback URL is local, so live callback delivery may fail. Status polling is enabled as a fallback.'
    : null;

  return upsertPaymentRecord({
    orderId,
    orderRef,
    amount: amountValue,
    phone: msisdn,
    checkoutRequestId: result.CheckoutRequestID,
    merchantRequestId: result.MerchantRequestID,
    status: 'stk_sent',
    resultCode: result.ResponseCode,
    resultDesc: result.ResponseDescription,
    initiatedAt: new Date().toISOString(),
    warning
  });
}

async function queryStkPushStatus(checkoutRequestId) {
  const existing = await findPaymentRecordByCheckoutRequestId(checkoutRequestId);

  if (!existing) {
    throw new Error('Payment request not found.');
  }

  const timestamp = darajaTimestamp();
  const payload = {
    BusinessShortCode: DARAJA_SHORTCODE,
    Password: darajaPassword(timestamp),
    Timestamp: timestamp,
    CheckoutRequestID: checkoutRequestId
  };

  await updatePaymentRecord(checkoutRequestId, { status: 'querying' });

  const result = await postToDaraja('/mpesa/stkpushquery/v1/query', payload);
  const status = paymentStatusFromResultCode(result.ResultCode, result.ResultDesc);

  const record = await updatePaymentRecord(checkoutRequestId, {
    resultCode: result.ResultCode,
    resultDesc: result.ResultDesc,
    status
  });

  if (record.orderId && SUPABASE_SERVICE_ROLE_KEY) {
    try {
      await patchSupabaseOrder(record);
    } catch (error) {
      record.warning = error.message;
      await upsertPaymentRecord(record);
    }
  }

  return record;
}

async function handleMpesaCallback(payload) {
  const callback = payload?.Body?.stkCallback;

  if (!callback?.CheckoutRequestID) {
    throw new Error('Invalid callback payload.');
  }

  const metadata = callbackMetadataToObject(callback.CallbackMetadata?.Item);
  const status = paymentStatusFromResultCode(callback.ResultCode, callback.ResultDesc);

  const record = await updatePaymentRecord(callback.CheckoutRequestID, (current) => ({
    ...current,
    merchantRequestId: callback.MerchantRequestID || current.merchantRequestId || null,
    status,
    resultCode: callback.ResultCode,
    resultDesc: callback.ResultDesc,
    mpesaReceiptNumber: metadata.MpesaReceiptNumber || current.mpesaReceiptNumber || null,
    transactionDate: metadata.TransactionDate || current.transactionDate || null,
    amount: metadata.Amount || current.amount || null,
    phone: metadata.PhoneNumber || current.phone || null,
    callbackReceivedAt: new Date().toISOString()
  }));

  if (record.orderId && SUPABASE_SERVICE_ROLE_KEY) {
    await patchSupabaseOrder(record);
  }

  return record;
}

app.get('/api/admin/bootstrap', async (req, res) => {
  try {
    await requireAdminUser(req);
    const payload = await loadAdminBootstrapData();
    return toJsonResponse(res, 200, {
      ok: true,
      ...payload
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/products', async (req, res) => {
  try {
    await requireAdminUser(req);

    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const stock = String(req.query.stock || 'all').trim().toLowerCase();
    const sort = String(req.query.sort || 'newest').trim().toLowerCase();
    const page = parsePage(req.query.page, 1);
    const pageSize = parsePageSize(req.query.pageSize, 10);
    const products = await fetchAdminProducts();

    const filtered = products.filter((product) => {
      const matchesSearch = !search
        || `${product.name || ''} ${product.description || ''}`.toLowerCase().includes(search);
      const matchesCategory = !category || String(product.category_id || '') === category;
      const quantity = Number(product.stock_quantity || 0);
      const matchesStock = stock === 'all'
        ? true
        : stock === 'in'
          ? quantity > 0
          : quantity <= 0;
      return matchesSearch && matchesCategory && matchesStock;
    });

    filtered.sort((a, b) => {
      switch (sort) {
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

    const paged = paginateCollection(filtered, page, pageSize);
    return toJsonResponse(res, 200, {
      ok: true,
      items: paged.items,
      pagination: paged.pagination
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/admin/products', async (req, res) => {
  try {
    await requireAdminUser(req);

    const payload = {
      name: String(req.body?.name || '').trim(),
      description: String(req.body?.description || '').trim(),
      price: Number(req.body?.price),
      discount_price: req.body?.discount_price === '' || req.body?.discount_price === null || req.body?.discount_price === undefined
        ? null
        : Number(req.body.discount_price),
      stock_quantity: Math.max(0, Math.floor(Number(req.body?.stock_quantity || 0))),
      category_id: req.body?.category_id === '' || req.body?.category_id === null || req.body?.category_id === undefined
        ? null
        : Number(req.body.category_id),
      status: String(req.body?.status || 'active').trim().toLowerCase() === 'inactive' ? 'inactive' : 'active',
      image_urls: toArray(req.body?.image_urls).filter(Boolean)
    };

    if (!payload.name || !payload.description) {
      throw createHttpError(400, 'Name and description are required.');
    }

    if (!Number.isFinite(payload.price) || payload.price < 0) {
      throw createHttpError(400, 'Enter a valid product price.');
    }

    if (payload.discount_price !== null && (!Number.isFinite(payload.discount_price) || payload.discount_price < 0)) {
      throw createHttpError(400, 'Enter a valid discount price.');
    }

    if (payload.discount_price !== null && payload.discount_price > payload.price) {
      throw createHttpError(400, 'Discount price cannot be higher than the regular price.');
    }

    const rows = await supabaseAdminRequest('/rest/v1/products', {
      method: 'POST',
      query: { select: '*' },
      headers: { Prefer: 'return=representation' },
      body: [payload]
    });

    return toJsonResponse(res, 201, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.patch('/api/admin/products/:productId', async (req, res) => {
  try {
    await requireAdminUser(req);

    const payload = {
      name: String(req.body?.name || '').trim(),
      description: String(req.body?.description || '').trim(),
      price: Number(req.body?.price),
      discount_price: req.body?.discount_price === '' || req.body?.discount_price === null || req.body?.discount_price === undefined
        ? null
        : Number(req.body.discount_price),
      stock_quantity: Math.max(0, Math.floor(Number(req.body?.stock_quantity || 0))),
      category_id: req.body?.category_id === '' || req.body?.category_id === null || req.body?.category_id === undefined
        ? null
        : Number(req.body.category_id),
      status: String(req.body?.status || 'active').trim().toLowerCase() === 'inactive' ? 'inactive' : 'active',
      image_urls: toArray(req.body?.image_urls).filter(Boolean)
    };

    if (!payload.name || !payload.description) {
      throw createHttpError(400, 'Name and description are required.');
    }

    if (!Number.isFinite(payload.price) || payload.price < 0) {
      throw createHttpError(400, 'Enter a valid product price.');
    }

    if (payload.discount_price !== null && (!Number.isFinite(payload.discount_price) || payload.discount_price < 0)) {
      throw createHttpError(400, 'Enter a valid discount price.');
    }

    if (payload.discount_price !== null && payload.discount_price > payload.price) {
      throw createHttpError(400, 'Discount price cannot be higher than the regular price.');
    }

    const rows = await supabaseAdminRequest(`/rest/v1/products?id=eq.${encodeURIComponent(req.params.productId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: payload
    });

    return toJsonResponse(res, 200, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.delete('/api/admin/products/:productId', async (req, res) => {
  try {
    await requireAdminUser(req);
    await supabaseAdminRequest(`/rest/v1/products?id=eq.${encodeURIComponent(req.params.productId)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
    return toJsonResponse(res, 200, { ok: true });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/admin/import-legacy-products', async (req, res) => {
  try {
    await requireAdminUser(req);

    const desiredCategories = Object.entries(legacyCatalog.categoryLabels || {}).map(([slug, name]) => ({ slug, name }));
    if (desiredCategories.length) {
      await supabaseAdminRequest('/rest/v1/categories', {
        method: 'POST',
        query: { on_conflict: 'slug', select: '*' },
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: desiredCategories.map((item) => ({
          name: item.name,
          slug: item.slug
        }))
      });
    }

    const [categories, existingProducts] = await Promise.all([
      fetchAdminCategories(),
      fetchAdminProducts()
    ]);
    const categoryBySlug = new Map(categories.map((category) => [String(category.slug || ''), category.id]));
    const existingByName = new Map(existingProducts.map((product) => [normalizeCatalogName(product.name), product]));

    const rowsToInsert = [];
    let alreadyPresent = 0;

    (legacyCatalog.products || []).forEach((item, index) => {
      if (existingByName.has(normalizeCatalogName(item.name))) {
        alreadyPresent += 1;
        return;
      }

      rowsToInsert.push({
        name: item.name,
        description: item.description || `${item.name} is available from Jengo Supplies.`,
        price: Number(item.price || 0),
        discount_price: item.discountPrice ? Number(item.discountPrice) : null,
        stock_quantity: getSuggestedStockLevel(index),
        category_id: categoryBySlug.get(item.category) || null,
        image_urls: item.image ? [item.image] : [],
        status: 'active'
      });
    });

    if (rowsToInsert.length) {
      await supabaseAdminRequest('/rest/v1/products', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: rowsToInsert
      });
    }

    return toJsonResponse(res, 200, {
      ok: true,
      imported: rowsToInsert.length,
      alreadyPresent
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/orders', async (req, res) => {
  try {
    await requireAdminUser(req);

    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toLowerCase();
    const from = String(req.query.from || '').trim();
    const to = String(req.query.to || '').trim();
    const page = parsePage(req.query.page, 1);
    const pageSize = parsePageSize(req.query.pageSize, 10);

    const [orders, profiles] = await Promise.all([
      fetchAdminOrders(),
      fetchAdminProfiles()
    ]);
    const profilesById = new Map(profiles.map((profile) => [String(profile.id), profile]));

    const filtered = orders.filter((order) => {
      const summary = getCustomerSummary(order, profilesById.get(String(order.user_id || '')) || null);
      const haystack = [
        buildOrderRef(order),
        summary.name,
        summary.email,
        summary.phone,
        order.payment_reference || ''
      ].join(' ').toLowerCase();
      const orderDate = String(order.created_at || '').slice(0, 10);

      const matchesSearch = !search || haystack.includes(search);
      const matchesStatus = !status || normalizeStatus(order.status) === status;
      const matchesFrom = !from || (orderDate && orderDate >= from);
      const matchesTo = !to || (orderDate && orderDate <= to);
      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });

    const paged = paginateCollection(filtered, page, pageSize);
    const orderIds = paged.items.map((order) => order.id).filter(Boolean);
    const orderItems = await fetchAdminOrderItems(orderIds);
    const orderItemsByOrderId = new Map();
    orderItems.forEach((item) => {
      const key = String(item.order_id || '');
      if (!orderItemsByOrderId.has(key)) {
        orderItemsByOrderId.set(key, []);
      }
      orderItemsByOrderId.get(key).push(item);
    });

    const enriched = enrichOrdersForAdmin(paged.items, profilesById, orderItemsByOrderId);
    return toJsonResponse(res, 200, {
      ok: true,
      items: enriched,
      pagination: paged.pagination
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/orders/:orderId', async (req, res) => {
  try {
    await requireAdminUser(req);

    const rows = await supabaseAdminRequest('/rest/v1/orders', {
      query: {
        select: '*',
        id: `eq.${req.params.orderId}`,
        limit: '1'
      }
    });
    const order = Array.isArray(rows) && rows.length ? {
      ...rows[0],
      delivery_details: toObject(rows[0].delivery_details),
      items: toArray(rows[0].items)
    } : null;

    if (!order) {
      throw createHttpError(404, 'Order not found.');
    }

    const [profile, orderItems] = await Promise.all([
      fetchProfileById(order.user_id),
      fetchAdminOrderItems([order.id])
    ]);
    const productIds = orderItems
      .map((item) => Number(item.product_id))
      .filter((value) => Number.isFinite(value) && value > 0);
    const products = await fetchProductsByIds(productIds);
    const orderItemsByOrderId = new Map([[String(order.id), orderItems]]);
    const enriched = enrichOrdersForAdmin([order], new Map([[String(profile?.id || ''), profile]]), orderItemsByOrderId, products)[0];

    return toJsonResponse(res, 200, {
      ok: true,
      item: enriched
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.patch('/api/admin/orders/:orderId/status', async (req, res) => {
  try {
    await requireAdminUser(req);
    const nextStatus = String(req.body?.status || '').trim();
    if (!nextStatus) {
      throw createHttpError(400, 'A status value is required.');
    }

    const rows = await supabaseAdminRequest(`/rest/v1/orders?id=eq.${encodeURIComponent(req.params.orderId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: { status: nextStatus }
    });

    return toJsonResponse(res, 200, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/users', async (req, res) => {
  try {
    await requireAdminUser(req);

    const search = String(req.query.search || '').trim().toLowerCase();
    const page = parsePage(req.query.page, 1);
    const pageSize = parsePageSize(req.query.pageSize, 10);
    const [profiles, orders] = await Promise.all([
      fetchAdminProfiles(),
      fetchAdminOrders()
    ]);
    const statsByUserId = buildUserOrderStats(orders);

    const filtered = profiles.filter((profile) => {
      const haystack = [
        getProfileName(profile),
        profile.email || '',
        profile.phone || ''
      ].join(' ').toLowerCase();
      return !search || haystack.includes(search);
    }).map((profile) => {
      const stats = statsByUserId.get(String(profile.id || '')) || { count: 0, totalSpent: 0 };
      return {
        ...profile,
        order_count: stats.count || 0,
        total_spent: Number(stats.totalSpent || 0)
      };
    });

    const paged = paginateCollection(filtered, page, pageSize);
    return toJsonResponse(res, 200, {
      ok: true,
      items: paged.items,
      pagination: paged.pagination
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/users/:userId', async (req, res) => {
  try {
    await requireAdminUser(req);
    const profile = await fetchProfileById(req.params.userId);
    if (!profile) {
      throw createHttpError(404, 'User not found.');
    }

    const orders = await supabaseAdminRequest('/rest/v1/orders', {
      query: {
        select: '*',
        user_id: `eq.${req.params.userId}`,
        order: 'created_at.desc'
      }
    });
    const normalizedOrders = (Array.isArray(orders) ? orders : []).map((order) => ({
      ...order,
      delivery_details: toObject(order.delivery_details),
      items: toArray(order.items)
    }));
    const orderItems = await fetchAdminOrderItems(normalizedOrders.map((order) => order.id));
    const orderItemsByOrderId = new Map();
    orderItems.forEach((item) => {
      const key = String(item.order_id || '');
      if (!orderItemsByOrderId.has(key)) {
        orderItemsByOrderId.set(key, []);
      }
      orderItemsByOrderId.get(key).push(item);
    });
    const productIds = orderItems
      .map((item) => Number(item.product_id))
      .filter((value) => Number.isFinite(value) && value > 0);
    const productsById = await fetchProductsByIds(productIds);
    const enrichedOrders = enrichOrdersForAdmin(
      normalizedOrders,
      new Map([[String(profile.id), profile]]),
      orderItemsByOrderId,
      productsById
    );

    return toJsonResponse(res, 200, {
      ok: true,
      profile,
      stats: {
        count: normalizedOrders.length,
        totalSpent: normalizedOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
        orders: enrichedOrders
      }
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.patch('/api/admin/users/:userId/admin', async (req, res) => {
  try {
    const { user } = await requireAdminUser(req);
    if (String(user.id) === String(req.params.userId)) {
      throw createHttpError(400, 'You cannot change your own admin access here.');
    }

    const rows = await supabaseAdminRequest(`/rest/v1/profiles?id=eq.${encodeURIComponent(req.params.userId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: { is_admin: Boolean(req.body?.is_admin) }
    });

    return toJsonResponse(res, 200, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.patch('/api/admin/users/:userId/status', async (req, res) => {
  try {
    const { user } = await requireAdminUser(req);
    if (String(user.id) === String(req.params.userId)) {
      throw createHttpError(400, 'You cannot deactivate your own account here.');
    }

    const rows = await supabaseAdminRequest(`/rest/v1/profiles?id=eq.${encodeURIComponent(req.params.userId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: { is_active: Boolean(req.body?.is_active) }
    });

    return toJsonResponse(res, 200, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/categories', async (req, res) => {
  try {
    await requireAdminUser(req);
    const [categories, products] = await Promise.all([
      fetchAdminCategories(),
      fetchAdminProducts()
    ]);
    const counts = new Map();
    products.forEach((product) => {
      const key = String(product.category_id || '');
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    return toJsonResponse(res, 200, {
      ok: true,
      items: categories.map((category) => ({
        ...category,
        product_count: counts.get(String(category.id)) || 0
      }))
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/admin/categories', async (req, res) => {
  try {
    await requireAdminUser(req);
    const name = String(req.body?.name || '').trim();
    const slug = slugify(req.body?.slug || name);
    const imageUrl = String(req.body?.image_url || '').trim() || null;

    if (!name) {
      throw createHttpError(400, 'Category name is required.');
    }

    const rows = await supabaseAdminRequest('/rest/v1/categories', {
      method: 'POST',
      query: { select: '*' },
      headers: { Prefer: 'return=representation' },
      body: [{
        name,
        slug,
        image_url: imageUrl
      }]
    });

    return toJsonResponse(res, 201, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.patch('/api/admin/categories/:categoryId', async (req, res) => {
  try {
    await requireAdminUser(req);
    const name = String(req.body?.name || '').trim();
    const slug = slugify(req.body?.slug || name);
    const imageUrl = String(req.body?.image_url || '').trim() || null;

    if (!name) {
      throw createHttpError(400, 'Category name is required.');
    }

    const rows = await supabaseAdminRequest(`/rest/v1/categories?id=eq.${encodeURIComponent(req.params.categoryId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        name,
        slug,
        image_url: imageUrl
      }
    });

    return toJsonResponse(res, 200, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.delete('/api/admin/categories/:categoryId', async (req, res) => {
  try {
    await requireAdminUser(req);
    await supabaseAdminRequest(`/rest/v1/categories?id=eq.${encodeURIComponent(req.params.categoryId)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
    return toJsonResponse(res, 200, { ok: true });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/reviews', async (req, res) => {
  try {
    await requireAdminUser(req);

    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim().toLowerCase();
    const page = parsePage(req.query.page, 1);
    const pageSize = parsePageSize(req.query.pageSize, 10);

    const [reviews, products, profiles] = await Promise.all([
      fetchAdminReviews(),
      fetchAdminProducts(),
      fetchAdminProfiles()
    ]);
    const productsById = new Map(products.map((product) => [String(product.id), product]));
    const profilesById = new Map(profiles.map((profile) => [String(profile.id), profile]));

    const filtered = reviews.filter((review) => {
      const profile = profilesById.get(String(review.user_id || '')) || null;
      const product = productsById.get(String(review.product_id || '')) || null;
      const reviewerName = getProfileName(profile) || 'Anonymous Reviewer';
      const haystack = [
        product?.name || '',
        reviewerName,
        profile?.email || '',
        review.review_text || ''
      ].join(' ').toLowerCase();
      const matchesSearch = !search || haystack.includes(search);
      const matchesStatus = status === 'all'
        ? true
        : status === 'approved'
          ? review.is_approved === true
          : review.is_approved !== true;
      return matchesSearch && matchesStatus;
    }).map((review) => ({
      ...review,
      products: productsById.get(String(review.product_id || '')) || null,
      profiles: profilesById.get(String(review.user_id || '')) || null
    }));

    const paged = paginateCollection(filtered, page, pageSize);
    return toJsonResponse(res, 200, {
      ok: true,
      items: paged.items,
      pagination: paged.pagination
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.patch('/api/admin/reviews/:reviewId/approval', async (req, res) => {
  try {
    await requireAdminUser(req);
    const rows = await supabaseAdminRequest(`/rest/v1/reviews?id=eq.${encodeURIComponent(req.params.reviewId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        is_approved: Boolean(req.body?.is_approved)
      }
    });

    return toJsonResponse(res, 200, {
      ok: true,
      item: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.delete('/api/admin/reviews/:reviewId', async (req, res) => {
  try {
    await requireAdminUser(req);
    await supabaseAdminRequest(`/rest/v1/reviews?id=eq.${encodeURIComponent(req.params.reviewId)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    });
    return toJsonResponse(res, 200, { ok: true });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/analytics', async (req, res) => {
  try {
    await requireAdminUser(req);
    const [orders, profiles] = await Promise.all([
      fetchAdminOrders(),
      fetchAdminProfiles()
    ]);
    return toJsonResponse(res, 200, {
      ok: true,
      analytics: buildAdminAnalytics(orders, profiles)
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/admin/settings', async (req, res) => {
  try {
    await requireAdminUser(req);
    return toJsonResponse(res, 200, {
      ok: true,
      settings: await fetchAdminSettings()
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.put('/api/admin/settings', async (req, res) => {
  try {
    await requireAdminUser(req);
    const payload = {
      id: 1,
      store_name: String(req.body?.store_name || '').trim() || 'Jengo Supplies',
      contact_email: String(req.body?.contact_email || '').trim() || 'orders@jengosupplies.co.ke',
      store_currency: String(req.body?.store_currency || 'KES').trim().toUpperCase() || 'KES',
      low_stock_threshold: Math.max(0, Math.floor(Number(req.body?.low_stock_threshold || 0))),
      maintenance_mode: Boolean(req.body?.maintenance_mode)
    };

    const rows = await supabaseAdminRequest('/rest/v1/settings', {
      method: 'POST',
      query: {
        on_conflict: 'id',
        select: '*'
      },
      headers: {
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: [payload]
    });

    return toJsonResponse(res, 200, {
      ok: true,
      settings: Array.isArray(rows) ? rows[0] : rows
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/health', (_req, res) => {
  toJsonResponse(res, 200, {
    ok: true,
    serverTime: new Date().toISOString(),
    commerceConfigured: hasSupabaseCommerceAccess(),
    commerceAdminConfigured: hasSupabaseAdmin(),
    darajaConfigured: hasDarajaCredentials(),
    darajaEnvironment: DARAJA_ENVIRONMENT,
    callbackUrl: CALLBACK_URL
  });
});

app.get('/api/config', (_req, res) => {
  toJsonResponse(res, 200, {
    ok: true,
    paymentProvider: 'daraja',
    commerceConfigured: hasSupabaseCommerceAccess(),
    commerceAdminConfigured: hasSupabaseAdmin(),
    supabaseUrl: SUPABASE_URL || null,
    supabasePublishableKey: SUPABASE_PUBLISHABLE_KEY || null,
    darajaConfigured: hasDarajaCredentials(),
    darajaEnvironment: DARAJA_ENVIRONMENT,
    callbackUrl: CALLBACK_URL,
    shortcode: DARAJA_SHORTCODE,
    publicBaseUrl: PUBLIC_BASE_URL
  });
});

app.post('/api/checkout/quote', async (req, res) => {
  try {
    const quote = await buildOrderQuote(req.body || {});
    return toJsonResponse(res, 200, {
      ok: true,
      quote
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const user = await requireAuthenticatedUser(req);
    const result = await createOrderDraftForUser(user, req.body || {}, getBearerToken(req));
    return toJsonResponse(res, 201, {
      ok: true,
      order: result.order,
      quote: result.quote
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/orders/:orderId/payments/mpesa', async (req, res) => {
  try {
    if (!hasDarajaCredentials()) {
      return toJsonResponse(res, 503, {
        ok: false,
        message: 'Daraja credentials are missing from the server environment.'
      });
    }

    const user = await requireAuthenticatedUser(req);
    const result = await startMpesaPaymentForUser(
      user.id,
      req.params.orderId,
      req.body?.phone || '',
      getBearerToken(req)
    );

    return toJsonResponse(res, 200, {
      ok: true,
      order: result.order,
      payment: sanitizePaymentRecord(result.payment)
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/mpesa/stk-push', async (req, res) => {
  try {
    if (!hasDarajaCredentials()) {
      return toJsonResponse(res, 503, {
        ok: false,
        message: 'Daraja credentials are missing from the server environment.'
      });
    }

    const user = await requireAuthenticatedUser(req);
    const orderId = req.body?.orderId;

    if (!orderId) {
      return toJsonResponse(res, 400, {
        ok: false,
        message: 'orderId is required.'
      });
    }

    const result = await startMpesaPaymentForUser(user.id, orderId, req.body?.phone || '', getBearerToken(req));
    return toJsonResponse(res, 200, {
      ok: true,
      order: result.order,
      payment: sanitizePaymentRecord(result.payment)
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/mpesa/query', async (req, res) => {
  try {
    const checkoutRequestId = req.body?.checkoutRequestId;

    if (!checkoutRequestId) {
      return toJsonResponse(res, 400, {
        ok: false,
        message: 'checkoutRequestId is required.'
      });
    }

    const payment = await queryStkPushStatus(checkoutRequestId);
    return toJsonResponse(res, 200, {
      ok: true,
      payment: sanitizePaymentRecord(payment),
      orderPatch: buildSupabaseOrderPatch(payment)
    });
  } catch (error) {
    return toJsonResponse(res, 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/mpesa/status/:checkoutRequestId', async (req, res) => {
  try {
    let payment = await findPaymentRecordByCheckoutRequestId(req.params.checkoutRequestId);

    if (!payment) {
      return toJsonResponse(res, 404, {
        ok: false,
        message: 'Payment request not found.'
      });
    }

    if (req.query.refresh === '1' && isPendingStatus(payment.status)) {
      payment = await queryStkPushStatus(req.params.checkoutRequestId);
    }

    return toJsonResponse(res, 200, {
      ok: true,
      payment: sanitizePaymentRecord(payment),
      orderPatch: buildSupabaseOrderPatch(payment)
    });
  } catch (error) {
    return toJsonResponse(res, 400, {
      ok: false,
      message: error.message
    });
  }
});

app.get('/api/orders/:orderId/payment-status', async (req, res) => {
  try {
    const user = await requireAuthenticatedUser(req);
    const accessToken = getBearerToken(req);
    const order = await fetchOrderByIdForUser(req.params.orderId, user.id, accessToken);

    if (!order) {
      return toJsonResponse(res, 404, {
        ok: false,
        message: 'Order not found.'
      });
    }

    let payment = await findPaymentRecordByOrderId(req.params.orderId);

    if (!payment) {
      return toJsonResponse(res, 200, {
        ok: true,
        order,
        payment: null
      });
    }

    if (req.query.refresh === '1' && payment.checkoutRequestId && isPendingStatus(payment.status)) {
      payment = await queryStkPushStatus(payment.checkoutRequestId);
    }

    const refreshedOrder = await fetchOrderByIdForUser(req.params.orderId, user.id, accessToken);

    return toJsonResponse(res, 200, {
      ok: true,
      order: refreshedOrder || order,
      payment: sanitizePaymentRecord(payment),
      orderPatch: buildSupabaseOrderPatch(payment)
    });
  } catch (error) {
    return toJsonResponse(res, error.status || 400, {
      ok: false,
      message: error.message
    });
  }
});

app.post('/api/mpesa/callback', async (req, res) => {
  try {
    const payment = await handleMpesaCallback(req.body || {});
    return toJsonResponse(res, 200, {
      ResultCode: 0,
      ResultDesc: 'Accepted',
      payment: sanitizePaymentRecord(payment)
    });
  } catch (error) {
    return toJsonResponse(res, 400, {
      ResultCode: 1,
      ResultDesc: error.message
    });
  }
});

app.use(express.static(ROOT_DIR, { extensions: ['html'] }));

app.get('/', (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Jengo server running on ${PUBLIC_BASE_URL}`);
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      console.warn('Warning: SUPABASE_SERVICE_ROLE_KEY is missing. Set it in .env.local for local development or in your server environment for deployments.');
    }
    console.log(`Daraja environment: ${DARAJA_ENVIRONMENT}`);
    console.log(`Daraja configured: ${hasDarajaCredentials() ? 'yes' : 'no'}`);
    console.log(`Callback URL: ${CALLBACK_URL}`);
  });
}

module.exports = { app };
