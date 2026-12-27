import { Body } from "@react-email/body";
import { Button } from "@react-email/button";
import { Container } from "@react-email/container";
import { Head } from "@react-email/head";
import { Heading } from "@react-email/heading";
import { Html } from "@react-email/html";
import { Img } from "@react-email/img";
import { Link } from "@react-email/link";
import { Preview } from "@react-email/preview";
import { Section } from "@react-email/section";
import { Text } from "@react-email/text";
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
