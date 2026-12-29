import { EmailButton, EmailLayout, Text } from "./shared/email-layout";

export interface LoginAlertProps {
  userName: string;
  ipAddress: string;
  securityUrl: string;
}

export default function LoginAlert({ userName, ipAddress, securityUrl }: LoginAlertProps) {
  return (
    <EmailLayout title="New login to your Ornder account" preview="Review a recent sign-in to your account." appUrl={securityUrl}>
      <Text>Hi {userName}, we detected a new login to your Ornder account.</Text>
      <Text><strong>IP address:</strong> {ipAddress}</Text>
      <EmailButton href={securityUrl}>Review Security Settings</EmailButton>
      <Text>If this wasn&apos;t you, change your password and review your active sessions. Sign out of any session you don&apos;t recognize.</Text>
    </EmailLayout>
  );
}

LoginAlert.PreviewProps = {
  userName: "Jordan",
  ipAddress: "192.0.2.42",
  securityUrl: "http://localhost:3000/settings/security",
} satisfies LoginAlertProps;
