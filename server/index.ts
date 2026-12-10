import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './nodeDb';
import { googleVerifier } from './google';
import { createMailer } from './smtpMailer';
import { serveApp } from './static';
import { deleteExpired } from './users';

/** Starts the server: `npm run server:dev` while developing, `npm start` after `npm run build:all`. */

if (existsSync('.env')) process.loadEnvFile('.env');
const dev = process.argv.includes('--dev');
const config = loadConfig(process.env, { dev });
const db = openDatabase(config.dbPath);
const mailer = createMailer(config);
const app = createApp({
  config,
  db,
  mailer,
  verifyGoogle: config.googleClientId ? googleVerifier(config.googleClientId) : undefined,
  clientIp: (c) => getConnInfo(c).remote.address,
});
if (config.staticDir) serveApp(app, config.staticDir);

deleteExpired(db, new Date());
const cleanup = setInterval(() => deleteExpired(db, new Date()), 60 * 60_000);

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`Máy chủ gia phả đang chạy tại http://${info.address}:${info.port} (dữ liệu: ${config.dbPath})`);
  if (config.staticDir && !existsSync(config.staticDir)) console.warn(`Chưa có bản build ứng dụng trong "${config.staticDir}": hãy chạy npm run build.`);
  if (!config.smtpUrl) console.warn('Chưa cấu hình SMTP_URL: email (mã đăng nhập, lời mời) được in ra đây thay vì gửi đi.');
  if (mailer.outbox) console.warn('Hộp thư thử nghiệm đang bật: /api/dev/outbox. Không dùng chế độ --dev khi triển khai thật.');
  if (!dev && !process.env.APP_URL) console.warn('Chưa đặt APP_URL: liên kết trong email sẽ trỏ về http://127.0.0.1:3000.');
});

const stop = () => {
  clearInterval(cleanup);
  server.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
