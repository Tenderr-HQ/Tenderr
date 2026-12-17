import { useSyncExternalStore } from "react";
import { session } from "@/auth/native";
export function useSession() {
  return useSyncExternalStore(session.subscribe, session.snapshot);
}
