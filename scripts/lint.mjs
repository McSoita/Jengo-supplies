import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

const checks = [
  {
    file: 'admin.js',
    pattern: /supabase\.from\(/,
    message: 'admin.js should not talk to Supabase tables directly.'
  },
  {
    file: 'admin.html',
    pattern: /legacy-catalog\.js/i,
    message: 'admin.html should not depend on the legacy catalog bundle.'
  },
  {
    file: 'server.js',
    pattern: /const SUPABASE_PUBLISHABLE_KEY = process\.env\.SUPABASE_PUBLISHABLE_KEY\s*\|\|\s*['"][^'"]+['"]/,
    message: 'server.js should not hardcode a Supabase publishable key fallback.'
  },
  {
    file: 'server.js',
    pattern: /app\.get\('\/api\/health'[\s\S]*?(commerceAdminConfigured|darajaEnvironment|callbackUrl)\s*:/,
    message: '/api/health should not expose deployment or internal payment configuration.'
  },
  {
    file: 'server.js',
    pattern: /app\.get\('\/api\/config'[\s\S]*?(paymentProvider|commerceConfigured|commerceAdminConfigured|darajaConfigured|darajaEnvironment|callbackUrl|shortcode|publicBaseUrl)\s*:/,
    message: '/api/config should only expose the browser-safe Supabase client configuration.'
  }
];

for (const check of checks) {
  const text = read(check.file);
  if (check.pattern.test(text)) {
    fail(check.message);
  }
}

for (const file of [
  'index.html',
  'checkout.html',
  'account.html',
  'products.html',
  'product.html',
  'cart.html',
  'about.html',
  'auth.html',
  'admin.html'
]) {
  if (/onclick=/i.test(read(file))) {
    fail(`Inline onclick handlers are not allowed in ${file}.`);
  }
}

const scriptReferences = [
  'index.html',
  'checkout.html',
  'account.html',
  'products.html',
  'product.html',
  'cart.html',
  'about.html',
  'auth.html',
  'admin.html'
];

for (const file of scriptReferences) {
  const text = read(file);
  if (/script\.js/i.test(text)) {
    fail(`${file} still references the removed legacy script bundle.`);
  }
}

const jsFiles = [
  'checkout.js',
  'admin.js',
  'server.js',
  'cart-manager.js'
];

for (const file of jsFiles) {
  const text = read(file);
  if (/window\.eval\s*\(/.test(text)) {
    fail(`${file} contains window.eval, which blocks CSP hardening.`);
  }
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

console.log('Lint checks passed.');
