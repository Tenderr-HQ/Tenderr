import type { CSSProperties } from "react";

export const colors = {
  background: "#0f0a1a",
  container: "#1a1428",
  border: "#2d2140",
  accent: "#5b2a86",
  heading: "#f4eaff",
  body: "#b8a8d8",
  link: "#b88cff",
};

export const styles = {
  body: {
    backgroundColor: colors.background,
    color: colors.body,
    fontFamily: "Arial, Helvetica, sans-serif",
    margin: 0,
    padding: "24px 12px",
  },
  container: {
    backgroundColor: colors.container,
    border: `1px solid ${colors.border}`,
    borderTop: `4px solid ${colors.accent}`,
    borderRadius: 16,
    maxWidth: 560,
  },
  content: { padding: "28px 24px" },
  wordmark: { color: colors.heading, fontSize: 20, fontWeight: 700, margin: "8px 0 24px" },
  heading: { color: colors.heading, fontSize: 28, lineHeight: "36px", margin: "0 0 16px" },
  text: { color: colors.body, fontSize: 16, lineHeight: "25px", margin: "0 0 16px" },
  button: {
    backgroundColor: colors.accent,
    border: `1px solid ${colors.link}`,
    borderRadius: 8,
    color: colors.heading,
    fontSize: 15,
    fontWeight: 700,
    padding: "12px 20px",
  },
  link: { color: colors.link, textDecoration: "underline", wordBreak: "break-word", overflowWrap: "anywhere" },
  buttonRow: { margin: "8px 0 20px" },
  card: {
    backgroundColor: colors.background,
    border: `1px solid ${colors.border}`,
    borderRadius: 8,
    margin: "0 0 12px",
  },
  cardContent: { padding: "14px 16px" },
  cardHeading: { color: colors.heading, fontSize: 17, lineHeight: "24px", margin: "0 0 8px" },
  footer: {
    borderTop: `1px solid ${colors.border}`,
    color: colors.body,
    fontSize: 13,
    lineHeight: "20px",
    margin: 0,
    paddingTop: 16,
  },
} satisfies Record<string, CSSProperties>;
