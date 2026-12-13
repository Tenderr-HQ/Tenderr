import {
  Body, Button, Container, Head, Heading, Html, Img, Link, Preview, Section, Text,
} from "@react-email/components";
import type { ReactNode } from "react";
import { styles } from "./email-styles";

export function EmailLayout({ title, preview, appUrl, children }: {
  title: string;
  preview: string;
  appUrl: string;
  children: ReactNode;
}) {
  const origin = new URL(appUrl).origin;
  const logoUrl = origin.startsWith("https:") ? new URL("/OrnderLogo.png", origin).href : null;

  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section>
            <div style={styles.content}>
              {logoUrl && <Img src={logoUrl} alt="" width={36} height={36} />}
              <Text style={styles.wordmark}>Ornder</Text>
              <Heading as="h1" style={styles.heading}>{title}</Heading>
              {children}
              <Text style={styles.footer}>Ornder · A space to share and find support.</Text>
            </div>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Section style={styles.buttonRow}>
      <Button href={href} style={styles.button}>{children}</Button>
    </Section>
  );
}

export function FallbackLink({ href }: { href: string }) {
  return (
    <Text style={styles.text}>
      If the button doesn&apos;t work, copy and paste this link into your browser:
      <br />
      <Link href={href} style={styles.link}>{href}</Link>
    </Text>
  );
}
