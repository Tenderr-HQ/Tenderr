import { Text } from "@react-email/components";
import { EmailButton, EmailLayout } from "./shared/email-layout";
import { styles } from "./shared/email-styles";

export interface ModerationActionProps {
  userName: string;
  action: string;
  reason?: string;
  appUrl: string;
}

export default function ModerationAction({ userName, action, reason, appUrl }: ModerationActionProps) {
  const supportUrl = new URL("/settings/help", appUrl).href;

  return (
    <EmailLayout title="A moderator took action on your content" preview="Review the moderation decision and find support." appUrl={appUrl}>
      <Text style={styles.text}>Hi {userName}, a moderator reviewed your content and took the following action.</Text>
      <Text style={styles.text}><strong>Action:</strong> {action}</Text>
      {reason && <Text style={styles.text}><strong>Reason:</strong> {reason}</Text>}
      <Text style={styles.text}>If you have questions about this decision, open Help and use the email support option.</Text>
      <EmailButton href={supportUrl}>Open Help and Support</EmailButton>
    </EmailLayout>
  );
}

ModerationAction.PreviewProps = {
  userName: "Jordan",
  action: "A post was removed.",
  reason: "The post included personal contact information.",
  appUrl: "http://localhost:3000/home",
} satisfies ModerationActionProps;
