import {
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
  useState,
  type ReactElement,
} from "react";
import {
  View,
  Text,
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { session } from "@/auth/native";
import type { Paginated } from "@/api/types";
import { useToast, errorText } from "@/providers/Feedback";
import { useViewerState } from "@/providers/Viewer";
import { Action } from "@/components/Kit";
import { useTheme } from "@/theme";

export function List<T extends { id: string | number }, Source extends T = T>({
  path,
  render,
  normalize,
  header,
  empty,
  visible,
  onComplete,
  refreshOnFocus = false,
  disabled = false,
}: {
  path: string;
  render: (row: T) => ReactElement;
  normalize?: (rows: Source[], start: number) => T[];
  header?: ReactElement;
  empty: string;
  visible?: (row: T) => boolean;
  onComplete?: (rows: T[]) => void;
  refreshOnFocus?: boolean;
  disabled?: boolean;
}) {
  const c = useTheme(),
    toast = useToast(),
    { feed } = useViewerState()!;
  const [rows, set] = useState<T[]>([]),
    [busy, loading] = useState(1),
    [error, fail] = useState("");
  const hasContent = useSyncExternalStore(
    feed.subscribe,
    () => !visible || rows.some(visible),
    () => true,
  );
  const next = useRef(1),
    current = useRef<AbortController | null>(null);
  const load = useCallback(
    async (page: number) => {
      if (disabled) {
        loading(0);
        return;
      }
      if (!page || current.current) return;
      const controller = new AbortController();
      current.current = controller;
      loading(page);
      fail("");
      const start = feed.revision();
      try {
        const data = await session.request<Paginated<Source>>(
          "GET",
          path + (path.includes("?") ? "&" : "?") + "page=" + page,
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const batch = normalize ? normalize(data.results, start) : data.results;
        next.current = data.next && batch.length ? page + 1 : 0;
        set((prev) =>
          Array.from(
            new Map(
              [...(page === 1 ? [] : prev), ...batch].map((item) => [
                item.id,
                item,
              ]),
            ).values(),
          ),
        );
      } catch (e) {
        if (!controller.signal.aborted) {
          next.current = page;
          fail(errorText(e));
          toast(errorText(e));
        }
      } finally {
        if (current.current === controller) {
          current.current = null;
          loading(0);
        }
      }
    },
    [path, feed, normalize, toast, disabled],
  );
  useEffect(() => {
    void load(1);
    return () => {
      current.current?.abort();
      current.current = null;
    };
  }, [load]);
  useEffect(() => {
    if (!busy && !error && !disabled && !next.current) onComplete?.(rows);
  }, [busy, error, disabled, rows, onComplete]);
  useFocusEffect(
    useCallback(() => {
      if (refreshOnFocus) void load(1);
    }, [refreshOnFocus, load]),
  );
  return (
    <FlatList
      style={{ flex: 1 }}
      contentContainerStyle={{
        padding: 10,
        paddingBottom: 40,
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
      }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      data={hasContent ? rows : []}
      keyExtractor={(v) => String(v.id)}
      renderItem={({ item }) => render(item)}
      initialNumToRender={5}
      windowSize={7}
      refreshing={!disabled && busy === 1 && !!rows.length}
      onRefresh={disabled ? undefined : () => load(1)}
      onEndReachedThreshold={0.35}
      onEndReached={() => {
        if (!busy && !error) void load(next.current);
      }}
      ListHeaderComponent={
        <>
          {header}
          {!disabled && Platform.OS === "web" && (
            <Pressable
              accessibilityRole="button"
              style={{ padding: 12, alignSelf: "flex-end" }}
              onPress={() => load(1)}
            >
              <Text style={{ color: c.accent }}>Refresh</Text>
            </Pressable>
          )}
        </>
      }
      ListEmptyComponent={
        busy ? (
          <View accessibilityLabel="Loading">
            {[1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  backgroundColor: c.surface,
                  gap: 16,
                  padding: 22,
                  borderRadius: 18,
                  marginBottom: 10,
                }}
              >
                {[45, 100, 85, 60].map((n) => (
                  <View
                    key={n}
                    style={{
                      height: 15,
                      width: (n + "%") as `${number}%`,
                      borderRadius: 8,
                      backgroundColor: c.elevated,
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
        ) : !error ? (
          <Text style={{ color: c.muted, textAlign: "center", padding: 22 }}>
            {empty}
          </Text>
        ) : null
      }
      ListFooterComponent={
        error ? (
          <View>
            <Text style={{ color: c.text, padding: 12 }}>{error}</Text>
            <Action label="Retry" onPress={() => load(next.current)} />
          </View>
        ) : busy > 1 ? (
          <ActivityIndicator color={c.accent} />
        ) : null
      }
    />
  );
}
