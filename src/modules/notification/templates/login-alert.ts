import {
  EMAIL_THEME,
  baseEmailLayout,
  emailButton,
  emailKicker,
  escapeHtml,
  safeEmailUrl,
} from "./layout";

export const loginAlertTemplate = (data: {
  username: string;
  time: string;
  ip: string;
  secureAccountLink: string;
}) => {
  const rawUsername = data.username.trim() || "there";
  const username = escapeHtml(rawUsername);
  const time = escapeHtml(data.time);
  const ip = escapeHtml(data.ip);
  const secureAccountLink = safeEmailUrl(data.secureAccountLink);

  const htmlContent = `
    ${emailKicker("Account security", "warning")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      New sign-in detected
    </h1>

    <p style="margin: 0 0 20px; color: ${EMAIL_THEME.secondary};">
      Hi ${username}, a recent sign-in to your Writespace account was recorded
      with the details below:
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
        background-color: ${EMAIL_THEME.surfaceMuted};
        border: 1px solid ${EMAIL_THEME.border};
        border-radius: 10px;
      "
    >
      <tr>
        <td style="padding: 14px 18px; border-bottom: 1px solid ${EMAIL_THEME.border};">
          <p style="
            margin: 0 0 4px;
            color: ${EMAIL_THEME.subtle};
            font-family: ${EMAIL_THEME.fontMono};
            font-size: 10px;
            font-weight: 600;
            letter-spacing: 0.1em;
            text-transform: uppercase;
          ">
            Time
          </p>
          <p style="
            margin: 0;
            color: ${EMAIL_THEME.ink};
            font-family: ${EMAIL_THEME.fontMono};
            font-size: 13px;
          ">
            ${time}
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding: 14px 18px;">
          <p style="
            margin: 0 0 4px;
            color: ${EMAIL_THEME.subtle};
            font-family: ${EMAIL_THEME.fontMono};
            font-size: 10px;
            font-weight: 600;
            letter-spacing: 0.1em;
            text-transform: uppercase;
          ">
            IP address
          </p>
          <p style="
            margin: 0;
            color: ${EMAIL_THEME.ink};
            font-family: ${EMAIL_THEME.fontMono};
            font-size: 13px;
          ">
            ${ip}
          </p>
        </td>
      </tr>
    </table>

    <p style="margin: 22px 0 0; color: ${EMAIL_THEME.secondary};">
      If this was you, no action is needed. If you don't recognize this
      activity, review your active sessions and update your password immediately.
    </p>

    ${emailButton(secureAccountLink, "Review Account Security")}
  `;

  const textContent = [
    "New sign-in detected",
    "",
    `Hi ${rawUsername},`,
    "",
    "A recent sign-in to your Writespace account was recorded:",
    `Time: ${data.time}`,
    `IP Address: ${data.ip}`,
    "",
    "If this was you, no action is needed.",
    "If you don't recognize this activity, review your account security and active sessions:",
    secureAccountLink,
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    html: baseEmailLayout(
      htmlContent,
      "New Login Alert — Writespace",
      `New sign-in to your Writespace account from ${data.ip}.`,
    ),
    text: textContent,
  };
};
