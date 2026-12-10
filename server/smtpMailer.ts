import nodemailer from 'nodemailer';
import type { ServerConfig } from './config';
import { consoleMailer, Mailer } from './mailer';

/**
 * SMTP when SMTP_URL is set (an smtp:// or smtps:// address with the account in it, see
 * .env.example). Otherwise emails are printed to the console.
 */
export const createMailer = (config: ServerConfig): Mailer => {
  if (!config.smtpUrl) return consoleMailer(config.devMailbox);
  const transport = nodemailer.createTransport(config.smtpUrl);
  return { send: async (mail) => { await transport.sendMail({ from: config.mailFrom, ...mail }); } };
};
