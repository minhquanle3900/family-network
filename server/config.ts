/** Settings from environment variables (see docs/may-chu.md). */
export interface ServerConfig {
  port: number;
  host: string;
  /** SQLite file; ':memory:' for tests. */
  dbPath: string;
  /** Public address of the app, used in links sent by email (login, invitations, sharing). */
  appUrl: string;
  /** Session cookie only over HTTPS: on whenever appUrl is https. */
  cookieSecure: boolean;
  /** SMTP connection string; without it emails are printed to the console. */
  smtpUrl: string | null;
  mailFrom: string;
  /** Google sign-in is offered only with a client id. */
  googleClientId: string | null;
  /** Built app to serve (vite build output); null to serve the API only. */
  staticDir: string | null;
  /** Development only: keep sent emails in memory and expose them at /api/dev/outbox. */
  devMailbox: boolean;
  /** Behind a reverse proxy: take the client address from X-Forwarded-For. */
  trustProxy: boolean;
}

/**
 * `dev` is the `--dev` flag of `npm run server:dev`: the app is then served by Vite, and emails
 * may be read back from the dev mailbox. Without it the server serves the built app from dist/.
 */
export const loadConfig = (env: NodeJS.ProcessEnv = process.env, { dev = false } = {}): ServerConfig => {
  const appUrl = (env.APP_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
  const smtpUrl = env.SMTP_URL || null;
  return {
    port: Number(env.PORT ?? 8787),
    host: env.HOST ?? '127.0.0.1',
    dbPath: env.DB_PATH ?? 'data/gia-pha.db',
    appUrl,
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === '1' : appUrl.startsWith('https://'),
    smtpUrl,
    mailFrom: env.MAIL_FROM ?? 'Gia Phả <no-reply@localhost>',
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    staticDir: env.STATIC_DIR !== undefined ? env.STATIC_DIR || null : dev ? null : 'dist',
    // Never with a real mail server: the mailbox would hand anyone the login codes.
    devMailbox: dev && !smtpUrl && env.DEV_MAILBOX !== '0',
    trustProxy: env.TRUST_PROXY === '1',
  };
};
