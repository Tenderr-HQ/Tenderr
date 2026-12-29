import { EmailButton, EmailLayout, Text } from "./shared/email-layout";

export interface WelcomeProps {
  userName: string;
  appUrl: string;
}

export default function Welcome({ userName, appUrl }: WelcomeProps) {
  return (
    <EmailLayout title="Welcome to Ornder" preview="Find your people and share at your own pace." appUrl={appUrl}>
      <Text>We&apos;re glad you&apos;re here, {userName}.</Text>
      <Text>Share anonymously when you want to be heard, or spend time with supportive stories from people who have been there too.</Text>
      <Text>Write an Anonymous Letter to put your thoughts into words, or join Communities built around what matters to you.</Text>
      <EmailButton href={appUrl}>Open Ornder</EmailButton>
    </EmailLayout>
  );
}

Welcome.PreviewProps = { userName: "Jordan", appUrl: "http://localhost:3000/home" } satisfies WelcomeProps;
