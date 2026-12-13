import { Text } from "@react-email/components";
import { EmailButton, EmailLayout } from "./shared/email-layout";
import { styles } from "./shared/email-styles";

export interface LoginAlertProps {
  userName: string;
  ipAddress: string;
  securityUrl: string;
}

export default function LoginAlert({ userName, ipAddress, securityUrl }: LoginAlertProps) {
  return (
    <EmailLayout title="New login to your Ornder account" preview="Review a recent sign-in to your account." appUrl={securityUrl}>
      <Text style={styles.text}>Hi {userName}, we detected a new login to your Ornder account.</Text>
      <Text style={styles.text}><strong>IP address:</strong> {ipAddress}</Text>
      <EmailButton href={securityUrl}>Review Security Settings</EmailButton>
      <Text style={styles.text}>If this wasn&apos;t you, change your password and review your active sessions. Sign out of any session you don&apos;t recognize.</Text>
    </EmailLayout>
  );
}

LoginAlert.PreviewProps = {
  userName: "Jordan",
  ipAddress: "192.0.2.42",
  securityUrl: "http://localhost:3000/settings/security",
} satisfies LoginAlertProps;
