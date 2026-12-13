import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, FallbackLink } from "./shared/email-layout";
import { styles } from "./shared/email-styles";

export interface VerifyEmailProps {
  userName: string;
  verifyUrl: string;
}

export default function VerifyEmail({ userName, verifyUrl }: VerifyEmailProps) {
  return (
    <EmailLayout title="Verify your email address" preview="Confirm your email to finish setting up Ornder." appUrl={verifyUrl}>
      <Text style={styles.text}>Welcome to Ornder, {userName}!</Text>
      <Text style={styles.text}>Confirm that this email address belongs to you to finish setting up your account.</Text>
      <EmailButton href={verifyUrl}>Verify Email</EmailButton>
      <FallbackLink href={verifyUrl} />
      <Text style={styles.text}>This link expires in 24 hours. If you didn&apos;t create an Ornder account, you can ignore this email.</Text>
    </EmailLayout>
  );
}

VerifyEmail.PreviewProps = {
  userName: "Jordan",
  verifyUrl: "http://localhost:3000/verify-email?token=fictional-verification-token",
} satisfies VerifyEmailProps;
