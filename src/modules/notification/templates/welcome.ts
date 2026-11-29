import {
  EMAIL_THEME,
  baseEmailLayout,
  emailButton,
  emailKicker,
  escapeHtml,
  safeEmailUrl,
} from "./layout";

export const welcomeTemplate = (data: {
  username: string;
  ctaLink: string;
}) => {
  const username = data.username.trim() || "there";
  const safeUsername = escapeHtml(username);
  const ctaLink = safeEmailUrl(data.ctaLink);

  const htmlContent = `
    ${emailKicker("Welcome to Writespace", "accent")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 25px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Your desk is ready, ${safeUsername}.
    </h1>

    <p style="margin: 0 0 16px; color: ${EMAIL_THEME.secondary};">
      Welcome to Writespace—a focused home for publishing long-form technical
      articles, quick developer posts, and thoughtful discussions.
    </p>

    <table
      role="presentation"
      width="100%"
      cellpadding="0"
      cellspacing="0"
      border="0"
      bgcolor="${EMAIL_THEME.surfaceMuted}"
      style="
        width: 100%;
        margin: 20px 0 4px;
        background-color: ${EMAIL_THEME.surfaceMuted};
        border: 1px solid ${EMAIL_THEME.border};
        border-radius: 10px;
      "
    >
      <tr>
        <td style="padding: 14px 18px; border-bottom: 1px solid ${EMAIL_THEME.border};">
          <p style="margin: 0; color: ${EMAIL_THEME.ink}; font-size: 13px; font-weight: 600;">
            Write without friction
          </p>
          <p style="margin: 3px 0 0; color: ${EMAIL_THEME.subtle}; font-size: 12px; line-height: 1.55;">
            Draft articles with rich code blocks, tables, and scheduled publishing from Studio.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding: 14px 18px;">
          <p style="margin: 0; color: ${EMAIL_THEME.ink}; font-size: 13px; font-weight: 600;">
            Build your reading desk
          </p>
          <p style="margin: 3px 0 0; color: ${EMAIL_THEME.subtle}; font-size: 12px; line-height: 1.55;">
            Follow creators, bookmark posts for later, and join threaded conversations.
          </p>
        </td>
      </tr>
    </table>

    ${emailButton(ctaLink, "Open Writespace")}

    <p style="
      margin: 20px 0 0;
      color: ${EMAIL_THEME.subtle};
      font-size: 13px;
    ">
      Here's to everything you'll write and share.
    </p>
  `;

  const textContent = [
    `Your desk is ready, ${username}.`,
    "",
    "Welcome to Writespace — a focused home for publishing long-form technical articles, quick developer posts, and thoughtful discussions.",
    "",
    `Open Writespace: ${ctaLink}`,
    "",
    "Here's to everything you'll write and share.",
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    html: baseEmailLayout(
      htmlContent,
      "Welcome to Writespace",
      "Your Writespace desk is ready—start publishing posts and articles.",
    ),
    text: textContent,
  };
};
