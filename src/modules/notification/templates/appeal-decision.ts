import {
  EMAIL_THEME,
  baseEmailLayout,
  emailButton,
  emailCallout,
  emailKicker,
  escapeHtml,
} from "./layout";

export interface EmailTemplateOutput {
  html: string;
  text: string;
}

/**
 * 6-digit OTP email sent to verify account ownership before a suspended user
 * submits a reinstatement appeal.
 */
export function appealOtpTemplate(input: {
  recipientName: string;
  otp: string;
  expiresMinutes: number;
}): EmailTemplateOutput {
  const name = input.recipientName.trim() || "there";
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(input.otp);

  const content = `
    ${emailKicker("Account appeal verification", "warning")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Verify your account appeal
    </h1>

    <p style="margin: 0 0 18px; color: ${EMAIL_THEME.secondary};">
      Hello ${safeName}, use the one-time verification code below to confirm
      ownership of your Writespace account and submit your suspension appeal.
    </p>

    <div style="
      margin: 22px 0;
      padding: 20px;
      text-align: center;
      background-color: ${EMAIL_THEME.surfaceMuted};
      border: 1px solid ${EMAIL_THEME.borderStrong};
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
      `This verification code expires in <strong>${input.expiresMinutes} minutes</strong>. If you did not request an appeal verification code, you can safely ignore this email.`,
      "neutral",
    )}
  `.trim();

  const html = baseEmailLayout(
    content,
    "Verify Your Account Appeal",
    `Your Writespace appeal verification code is ${input.otp}.`,
  );

  const text = [
    "WRITESPACE — ACCOUNT APPEAL VERIFICATION",
    "",
    `Hello ${name},`,
    "",
    `Your one-time appeal verification code is: ${input.otp}`,
    `This code expires in ${input.expiresMinutes} minutes.`,
    "",
    "If you did not request this code, you can safely ignore this email.",
  ].join("\n");

  return { html, text };
}

/**
 * Transactional email dispatched when an administrator approves an appeal
 * and restores the user's account back to `active`.
 */
export function appealApprovedTemplate(input: {
  recipientName: string;
  reviewNote?: string | null;
  loginLink: string;
}): EmailTemplateOutput {
  const name = input.recipientName.trim() || "there";
  const safeName = escapeHtml(name);
  const trimmedNote = input.reviewNote?.trim() || "";

  const noteBlock = trimmedNote
    ? emailCallout(
        `<div style="margin-bottom: 6px; font-family: ${EMAIL_THEME.fontMono}; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: ${EMAIL_THEME.subtle};">Reviewer note</div><div style="color: ${EMAIL_THEME.ink}; white-space: pre-wrap;">${escapeHtml(trimmedNote)}</div>`,
        "neutral",
      )
    : "";

  const content = `
    ${emailKicker("Account restored", "accent")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Your Writespace account has been restored
    </h1>

    <p style="margin: 0 0 12px; color: ${EMAIL_THEME.secondary};">
      Hello ${safeName},
    </p>

    <p style="margin: 0; color: ${EMAIL_THEME.secondary};">
      Your appeal has been reviewed and approved. Your account is active again,
      your public profile is visible, and you can sign back into Writespace now.
    </p>

    ${noteBlock}

    ${emailButton(input.loginLink, "Sign in to Writespace", "primary")}
  `.trim();

  const html = baseEmailLayout(
    content,
    "Account Restored — Writespace",
    "Your appeal was approved and your Writespace account is active again.",
  );

  const text = [
    "WRITESPACE — ACCOUNT RESTORED",
    "",
    `Hello ${name},`,
    "",
    "Your appeal has been reviewed and approved. Your Writespace account is active again and you can sign back in.",
    ...(trimmedNote ? ["", `Reviewer note: ${trimmedNote}`] : []),
    "",
    `Sign in: ${input.loginLink}`,
  ].join("\n");

  return { html, text };
}

/**
 * Transactional email dispatched when an administrator rejects an appeal.
 */
export function appealRejectedTemplate(input: {
  recipientName: string;
  reviewNote?: string | null;
}): EmailTemplateOutput {
  const name = input.recipientName.trim() || "there";
  const safeName = escapeHtml(name);
  const trimmedNote = input.reviewNote?.trim() || "";

  const noteBlock = trimmedNote
    ? emailCallout(
        `<div style="margin-bottom: 6px; font-family: ${EMAIL_THEME.fontMono}; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: ${EMAIL_THEME.danger};">Decision details</div><div style="color: ${EMAIL_THEME.ink}; white-space: pre-wrap;">${escapeHtml(trimmedNote)}</div>`,
        "danger",
      )
    : "";

  const content = `
    ${emailKicker("Appeal decision", "danger")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Update on your account appeal
    </h1>

    <p style="margin: 0 0 12px; color: ${EMAIL_THEME.secondary};">
      Hello ${safeName},
    </p>

    <p style="margin: 0; color: ${EMAIL_THEME.secondary};">
      We reviewed your reinstatement request and have decided to uphold the
      current suspension on your Writespace account at this time.
    </p>

    ${noteBlock}

    <p style="
      margin: 22px 0 0;
      color: ${EMAIL_THEME.subtle};
      font-size: 13px;
      line-height: 1.7;
    ">
      Your published articles and posts remain anonymized while the suspension
      is active.
    </p>
  `.trim();

  const html = baseEmailLayout(
    content,
    "Appeal Decision — Writespace",
    "We have completed reviewing your Writespace account appeal.",
  );

  const text = [
    "WRITESPACE — APPEAL DECISION",
    "",
    `Hello ${name},`,
    "",
    "We reviewed your reinstatement request and have decided to uphold the current suspension on your Writespace account at this time.",
    ...(trimmedNote ? ["", `Decision details: ${trimmedNote}`] : []),
  ].join("\n");

  return { html, text };
}
