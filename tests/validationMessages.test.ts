import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { loadConfig } from '../server/config';
import { openDatabase } from '../server/nodeDb';

describe('credential validation messages', () => {
  let db: ReturnType<typeof openDatabase> | undefined;
  afterEach(() => { db?.close(); });

  it.each([
    ['/api/auth/email/start', {}, 'Hãy nhập email.'],
    ['/api/auth/register', { email: 'sample@example.invalid' }, 'Hãy nhập mật khẩu.'],
    ['/api/auth/login', { password: 'sample-password' }, 'Hãy nhập email.'],
    ['/api/auth/email/start', { email: 'invalid' }, 'Email không hợp lệ.'],
    ['/api/auth/register', { email: 'sample@example.invalid', password: 'short' }, 'Mật khẩu cần ít nhất 8 ký tự.'],
  ] as const)('keeps the validation response for %s with %j', async (route, body, error) => {
    db = openDatabase(':memory:');
    const app = createApp({ db, config: { ...loadConfig({}), appUrl: 'http://app.test' }, mailer: { send: async () => {} } });
    const response = await app.request(route, { method: 'POST', headers: { 'content-type': 'application/json', 'x-gia-pha': '1' }, body: JSON.stringify(body) });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error, code: 'bad_request' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM login_codes').get()).toEqual({ n: 0 });
  });
});
