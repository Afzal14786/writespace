import {
  EMAIL_THEME,
  baseEmailLayout,
  emailKicker,
  escapeHtml,
} from "./layout";

export interface NotificationEmailTemplateInput {
  recipientName: string;
  title: string;
  body: string;
}

export interface NotificationEmailTemplateResult {
  subject: string;
  html: string;
  text: string;
}

export const NOTIFICATION_EMAIL_TEMPLATE_VERSION = "notification-email-v1";

/**
 * Build a generic notification email from a persisted inbox notification.
 *
 * Dynamic values are escaped, while the shared layout handles Writespace
 * branding and dark-editorial presentation.
 */
export function notificationEmailTemplate(
  input: NotificationEmailTemplateInput,
): NotificationEmailTemplateResult {
  const recipientName = input.recipientName.trim() || "there";
  const title = input.title.trim() || "You have a new notification";
  const body = input.body.trim();

  // Remove line breaks and control characters to prevent subject injection.
  const subject = title
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, " ")
    .slice(0, 160);

  const safeRecipientName = escapeHtml(recipientName);
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);

  const content = `
    ${emailKicker("Notification", "default")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 23px;
      font-weight: 600;
      line-height: 1.3;
      letter-spacing: -0.025em;
    ">
      ${safeTitle}
    </h1>

    <p style="
      margin: 0 0 18px;
      color: ${EMAIL_THEME.subtle};
      font-size: 13px;
      line-height: 1.6;
    ">
      Hello ${safeRecipientName},
    </p>

    <div style="
      padding: 18px 20px;
      background-color: ${EMAIL_THEME.surfaceMuted};
      border: 1px solid ${EMAIL_THEME.border};
      border-radius: 10px;
      color: ${EMAIL_THEME.secondary};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 14px;
      line-height: 1.75;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    ">
      ${safeBody}
    </div>

    <hr style="
      margin: 26px 0 18px;
      height: 0;
      border: 0;
      border-top: 1px solid ${EMAIL_THEME.border};
    ">

    <p style="
      margin: 0;
      color: ${EMAIL_THEME.subtle};
      font-size: 12px;
      line-height: 1.65;
    ">
      You received this email because of activity associated with your
      Writespace account.
    </p>
  `.trim();

  const html = baseEmailLayout(content, title, body.slice(0, 140));

  const text = [
    `Hello ${recipientName},`,
    "",
    title,
    "",
    body,
    "",
    "Writespace — Ideas Beyond the Scroll",
    "",
    "You received this email because of activity associated with your Writespace account.",
  ].join("\n");

  return {
    subject,
    html,
    text,
  };
}
