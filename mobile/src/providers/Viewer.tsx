import {
  createContext,
  useContext,
  useCallback,
  useState,
  useRef,
  useEffect,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import type { StandWithItem, Paginated, UnreadCountDto } from "@/api/types";
import { pages } from "@/api/client";
import { session } from "@/auth/native";
import { useSession } from "@/hooks/useSession";

interface Social {
  unread?: number;
  supported: ReadonlySet<string>;
  loadRelationships: () => void;
  refreshCount: () => void;
}
const Context = createContext<Social | undefined>(undefined);
export const useViewerState = () => useContext(Context);

// This provider is mounted only inside the verified route group.
export function ViewerProvider({ children }: PropsWithChildren) {
  const [unread, setUnread] = useState<number>();
  const [supported, setSupported] = useState<ReadonlySet<string>>(new Set());
  const loading = useRef(false);
  const alive = useRef(false);
  const refreshCount = useCallback(() => {
    session
      .request<UnreadCountDto>("GET", "notifications/unread-count/")
      .then(({ count }) => {
        if (alive.current && Number.isSafeInteger(count) && count >= 0)
          setUnread(count);
      })
      .catch(() => undefined);
  }, []);
  const loadRelationships = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    async function load() {
      const names = new Set<string>();
      for await (const rows of pages((n) =>
        session.request<Paginated<StandWithItem>>(
          "GET",
          "accounts/me/stand-with/?page=" + n,
        ),
      )) {
        if (!alive.current) return;
        for (const { target } of rows) {
          if (
            target?.username &&
            !target.is_private &&
            !target.has_blocked_me &&
            !target.blocked_by_me
          )
            names.add(target.username.toLowerCase());
        }
      }
      if (alive.current) setSupported(names);
    }
    void load().catch(() => {
      loading.current = false;
    });
  }, []);
  useEffect(() => {
    alive.current = true;
    refreshCount();
    let last = Date.now();
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active" && Date.now() - last > 60000) {
        last = Date.now();
        void session.check().then(() => {
          if (alive.current && session.snapshot().status === "ready")
            refreshCount();
        });
      }
    });
    return () => {
      alive.current = false;
      listener.remove();
    };
  }, [refreshCount]);
  return (
    <Context.Provider
      value={{ unread, supported, loadRelationships, refreshCount }}
    >
      {children}
    </Context.Provider>
  );
}
export function useStandingWith(name?: string) {
  const viewer = useSession();
  const social = useViewerState();
  const eligible =
    !!name &&
    viewer.status === "ready" &&
    viewer.viewer.username.toLowerCase() !== name;
  const load = social?.loadRelationships;
  useEffect(() => {
    if (eligible) load?.();
  }, [eligible, load]);
  return eligible && social?.supported.has(name);
}
