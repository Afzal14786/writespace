/**
 * Shared Writespace email design system.
 *
 * Dark-first developer editorial layout aligned with the Writespace web UI.
 * Uses table-based structure and inline styles for reliable rendering across
 * Gmail, Apple Mail, and Outlook.
 */

export const EMAIL_THEME = {
  pageBg: "#09090B",
  cardBg: "#111113",
  headerBg: "#0D0D10",
  surfaceMuted: "#18181B",
  border: "#27272A",
  borderStrong: "#3F3F46",
  ink: "#FAFAFA",
  secondary: "#A1A1AA",
  subtle: "#71717A",
  primaryBg: "#FAFAFA",
  primaryInk: "#09090B",
  accent: "#818CF8",
  danger: "#F87171",
  dangerBg: "#261316",
  dangerBorder: "#5C2128",
  warning: "#FBBF24",
  warningBg: "#241C0F",
  warningBorder: "#574018",
  fontSans:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif",
  fontMono:
    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
} as const;

const DEFAULT_PUBLIC_SITE_URL = "https://writespace-app.netlify.app";

/**
 * Escape dynamic values before inserting them into HTML.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character] ?? character;
  });
}

/**
 * Allow only HTTP(S) absolute URLs and safe local paths.
 * Prevents unsafe schemes such as javascript: from being used in href.
 */
export function safeEmailUrl(value: string): string {
  const candidate = value.trim();

  if (!candidate) {
    return "#";
  }

  if (candidate.startsWith("#")) {
    return candidate;
  }

  if (candidate.startsWith("/") && !candidate.startsWith("//")) {
    return candidate;
  }

  try {
    const url = new URL(candidate);

    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    ) {
      return url.toString();
    }
  } catch {
    // Invalid URLs are replaced with a harmless fallback.
  }

  return "#";
}

function resolveEmailLogoUrl(): string {
  const explicit = process.env.EMAIL_LOGO_URL?.trim();
  if (explicit) {
    return safeEmailUrl(explicit);
  }

  const clientUrl = process.env.CLIENT_URL?.trim().replace(/\/+$/, "");
  const isPublicClient =
    Boolean(clientUrl) &&
    /^https:\/\//i.test(clientUrl!) &&
    !/localhost|127\.0\.0\.1/i.test(clientUrl!);

  const baseUrl = isPublicClient ? clientUrl! : DEFAULT_PUBLIC_SITE_URL;
  return safeEmailUrl(`${baseUrl}/brand/app-icon-512.png`);
}

function resolvePublicSiteUrl(): string {
  const clientUrl = process.env.CLIENT_URL?.trim().replace(/\/+$/, "");
  if (clientUrl && /^https?:\/\//i.test(clientUrl)) {
    return safeEmailUrl(clientUrl);
  }
  return DEFAULT_PUBLIC_SITE_URL;
}

/**
 * Small uppercase monospace eyebrow label.
 */
export function emailKicker(
  label: string,
  tone: "default" | "accent" | "danger" | "warning" = "default",
): string {
  const colorMap = {
    default: EMAIL_THEME.subtle,
    accent: EMAIL_THEME.accent,
    danger: EMAIL_THEME.danger,
    warning: EMAIL_THEME.warning,
  };

  return `
    <p style="
      margin: 0 0 12px;
      color: ${colorMap[tone]};
      font-family: ${EMAIL_THEME.fontMono};
      font-size: 11px;
      font-weight: 600;
      line-height: 1.4;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    ">
      ${escapeHtml(label)}
    </p>
  `.trim();
}

/**
 * Subtle callout card for security notes and contextual hints.
 */
