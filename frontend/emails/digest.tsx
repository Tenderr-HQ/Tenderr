import { EmailLayout, Text, Section } from "./shared/email-layout";
import { styles } from "./shared/email-styles";

export interface DigestNotification {
  title: string;
  body: string;
  link: string;
}

export interface DigestProps {
  userName: string;
  notifications: DigestNotification[];
  appUrl: string;
}

export default function Digest({ userName, notifications, appUrl }: DigestProps) {
  const preferencesUrl = new URL("/settings/notifications", appUrl).href;

  return (
    <EmailLayout title="Your Ornder digest" preview="Catch up on recent activity in Ornder." appUrl={appUrl}>
      <Text>Hi {userName}, here&apos;s your daily update.</Text>
      {notifications.length === 0 && <Text>You&apos;re all caught up.</Text>}
      {notifications.map(({ title, body, link }, index) => (
        <Section key={index} style={styles.card}>
          <div style={styles.cardContent}>
            <h2 style={styles.cardHeading}>{title}</h2>
            <Text>{body}</Text>
            <a target="_blank" href={link} style={styles.link}>View activity in Ornder</a>
          </div>
        </Section>
      ))}
      <Text>
        <a target="_blank" href={preferencesUrl} style={styles.link}>Manage notification preferences</a>
      </Text>
    </EmailLayout>
  );
}

Digest.PreviewProps = {
  userName: "Jordan",
  appUrl: "http://localhost:3000/home",
  notifications: [
    {
      title: "New activity on your post",
      body: "There are new replies to a conversation you started.",
      link: "http://localhost:3000/notifications",
    },
    {
      title: "A community update",
      body: "One of your communities has a new discussion.",
      link: "http://localhost:3000/communities",
    },
  ],
} satisfies DigestProps;
