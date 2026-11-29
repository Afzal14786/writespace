import {
  EMAIL_THEME,
  baseEmailLayout,
  emailButton,
  emailKicker,
  escapeHtml,
  safeEmailUrl,
} from "./layout";

export const profileUpdateTemplate = (data: {
  username: string;
  profileLink: string;
}) => {
  const rawUsername = data.username.trim() || "there";
  const username = escapeHtml(rawUsername);
  const profileLink = safeEmailUrl(data.profileLink);

  const htmlContent = `
    ${emailKicker("Profile update", "accent")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Your profile was updated
    </h1>

    <p style="margin: 0 0 14px; color: ${EMAIL_THEME.secondary};">
      Hi ${username},
    </p>

    <p style="margin: 0; color: ${EMAIL_THEME.secondary};">
      This is a quick confirmation that the core identity information on your
      Writespace profile has been updated.
    </p>

    ${emailButton(profileLink, "View Your Profile")}

    <p style="
      margin: 20px 0 0;
      color: ${EMAIL_THEME.subtle};
      font-size: 13px;
    ">
      Didn't make this change? Open your account settings to review your details.
    </p>
  `;

  const textContent = [
    "Your profile was updated",
    "",
    `Hi ${rawUsername},`,
    "",
    "This is a quick confirmation that the core identity information on your Writespace profile has been updated.",
    "",
    `View Your Profile: ${profileLink}`,
    "",
    "Didn't make this change? Review your account details.",
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    html: baseEmailLayout(
      htmlContent,
      "Profile Updated — Writespace",
      "Your Writespace profile information was updated.",
    ),
    text: textContent,
  };
};
