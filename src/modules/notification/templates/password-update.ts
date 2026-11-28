import {
  EMAIL_THEME,
  baseEmailLayout,
  emailButton,
  emailCallout,
  emailKicker,
  escapeHtml,
  safeEmailUrl,
} from "./layout";

export const passwordUpdateTemplate = (data: {
  username: string;
  contactSupportLink: string;
}) => {
  const rawUsername = data.username.trim() || "there";
  const username = escapeHtml(rawUsername);
  const supportLink = safeEmailUrl(data.contactSupportLink);

  const htmlContent = `
    ${emailKicker("Account update", "accent")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Your password was updated
    </h1>

    <p style="margin: 0 0 14px; color: ${EMAIL_THEME.secondary};">
      Hi ${username},
    </p>

    <p style="margin: 0; color: ${EMAIL_THEME.secondary};">
      This is a confirmation that the password for your Writespace account was
      successfully changed.
    </p>

    ${emailCallout(
      "Didn't make this change? Contact support immediately and review your active sessions to secure your account.",
      "danger",
    )}

    ${emailButton(supportLink, "Contact Support", "secondary")}
  `;

  const textContent = [
    "Your password was updated",
    "",
    `Hi ${rawUsername},`,
    "",
    "The password for your Writespace account was successfully changed.",
    "",
    "If you didn't make this change, contact support immediately to secure your account:",
    supportLink,
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    html: baseEmailLayout(
      htmlContent,
      "Password Updated — Writespace",
      "Your Writespace account password was successfully updated.",
    ),
    text: textContent,
  };
};
