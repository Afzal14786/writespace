import {
  EMAIL_THEME,
  baseEmailLayout,
  emailButton,
  emailCallout,
  emailKicker,
  escapeHtml,
  safeEmailUrl,
} from "./layout";

export const passwordResetTemplate = (data: {
  username: string;
  resetLink: string;
}) => {
  const rawUsername = data.username.trim() || "there";
  const username = escapeHtml(rawUsername);
  const resetLink = safeEmailUrl(data.resetLink);
  const safeResetLink = escapeHtml(resetLink);

  const htmlContent = `
    ${emailKicker("Account recovery", "accent")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Reset your password
    </h1>

    <p style="margin: 0 0 14px; color: ${EMAIL_THEME.secondary};">
      Hi ${username},
    </p>

    <p style="margin: 0; color: ${EMAIL_THEME.secondary};">
      We received a request to reset the password for your Writespace account.
      Use the button below to choose a new password.
    </p>

    ${emailButton(resetLink, "Reset Password")}

    <p style="
      margin: 22px 0 6px;
      color: ${EMAIL_THEME.subtle};
      font-size: 12px;
      line-height: 1.6;
    ">
      Or paste this link into your browser:
    </p>

    <p style="
      margin: 0;
      overflow-wrap: anywhere;
      font-family: ${EMAIL_THEME.fontMono};
      font-size: 11px;
      line-height: 1.6;
    ">
      <a href="${safeResetLink}" style="color: ${EMAIL_THEME.accent}; text-decoration: underline;">
        ${safeResetLink}
      </a>
    </p>

    ${emailCallout(
      "If you didn't request a password reset, you can safely ignore this email—your existing password remains unchanged.",
      "warning",
    )}
  `;

  const textContent = [
    "Reset your password",
    "",
    `Hi ${rawUsername},`,
    "",
    "We received a request to reset the password for your Writespace account.",
    "Use the link below to continue:",
    "",
    resetLink,
    "",
    "If you didn't request a password reset, you can safely ignore this email.",
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    html: baseEmailLayout(
      htmlContent,
      "Reset Your Password — Writespace",
      "Use the link inside to reset your Writespace password.",
    ),
    text: textContent,
  };
};
