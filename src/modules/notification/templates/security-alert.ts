import {
  EMAIL_THEME,
  baseEmailLayout,
  emailCallout,
  emailKicker,
  escapeHtml,
} from "./layout";

export interface SecurityAlertEmailTemplateInput {
  recipientName: string;
  title: string;
  body: string;
}

export interface SecurityAlertEmailTemplateResult {
  subject: string;
  html: string;
  text: string;
}

export const SECURITY_ALERT_EMAIL_TEMPLATE_VERSION = "auth-security-alert-v1";

/**
 * Dedicated email for mandatory authentication and account-security alerts.
 *
 * Dynamic event content is escaped and never rendered as HTML.
 */
export function securityAlertEmailTemplate(
  input: SecurityAlertEmailTemplateInput,
): SecurityAlertEmailTemplateResult {
  const recipientName = input.recipientName.trim() || "there";
  const title = input.title.trim() || "Security alert";
  const body = input.body.trim();

  const safeRecipientName = escapeHtml(recipientName);
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);

  // Prevent newline and control-character injection into the subject.
  const normalizedTitle = title
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, " ")
    .slice(0, 120);

  const subject = `Writespace security alert: ${normalizedTitle}`.slice(0, 160);

  const content = `
    ${emailKicker("Account security", "danger")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      ${safeTitle}
    </h1>

    <p style="margin: 0 0 4px; color: ${EMAIL_THEME.secondary};">
      Hello ${safeRecipientName},
    </p>

    ${emailCallout(
      `<div style="color: ${EMAIL_THEME.ink}; font-size: 14px; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere;">${safeBody}</div>`,
      "danger",
    )}

    <p style="
      margin: 22px 0 0;
      color: ${EMAIL_THEME.subtle};
      font-size: 13px;
      line-height: 1.7;
    ">
      If you don't recognize this activity, open Writespace directly, review
      your security settings, and revoke any unrecognized active sessions. Never
      share your password or authentication codes with anyone.
    </p>
  `.trim();

  const html = baseEmailLayout(
    content,
    "Writespace Account Security",
    `${normalizedTitle} — Review your Writespace account activity.`,
  );

  const text = [
    "WRITESPACE — ACCOUNT SECURITY",
    "",
    `Hello ${recipientName},`,
    "",
    title,
    "",
    body,
    "",
    "If you don't recognize this activity, open Writespace directly, review your account security settings and check your active sessions.",
    "Do not share your password or authentication codes with anyone.",
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    subject,
    html,
    text,
  };
}
