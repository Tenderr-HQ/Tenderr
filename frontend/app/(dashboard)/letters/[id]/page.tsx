import LettersPage from "../page";

export default async function LetterNotificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LettersPage initialLetterId={id} />;
}