export function emailCallout(
  innerHtml: string,
  tone: "neutral" | "danger" | "warning" = "neutral",
): string {
  const styles = {
    neutral: {
      bg: EMAIL_THEME.surfaceMuted,
      border: EMAIL_THEME.border,
      accent: EMAIL_THEME.borderStrong,
    },
    danger: {
      bg: EMAIL_THEME.dangerBg,
      border: EMAIL_THEME.dangerBorder,
      accent: EMAIL_THEME.danger,
    },
    warning: {
      bg: EMAIL_THEME.warningBg,
      border: EMAIL_THEME.warningBorder,
      accent: EMAIL_THEME.warning,
    },
  }[tone];

  return `
    <table
      role="presentation"
      width="100%"
      cellpadding="0"
      cellspacing="0"
      border="0"
      bgcolor="${styles.bg}"
      style="
        width: 100%;
        margin: 22px 0 0;
        background-color: ${styles.bg};
        border: 1px solid ${styles.border};
        border-left: 3px solid ${styles.accent};
        border-radius: 8px;
      "
    >
      <tr>
        <td style="
          padding: 15px 18px;
          color: ${EMAIL_THEME.secondary};
          font-family: ${EMAIL_THEME.fontSans};
          font-size: 13px;
          line-height: 1.7;
        ">
          ${innerHtml}
        </td>
      </tr>
    </table>
  `.trim();
}

/**
 * Reusable email CTA aligned with Writespace's primary/secondary button tokens.
 */
export function emailButton(
  href: string,
  label: string,
  variant: "primary" | "secondary" = "primary",
): string {
  const safeHref = escapeHtml(safeEmailUrl(href));
  const safeLabel = escapeHtml(label);

  const isPrimary = variant === "primary";
  const bgColor = isPrimary ? EMAIL_THEME.primaryBg : EMAIL_THEME.surfaceMuted;
  const textColor = isPrimary ? EMAIL_THEME.primaryInk : EMAIL_THEME.ink;
  const borderStyle = isPrimary
    ? `1px solid ${EMAIL_THEME.primaryBg}`
    : `1px solid ${EMAIL_THEME.borderStrong}`;

  return `
    <table
      role="presentation"
      cellpadding="0"
      cellspacing="0"
      border="0"
      style="border-collapse: collapse; margin: 26px 0 6px;"
    >
      <tr>
        <td
          align="center"
          bgcolor="${bgColor}"
          style="
            background-color: ${bgColor};
            border: ${borderStyle};
            border-radius: 8px;
          "
        >
          <a
            href="${safeHref}"
            target="_blank"
            style="
              display: inline-block;
              padding: 12px 22px;
              color: ${textColor};
              font-family: ${EMAIL_THEME.fontSans};
              font-size: 14px;
              font-weight: 600;
              line-height: 1.3;
              letter-spacing: -0.01em;
              text-decoration: none;
              border-radius: 8px;
            "
          >
            ${safeLabel}
          </a>
        </td>
      </tr>
    </table>
  `.trim();
}

/**
 * Wrap trusted, template-generated HTML in the shared Writespace layout.
 *
 * Callers must escape dynamic values before constructing content.
 */
