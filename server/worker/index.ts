import { DurableObject } from 'cloudflare:workers';
import { createApp } from '../app';
import { loadConfig } from '../config';
import { Db, migrate, Param } from '../db';
import { googleVerifier } from '../google';
import { consoleMailer, Mail, Mailer } from '../mailer';
import { deleteExpired } from '../users';

/**
 * The server on Cloudflare: the Worker serves the built app (dist/) as static assets and hands
 * every /api request to one Durable Object. That object holds the SQLite database and runs the
 * same Hono app as `npm start`, one request at a time, so transactions and conflict checks work
 * exactly as on a single Node server. See docs/cloudflare.md.
 */

export interface Env {
  GIA_PHA: DurableObjectNamespace<GiaPhaServer>;
  ASSETS: Fetcher;
  /** Public address of the app; defaults to the address the request came to. */
  APP_URL?: string;
  MAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  /** Secret: Resend API key for sending emails. Without it emails only go to the logs. */
  RESEND_API_KEY?: string;
}

/** The storage of a SQLite-backed Durable Object as the server's Db. */
const durableDb = (storage: DurableObjectStorage): Db => ({
  exec: (sql) => { storage.sql.exec(sql); },
  prepare: (sql) => ({
    get: (...params: Param[]) => storage.sql.exec(sql, ...params).toArray()[0],
    all: (...params: Param[]) => storage.sql.exec(sql, ...params).toArray(),
    run: (...params: Param[]) => {
      const cursor = storage.sql.exec(sql, ...params);
      cursor.toArray();
      return { changes: cursor.rowsWritten };
    },
  }),
  transaction: (fn) => storage.transactionSync(fn),
});

/** Emails through Resend's HTTP API (SMTP is not available on Workers). */
const resendMailer = (apiKey: string, from: string): Mailer => ({
  send: async (mail: Mail) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  },
});

/** One instance holds every family: a family tree app is far from what one object can serve. */
const INSTANCE = 'main';

export class GiaPhaServer extends DurableObject<Env> {
  private readonly db: Db;
  private app: ReturnType<typeof createApp> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.db = migrate(durableDb(ctx.storage));
  }

  private appFor(request: Request) {
    if (this.app) return this.app;
    const env = this.env;
    const config = loadConfig({
      APP_URL: env.APP_URL || new URL(request.url).origin,
      MAIL_FROM: env.MAIL_FROM,
      GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
      STATIC_DIR: '',
    });
    const mailer = env.RESEND_API_KEY ? resendMailer(env.RESEND_API_KEY, config.mailFrom) : consoleMailer(false);
    this.app = createApp({
      config,
      db: this.db,
      mailer,
      verifyGoogle: config.googleClientId ? googleVerifier(config.googleClientId) : undefined,
      clientIp: (c) => c.req.header('cf-connecting-ip'),
      compress: false,
    });
    return this.app;
  }

  async fetch(request: Request): Promise<Response> {
    return this.appFor(request).fetch(request);
  }

  /** Drops expired sessions and old codes (hourly, from the Worker's cron trigger). */
  async cleanup(): Promise<void> {
    deleteExpired(this.db, new Date());
  }
}

const server = (env: Env) => env.GIA_PHA.get(env.GIA_PHA.idFromName(INSTANCE));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return server(env).fetch(request);
    return env.ASSETS.fetch(request);
  },
  async scheduled(_event, env) {
    await server(env).cleanup();
  },
} satisfies ExportedHandler<Env>;
