import { Redirect } from "expo-router";
import { session } from "@/auth/native";
import { useSession } from "@/hooks/useSession";
import { Page, Brand, Panel, Action } from "@/components/Kit";

export default function Index() {
  const { status } = useSession();
  if (status === "offline")
    return (
      <Page>
        <Brand />
        <Panel>
          <Action label="Retry session check" onPress={session.check} />
          <Action secondary label="Sign out" onPress={session.logout} />
        </Panel>
      </Page>
    );
  return (
    <Redirect
      href={
        status === "ready"
          ? "/home"
          : status === "verify"
            ? "/verify-email"
            : "/login"
      }
    />
  );
}
