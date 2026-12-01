import nodemailer from "nodemailer";
import env from "@config/env";

const BREVO_SEND_EMAIL_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailSendResult {
  messageId: string;
  response: string;
  accepted: string[];
  rejected: string[];
}

/**
 * Normalize a Nodemailer recipient entry.
 *
 * Nodemailer may represent a recipient as a plain string or an
 * address object. Treat the value as untrusted input at this boundary.
 */
function normalizeAddress(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }

  if (
    typeof value === "object" &&
    value !== null &&
    "address" in value &&
    typeof value.address === "string"
  ) {
    return value.address;
  }

  return null;
}

/**
 * Convert Nodemailer's recipient collection into a safe string array.
 */
function normalizeAddresses(values: unknown[]): string[] {
  return values
    .map(normalizeAddress)
    .filter((address): address is string => address !== null);
}

/**
 * Parse a JSON response body into a plain object without throwing on
 * empty or non-JSON error payloads returned by upstream gateways.
 */
function parseJsonRecord(rawBody: string): Record<string, unknown> | null {
  if (!rawBody.trim()) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(rawBody);

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extract the provider message identifier from a successful Brevo response.
 */
function extractBrevoMessageId(
  payload: Record<string, unknown> | null,
): string {
  if (
    payload &&
    typeof payload.messageId === "string" &&
    payload.messageId.trim().length > 0
  ) {
    return payload.messageId.trim();
  }

  return "brevo-accepted";
}

/**
 * Build a concise, diagnostic error summary from a failed Brevo API response.
 */
function extractBrevoErrorSummary(
  payload: Record<string, unknown> | null,
  fallbackBody: string,
): string {
  if (payload) {
    const code = typeof payload.code === "string" ? payload.code : undefined;
    const message =
      typeof payload.message === "string" ? payload.message : undefined;

    if (code && message) {
      return `${code}: ${message}`;
    }

    if (message) {
      return message;
    }
  }

  const trimmed = fallbackBody.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 300) : "Empty error response";
}

/**
 * Build a Nodemailer SMTP transporter instance.
 *
 * Keeping creation in a dedicated factory allows TypeScript to infer the
 * exact SMTP transport return type without importing internal Nodemailer
 * declaration subpaths.
 */
function createSmtpTransporter(user: string, pass: string) {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: true,

    // Bound SMTP connection and response waiting times.
    connectionTimeout: env.SMTP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: env.SMTP_GREETING_TIMEOUT_MS,
    socketTimeout: env.SMTP_SOCKET_TIMEOUT_MS,

    auth: {
      user,
      pass,
    },
  });
}

type SmtpTransporter = ReturnType<typeof createSmtpTransporter>;

/**
 * @class Mailer
 * @description Unified transactional email infrastructure adapter supporting
 * both SMTP (Nodemailer) and Brevo's HTTPS transactional API.
 *
 * Switching between SMTP (local Docker / VPS) and Brevo (PaaS hosts that block
 * outbound SMTP ports) is controlled solely through EMAIL_PROVIDER without
 * altering downstream email workers or notification delivery services.
 */
class Mailer {
  private readonly transporter: SmtpTransporter | null;

  constructor() {
    // Only instantiate the SMTP transport when SMTP is the active provider so
    // HTTPS-backed deployments do not hold unused Nodemailer configuration.
    if (env.EMAIL_PROVIDER === "smtp" && env.SMTP_USER && env.SMTP_PASS) {
      this.transporter = createSmtpTransporter(env.SMTP_USER, env.SMTP_PASS);
    } else {
      this.transporter = null;
    }
  }

  /**
   * Sends an email via the configured transport and returns a normalized
   * provider acceptance result.
   *
   * Provider acceptance (SMTP 250 OK or Brevo HTTP 201) is not proof that
   * the message reached the recipient's inbox. The notification delivery
   * service records this outcome as "accepted".
   */
  public async sendEmail(options: MailOptions): Promise<MailSendResult> {
    if (env.EMAIL_PROVIDER === "brevo") {
      return this.sendViaBrevo(options);
    }

    return this.sendViaSmtp(options);
  }

  /**
   * Dispatches a message over SMTP using Nodemailer.
   */
  private async sendViaSmtp(options: MailOptions): Promise<MailSendResult> {
    const fromEmail = env.EMAIL_FROM ?? env.SMTP_USER;

    if (!this.transporter || !fromEmail) {
      throw new Error("SMTP mailer is not properly configured.");
    }

    const result = await this.transporter.sendMail({
      from: `${env.EMAIL_FROM_NAME} <${fromEmail}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });

    // Nodemailer result values are normalized at the infrastructure boundary.
    const accepted: unknown[] = result.accepted;
    const rejected: unknown[] = result.rejected;

    return {
      messageId: result.messageId,
      response: result.response,
      accepted: normalizeAddresses(accepted),
      rejected: normalizeAddresses(rejected),
    };
  }

  /**
   * Dispatches a transactional email over HTTPS using Brevo's v3 API.
   *
   * Uses Node's built-in fetch and AbortSignal.timeout so hung network calls
   * fail fast and allow BullMQ's retry/backoff strategy to recover cleanly.
   */
  private async sendViaBrevo(options: MailOptions): Promise<MailSendResult> {
    if (!env.BREVO_API_KEY || !env.EMAIL_FROM) {
      throw new Error("Brevo mailer is not properly configured.");
    }

    const response = await fetch(BREVO_SEND_EMAIL_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: {
          name: env.EMAIL_FROM_NAME,
          email: env.EMAIL_FROM,
        },
        to: [{ email: options.to }],
        subject: options.subject,
        htmlContent: options.html,
        textContent: options.text,
      }),
      signal: AbortSignal.timeout(env.BREVO_API_TIMEOUT_MS),
    });

    const rawBody = await response.text();
    const parsedBody = parseJsonRecord(rawBody);

    if (!response.ok) {
      const errorSummary = extractBrevoErrorSummary(parsedBody, rawBody);
      throw new Error(
        `Brevo transactional email request failed (HTTP ${response.status}): ${errorSummary}`,
      );
    }

    return {
      messageId: extractBrevoMessageId(parsedBody),
      response: `Brevo HTTP ${response.status}`,
      accepted: [options.to],
      rejected: [],
    };
  }
}

export const mailer = new Mailer();
