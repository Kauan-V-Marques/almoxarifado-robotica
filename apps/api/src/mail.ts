import type { Env } from './env.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send: (mail: Mail) => Promise<void>;
}

const TIMEOUT_MS = 10_000;

/** API HTTPS do Brevo: https://developers.brevo.com/reference/sendtransacemail */
export function brevoMailer(apiKey: string, from: string, request: typeof fetch = fetch): Mailer {
  return {
    async send({ to, subject, text }) {
      const response = await request('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: 'Almoxarifado da Equipe', email: from },
          to: [{ email: to }],
          subject,
          textContent: text,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Brevo respondeu HTTP ${response.status}: ${await response.text()}`);
    },
  };
}

/** Desenvolvimento sem Brevo: o e-mail (com o link) aparece no terminal da API. */
const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.log(`\n--- E-mail para ${to} ---\n${subject}\n\n${text}\n---\n`);
  },
};

/** null = envio desligado. Em produção nunca cai no terminal: os links dão acesso à conta. */
export function createMailer(env: Env): Mailer | null {
  if (env.BREVO_API_KEY && env.MAIL_FROM) return brevoMailer(env.BREVO_API_KEY, env.MAIL_FROM);
  return env.NODE_ENV === 'development' ? consoleMailer : null;
}
