import { EmailButton, EmailLayout, Text, FallbackLink } from "./shared/email-layout";

export interface PasswordResetProps {
  userName: string;
  resetUrl: string;
}

export default function PasswordReset({ userName, resetUrl }: PasswordResetProps) {
  return (
    <EmailLayout title="Reset your password" preview="Use this link to choose a new Ornder password." appUrl={resetUrl}>
      <Text>Hi {userName},</Text>
      <Text>We received a request to reset your Ornder password. Use the link below to choose a new one.</Text>
      <EmailButton href={resetUrl}>Reset Password</EmailButton>
      <FallbackLink href={resetUrl} />
      <Text>This link expires in one hour. If you didn&apos;t request a reset, you can ignore this email.</Text>
    </EmailLayout>
  );
}

PasswordReset.PreviewProps = {
  userName: "Jordan",
  resetUrl: "http://localhost:3000/reset-password?token=fictional-reset-token",
} satisfies PasswordResetProps;
