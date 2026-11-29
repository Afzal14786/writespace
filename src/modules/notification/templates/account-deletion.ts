import {
  EMAIL_THEME,
  baseEmailLayout,
  emailCallout,
  emailKicker,
  escapeHtml,
} from "./layout";

export interface EmailTemplateOutput {
  html: string;
  text: string;
}

/**
 * 6-digit verification code sent when an authenticated user requests to
 * delete their Writespace account (supports both OAuth-only and password users).
 */
export function accountDeletionOtpTemplate(input: {
  recipientName: string;
  username: string;
  otp: string;
  expiresMinutes: number;
}): EmailTemplateOutput {
  const name = input.recipientName.trim() || input.username;
  const safeName = escapeHtml(name);
  const safeUsername = escapeHtml(input.username);
  const safeOtp = escapeHtml(input.otp);

  const content = `
    ${emailKicker("Account deletion verification", "danger")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Confirm deletion of @${safeUsername}
    </h1>

    <p style="margin: 0 0 18px; color: ${EMAIL_THEME.secondary};">
      Hello ${safeName}, we received a request to delete your Writespace account.
      Enter the one-time verification code below to confirm this action.
    </p>

    <div style="
      margin: 22px 0;
      padding: 20px;
      text-align: center;
      background-color: ${EMAIL_THEME.surfaceMuted};
      border: 1px solid ${EMAIL_THEME.dangerBorder};
      border-radius: 10px;
    ">
      <span style="
        color: ${EMAIL_THEME.ink};
        font-family: ${EMAIL_THEME.fontMono};
        font-size: 30px;
        font-weight: 700;
        letter-spacing: 0.28em;
      ">
        ${safeOtp}
      </span>
    </div>

    ${emailCallout(
      `This code expires in <strong>${input.expiresMinutes} minutes</strong>. Deleting your account signs you out of all devices, hides your public profile, and anonymizes your published posts and articles as <strong>Deleted User</strong>.<br/><br/>If you did not request this, ignore this email and change your password immediately.`,
      "danger",
    )}
  `.trim();

  const html = baseEmailLayout(
    content,
    "Confirm Account Deletion — Writespace",
    `Your Writespace account deletion code is ${input.otp}.`,
  );

  const text = [
    "WRITESPACE — ACCOUNT DELETION VERIFICATION",
    "",
    `Hello ${name},`,
    "",
    `We received a request to delete your Writespace account (@${input.username}).`,
    `Your one-time verification code is: ${input.otp}`,
    `This code expires in ${input.expiresMinutes} minutes.`,
    "",
    "If you did not request this, ignore this email and update your password immediately.",
  ].join("\n");

  return { html, text };
}

/**
 * Confirmation email sent immediately after a user completes account deletion.
 */
export function accountDeletedTemplate(input: {
  recipientName: string;
  username: string;
  deletedAtIso: string;
}): EmailTemplateOutput {
  const name = input.recipientName.trim() || input.username;
  const safeName = escapeHtml(name);
  const safeUsername = escapeHtml(input.username);
  const formattedTime = new Date(input.deletedAtIso).toUTCString();

  const content = `
    ${emailKicker("Account closed", "warning")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Your Writespace account has been deleted
    </h1>

    <p style="margin: 0 0 12px; color: ${EMAIL_THEME.secondary};">
      Hello ${safeName},
    </p>

    <p style="margin: 0; color: ${EMAIL_THEME.secondary};">
      This confirms that your Writespace account (<strong>@${safeUsername}</strong>)
      was deleted on <span style="color: ${EMAIL_THEME.ink};">${escapeHtml(formattedTime)}</span>.
    </p>

    ${emailCallout(
      `<strong style="color: ${EMAIL_THEME.ink};">What happened:</strong><br/>
      &bull; All active sessions across your devices were signed out immediately.<br/>
      &bull; Your public profile is no longer accessible.<br/>
      &bull; Your published articles, posts, and comments remain intact under <strong>Deleted User</strong> so community discussions stay unbroken.`,
      "neutral",
    )}

    <p style="
      margin: 22px 0 0;
      color: ${EMAIL_THEME.subtle};
      font-size: 13px;
      line-height: 1.7;
    ">
      If you did not authorize this deletion, please contact Writespace support
      right away so an administrator can review your account history.
    </p>
  `.trim();

  const html = baseEmailLayout(
    content,
    "Account Deleted — Writespace",
    `Your Writespace account (@${input.username}) has been deleted.`,
  );

  const text = [
    "WRITESPACE — ACCOUNT DELETED",
    "",
    `Hello ${name},`,
    "",
    `Your Writespace account (@${input.username}) was deleted on ${formattedTime}.`,
    "",
    "What happened:",
    "- All active sessions across your devices were signed out immediately.",
    "- Your public profile is no longer accessible.",
    "- Your published articles, posts, and comments remain anonymized as Deleted User.",
    "",
    "If you did not authorize this deletion, contact Writespace support immediately.",
  ].join("\n");

  return { html, text };
}
