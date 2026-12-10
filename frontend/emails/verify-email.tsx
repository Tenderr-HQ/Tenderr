import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Tailwind,
  Text,
} from "@react-email/components";

export interface VerifyEmailProps {
  userName: string;
  verifyUrl: string;
}

export default function VerifyEmail({ userName, verifyUrl }: VerifyEmailProps) {
  return (
    <Html>
      <Head />
      <Tailwind>
        <Body className="bg-white font-sans">
          <Container className="mx-auto max-w-[465px] rounded border border-solid border-gray-200 p-5">
            <Heading className="text-2xl font-semibold text-gray-900">
              Welcome to unheard, {userName}
            </Heading>
            <Text className="text-base leading-6 text-gray-700">
              Please verify your email to unlock your safe space.
            </Text>
            <Button
              href={verifyUrl}
              className="rounded bg-purple-600 px-5 py-3 font-semibold text-white"
            >
              Verify Email
            </Button>
            <Text className="mt-6 text-sm text-gray-500">
              If you didn&apos;t create an account, you can ignore this email.
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