export const baseEmailLayout = (
  content: string,
  title: string,
  preheader?: string,
): string => {
  const safeTitle = escapeHtml(title);
  const safePreheader = preheader ? escapeHtml(preheader) : "";
  const logoUrl = escapeHtml(resolveEmailLogoUrl());
  const siteUrl = escapeHtml(resolvePublicSiteUrl());
  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark light">
  <meta name="supported-color-schemes" content="dark light">
  <title>${safeTitle}</title>

  <style>
    :root {
      color-scheme: dark light;
      supported-color-schemes: dark light;
    }

    body {
      margin: 0 !important;
      padding: 0 !important;
      background-color: ${EMAIL_THEME.pageBg};
      color: ${EMAIL_THEME.secondary};
      font-family: ${EMAIL_THEME.fontSans};
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }

    table {
      border-collapse: collapse;
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }

    a {
      color: ${EMAIL_THEME.ink};
    }

    @media only screen and (max-width: 620px) {
      .email-outer {
        padding: 16px 10px !important;
      }

      .email-header {
        padding: 20px 20px !important;
      }

      .email-content {
        padding: 28px 20px !important;
      }

      .email-footer {
        padding: 20px 20px !important;
      }
    }
  </style>
</head>

<body style="
  margin: 0;
  padding: 0;
  background-color: ${EMAIL_THEME.pageBg};
  color: ${EMAIL_THEME.secondary};
  font-family: ${EMAIL_THEME.fontSans};
">
  ${
    safePreheader
      ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${EMAIL_THEME.pageBg};opacity:0;">
          ${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
        </div>`
      : ""
  }

  <table
    role="presentation"
    width="100%"
    cellpadding="0"
    cellspacing="0"
    border="0"
    bgcolor="${EMAIL_THEME.pageBg}"
    style="width: 100%; background-color: ${EMAIL_THEME.pageBg};"
  >
    <tr>
      <td
        align="center"
        class="email-outer"
        style="padding: 40px 16px;"
      >
        <table
          role="presentation"
          width="580"
          cellpadding="0"
          cellspacing="0"
          border="0"
          bgcolor="${EMAIL_THEME.cardBg}"
          style="
            width: 100%;
            max-width: 580px;
            background-color: ${EMAIL_THEME.cardBg};
            border: 1px solid ${EMAIL_THEME.border};
            border-radius: 14px;
            overflow: hidden;
          "
        >
          <!-- Shared Brand Header -->
          <tr>
            <td
              class="email-header"
              bgcolor="${EMAIL_THEME.headerBg}"
              style="
                padding: 22px 32px;
                background-color: ${EMAIL_THEME.headerBg};
                border-bottom: 1px solid ${EMAIL_THEME.border};
              "
            >
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
              >
                <tr>
                  <td align="left" valign="middle">
                    <a
                      href="${siteUrl}"
                      target="_blank"
                      style="text-decoration: none; display: inline-block;"
                    >
                      <table
                        role="presentation"
                        cellpadding="0"
                        cellspacing="0"
                        border="0"
                      >
                        <tr>
                          <td valign="middle" style="padding-right: 11px;">
                            <img
                              src="${logoUrl}"
                              alt="Writespace"
                              width="32"
                              height="32"
                              style="
                                display: block;
                                width: 32px;
                                height: 32px;
                                border-radius: 8px;
                                border: 1px solid ${EMAIL_THEME.borderStrong};
                                background-color: ${EMAIL_THEME.surfaceMuted};
                                color: ${EMAIL_THEME.ink};
                                font-size: 13px;
                                font-weight: 700;
                                text-align: center;
                                line-height: 32px;
                              "
                            />
                          </td>
                          <td valign="middle">
                            <span style="
                              color: ${EMAIL_THEME.ink};
                              font-family: ${EMAIL_THEME.fontSans};
                              font-size: 17px;
                              font-weight: 600;
                              letter-spacing: -0.025em;
                              line-height: 1.2;
                            ">
                              Writespace
                            </span>
                          </td>
                        </tr>
                      </table>
                    </a>
                  </td>
                  <td align="right" valign="middle">
                    <span style="
                      color: ${EMAIL_THEME.subtle};
                      font-family: ${EMAIL_THEME.fontMono};
                      font-size: 10px;
                      letter-spacing: 0.08em;
                      text-transform: uppercase;
                    ">
                      Ideas Beyond the Scroll
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td
              class="email-content"
              bgcolor="${EMAIL_THEME.cardBg}"
              style="
                padding: 36px 32px;
                background-color: ${EMAIL_THEME.cardBg};
                color: ${EMAIL_THEME.secondary};
                font-family: ${EMAIL_THEME.fontSans};
                font-size: 15px;
                line-height: 1.7;
              "
            >
              ${content}
            </td>
          </tr>

          <!-- Shared Footer -->
          <tr>
            <td
              class="email-footer"
              bgcolor="${EMAIL_THEME.headerBg}"
              style="
                padding: 22px 32px;
                background-color: ${EMAIL_THEME.headerBg};
                border-top: 1px solid ${EMAIL_THEME.border};
              "
            >
              <p style="
                margin: 0;
                color: ${EMAIL_THEME.subtle};
                font-family: ${EMAIL_THEME.fontSans};
                font-size: 12px;
                line-height: 1.6;
              ">
                &copy; ${currentYear} Writespace &middot; Ideas Beyond the Scroll
              </p>

              <p style="
                margin: 4px 0 0;
                color: #52525B;
                font-family: ${EMAIL_THEME.fontSans};
                font-size: 11px;
                line-height: 1.6;
              ">
                This is an automated message from Writespace. Please do not reply directly to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};
