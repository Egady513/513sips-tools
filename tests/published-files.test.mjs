import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isPublished,
  publishedFiles,
  readExcludes,
  trackedFiles,
} from '../scripts/published-files.mjs';

const root = process.cwd();

test('exactly the allowlist is published', () => {
  const trackedImages = trackedFiles(root).filter((file) => file.startsWith('images/'));
  // A new public page or tool must be added here on purpose.
  const expected = [
    'CNAME',
    'blog/index.html',
    'blog/what-is-dry-hire-bar-service.html',
    'css/tailwind.css',
    'faq.html',
    'gallery-data.json',
    'gallery.html',
    ...trackedImages,
    'index.html',
    'partners.html',
    'privacy.html',
    'private-parties/index.html',
    'robots.txt',
    'scripts/footer.js',
    'scripts/inquiry-form.js',
    'scripts/journey-events.js',
    'scripts/nav.js',
    'sitemap.xml',
    'tools/alcohol-estimator.html',
    'tools/calculator-pricing.js',
    'tools/calculator.html',
    'tools/contract.html',
    'tools/leadscout/app.js',
    'tools/leadscout/index.html',
    'tools/leadscout/styles.css',
    'tools/logo.png',
    'tools/quote.html',
    'upload/icon.svg',
    'upload/index.html',
    'upload/manifest.json',
    'upload/sw.js',
    'weddings/index.html',
  ].sort();

  assert.deepEqual(publishedFiles(root), expected);
});

test('private files are not published', () => {
  const excludes = readExcludes(root);
  const tracked = new Set(trackedFiles(root));
  const privateFiles = [
    'AGENTS.md',
    'CLAUDE.md',
    'TEAMS.md',
    'README.md',
    'SEO_STRATEGY.md',
    'supabase-setup.sql',
    'books/index.html',
    'books/dist/index.html',
    'books/supabase-migration.sql',
    'cincyscout/SETUP_GUIDE.md',
    'content/email/welcome/01-welcome.html',
    'index.html.backup',
    'website.html',
    'website/index.html',
  ];

  for (const file of privateFiles) {
    assert.ok(tracked.has(file), `${file} must be tracked`);
    assert.equal(isPublished(file, excludes), false, `${file} must not be published`);
  }
});

test('no source, text or backup file is published', () => {
  const privateExtensions = new Set([
    '.md', '.sql', '.py', '.toml', '.txt', '.backup', '.tsx', '.ts', '.jsx',
  ]);
  const leaked = publishedFiles(root).filter((file) => (
    file !== 'robots.txt' && privateExtensions.has(file.slice(file.lastIndexOf('.')))
  ));

  assert.deepEqual(leaked, []);
});

test('Books links resolve', () => {
  const published = new Set(publishedFiles(root));
  const booksLinks = [
    'tools/calculator.html',
    'tools/contract.html',
    'tools/alcohol-estimator.html',
    'tools/quote.html',
  ];

  for (const file of booksLinks) assert.ok(published.has(file), `${file} must be published`);
});

test('config hygiene', () => {
  const excludes = readExcludes(root);
  assert.ok(excludes.length >= 25);
  assert.ok(excludes.every((entry) => !/[*?\["']/.test(entry)));

  for (const publicFile of ['CNAME', 'index.html', 'robots.txt', 'sitemap.xml']) {
    assert.ok(!excludes.includes(publicFile), `${publicFile} must not be excluded`);
  }
});
