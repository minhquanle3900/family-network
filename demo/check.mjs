import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function checkDemo({ base, familyId, shareUrl, cookie }) {
  const checks = [];
  async function request(route, status = 200, method = 'GET', body, authenticated = false) {
    const response = await fetch(base + route, {
      method,
      headers: { ...(authenticated && cookie ? { cookie } : {}), ...(method !== 'GET' ? { 'x-gia-pha': '1', origin: base } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(response.status, status, `${method} ${route}`);
    checks.push({ name: `${method} ${route.startsWith('/api/share/') ? '/api/share/[sample-link]' : route}`, status });
    return { response, body: response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text() };
  }
  const html = (await request('/')).body;
  assert.ok(!html.includes('index.tsx'));
  const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((match) => match[1].slice(1));
  assert.ok(assets.length);
  for (const asset of assets) await request(asset);
  for (const route of ['/danh-sach', '/ho-hang', '/su-kien', '/dong-thoi-gian', '/thong-ke', '/ban-do']) await request(route);
  assert.equal((await request('/api/config')).body.devMailbox, false);
  await request('/api/dev/outbox', 404);
  const shareToken = new URL(shareUrl).searchParams.get('share');
  const shared = (await request('/api/share/' + shareToken)).body;
  assert.equal(Object.keys(shared.data.people).length, 23);
  assert.equal(Object.keys(shared.data.places).length, 3);
  assert.equal(shared.data.people['10000'].birthDate, '1970');
  await request(`/api/families/${familyId}/history`, 401);
  const missing = await request('/api/missing%0Apath', 404);
  assert.equal(missing.response.headers.get('cache-control'), 'no-store');
  assert.equal(missing.response.headers.get('x-frame-options'), 'DENY');
  if (cookie) {
    const prefix = `/api/families/${familyId}`;
    const original = (await request(prefix, 200, 'GET', undefined, true)).body;
    const families = (await request('/api/families', 200, 'GET', undefined, true)).body;
    const initialVersion = original.family.version;
    assert.equal(initialVersion, 205);
    for (const field of ['contact', 'burial']) {
      const invalid = { ...original.data.people['10000'], [field]: null };
      const data = { ...original.data, people: { ...original.data.people, '10000': invalid } };
      const changes = { people: { '10000': invalid }, places: {} };
      for (const operation of ['create', 'update', 'restore', 'propose']) {
        const route = operation === 'create' ? '/api/families' : prefix + (operation === 'restore' ? '/data' : operation === 'update' ? '/changes' : '/proposals');
        const body = operation === 'create' ? { name: 'Rejected demo input', data } : operation === 'restore' ? { data } : { baseVersion: initialVersion, changes };
        const rejected = await request(route, 400, operation === 'restore' ? 'PUT' : 'POST', body, true);
        assert.equal(rejected.body.code, 'invalid_data');
        assert.deepEqual((await request(prefix, 200, 'GET', undefined, true)).body, original);
      }
    }
    for (const parameter of ['limit', 'before']) {
      for (const value of ['0', '-1', '1.5', 'NaN', 'Infinity', '', 'invalid', '9007199254740992']) {
        assert.equal((await request(`${prefix}/history?${parameter}=${value}`, 400, 'GET', undefined, true)).body.code, 'bad_request');
      }
    }
    assert.equal((await request(prefix + '/history', 200, 'GET', undefined, true)).body.history.length, 50);
    assert.equal((await request(prefix + '/history?limit=201', 200, 'GET', undefined, true)).body.history.length, 200);
    const versions = [];
    let before = Number.MAX_SAFE_INTEGER;
    while (true) {
      const page = (await request(`${prefix}/history?limit=100&before=${before}`, 200, 'GET', undefined, true)).body.history;
      if (!page.length) break;
      versions.push(...page.map((entry) => entry.version));
      before = page.at(-1).version;
    }
    assert.deepEqual(versions, Array.from({ length: 205 }, (_, index) => 205 - index));
    assert.deepEqual((await request('/api/families', 200, 'GET', undefined, true)).body, families);
    assert.deepEqual((await request(prefix, 200, 'GET', undefined, true)).body, original);
  }
  return { at: new Date().toISOString(), runtime: process.version, checks, samplePeople: 23, samplePlaces: 3, authenticatedIntegrationChecked: Boolean(cookie), visualUiVerified: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const state = JSON.parse(await fs.readFile(path.join(root, 'data/fn-demo01/latest.json'), 'utf8'));
  const report = await checkDemo(state);
  console.log(JSON.stringify({ checks: report.checks.length, samplePeople: report.samplePeople, samplePlaces: report.samplePlaces, authenticatedIntegrationChecked: false }));
}
