import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function checkSyntax(file) {
  execFileSync(process.execPath, ['--check', file], {
    cwd: root,
    stdio: 'pipe'
  });
}

function assertExists(file) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`Missing required file: ${file}`);
  }
}

[
  'server.js',
  'admin.js',
  'account-dashboard.js',
  'checkout.js',
  'cart-manager.js',
  'storefront-catalog.js',
  'supabase-config.js',
  'modules/pages/cart-page.js',
  'scripts/lint.mjs'
].forEach(checkSyntax);

[
  'index-page.css',
  'checkout-page.css',
  'auth-page.css',
  'legacy-catalog.js',
  'supabase-account-setup.sql',
  'supabase/migrations/202605020001_payment_attempts.sql'
].forEach(assertExists);

console.log('Smoke tests passed.');
