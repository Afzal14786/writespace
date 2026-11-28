import {
  EMAIL_THEME,
  baseEmailLayout,
  emailCallout,
  emailKicker,
  escapeHtml,
} from "./layout";

export const otpVerifyTemplate = (data: { email: string; otp: string }) => {
  const rawEmail = data.email.trim();
  const rawOtp = data.otp.trim();
  const email = escapeHtml(rawEmail);
  const otp = escapeHtml(rawOtp);

  const htmlContent = `
    ${emailKicker("Account verification", "accent")}

    <h1 style="
      margin: 0 0 14px;
      color: ${EMAIL_THEME.ink};
      font-family: ${EMAIL_THEME.fontSans};
      font-size: 24px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.03em;
    ">
      Verify your email address
    </h1>

    <p style="margin: 0 0 8px; color: ${EMAIL_THEME.secondary};">
      Enter the verification code below to confirm your Writespace account.
    </p>

    <p style="
      margin: 0 0 24px;
      color: ${EMAIL_THEME.subtle};
      font-family: ${EMAIL_THEME.fontMono};
      font-size: 12px;
    ">
      ${email}
    </p>

    <table
      role="presentation"
      width="100%"
      cellpadding="0"
      cellspacing="0"
      border="0"
      style="margin: 0 0 8px;"
    >
      <tr>
        <td
          align="center"
          bgcolor="${EMAIL_THEME.surfaceMuted}"
          style="
            padding: 24px 16px;
            background-color: ${EMAIL_THEME.surfaceMuted};
            border: 1px solid ${EMAIL_THEME.borderStrong};
            border-radius: 10px;
          "
        >
          <span style="
            color: ${EMAIL_THEME.ink};
            font-family: ${EMAIL_THEME.fontMono};
            font-size: 32px;
            font-weight: 700;
            letter-spacing: 10px;
            line-height: 1.2;
          ">
            ${otp}
          </span>
        </td>
      </tr>
    </table>

    ${emailCallout(
      `This code expires in <strong style="color: ${EMAIL_THEME.ink};">10 minutes</strong>. Never share this code with anyone—if you didn't request verification, you can safely ignore this email.`,
      "neutral",
    )}
  `;

  const textContent = [
    "Verify your email address",
    "",
    "Enter the verification code below to confirm your Writespace account.",
    rawEmail,
    "",
    `Verification Code: ${rawOtp}`,
    "",
    "This code expires in 10 minutes.",
    "If you didn't request this, you can safely ignore this email.",
    "",
    "Writespace — Ideas Beyond the Scroll",
  ].join("\n");

  return {
    html: baseEmailLayout(
      htmlContent,
      "Verify Your Writespace Account",
      `Your Writespace verification code is ${rawOtp} (expires in 10 minutes).`,
    ),
    text: textContent,
  };
};
