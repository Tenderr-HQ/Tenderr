import type { CSSProperties, ReactNode } from "react";
import { styles } from "./email-styles";

const table = { align: "center", width: "100%", border: 0, cellPadding: 0, cellSpacing: 0, role: "presentation" } as const;

export function Section({ style, children }: { style?: CSSProperties; children: ReactNode }) {
  return (
    <table {...table} style={style}>
      <tbody><tr><td>{children}</td></tr></tbody>
    </table>
  );
}

export function Text({ children }: { children: ReactNode }) {
  return <p style={styles.text}>{children}</p>;
}

export function EmailLayout({ title, preview, appUrl, children }: {
  title: string;
  preview: string;
  appUrl: string;
  children: ReactNode;
}) {
  const origin = new URL(appUrl).origin;
  const logoUrl = origin.startsWith("https:") ? new URL("/OrnderLogo.png", origin).href : null;

  // Keep subsequent content out of the inbox preview snippet.
  const spacer = "\u00a0\u200c\u200b\u200d\u200e\u200f\ufeff".repeat(Math.max(0, 150 - preview.length));
  return (
    <html dir="ltr" lang="en">
      {/* Standalone email documents render outside the Next.js page runtime. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        <meta content="text/html; charset=UTF-8" httpEquiv="Content-Type" />
        <meta name="x-apple-disable-message-reformatting" />
      </head>
      <body style={{ backgroundColor: styles.body.backgroundColor, margin: 0, padding: 0 }}>
        <div style={{ display: "none", overflow: "hidden", lineHeight: "1px", opacity: 0, maxHeight: 0, maxWidth: 0 }} data-skip-in-text="true">
          {preview}<div>{spacer}</div>
        </div>
        <table {...table}>
          <tbody><tr><td style={styles.body}>
            <Section style={styles.container}>
              <Section>
                <div style={styles.content}>
                  {/* Email clients need an absolute source without a Next image proxy. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {logoUrl && <img alt="" height={36} src={logoUrl} style={{ display: "block", outline: "none", border: "none", textDecoration: "none" }} width={36} />}
                  <p style={{ lineHeight: "24px", ...styles.wordmark }}>Ornder</p>
                  <h1 style={styles.heading}>{title}</h1>
                  {children}
                  <p style={styles.footer}>Ornder · A space to share and find support.</p>
                </div>
              </Section>
            </Section>
          </td></tr></tbody>
        </table>
      </body>
    </html>
  );
}

// Outlook's Word renderer needs conditional spacing around button labels.
const leadingSpace = "<!--[if mso]><i style=\"mso-font-width:500%;mso-text-raise:18\" hidden>&#8202;&#8202;</i><![endif]-->";
const trailingSpace = "<!--[if mso]><i style=\"mso-font-width:500%\" hidden>&#8202;&#8202;&#8203;</i><![endif]-->";
const buttonStyle = {
  lineHeight: "100%", textDecoration: "none", display: "inline-block", maxWidth: "100%",
  msoPaddingAlt: "0px", ...styles.button,
};
const labelStyle = {
  maxWidth: "100%", display: "inline-block", lineHeight: "120%", msoPaddingAlt: "0px", msoTextRaise: "9px",
};

export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Section style={styles.buttonRow}>
      <a href={href} style={buttonStyle} target="_blank">
        <span dangerouslySetInnerHTML={{ __html: leadingSpace }} />
        <span style={labelStyle}>{children}</span>
        <span dangerouslySetInnerHTML={{ __html: trailingSpace }} />
      </a>
    </Section>
  );
}

export function FallbackLink({ href }: { href: string }) {
  return (
    <Text>
      If the button doesn&apos;t work, copy and paste this link into your browser:
      <br />
      <a target="_blank" href={href} style={styles.link}>{href}</a>
    </Text>
  );
}
