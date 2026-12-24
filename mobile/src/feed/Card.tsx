import { isUUID, isCompanionId } from "@/api/ids";
import { memo, useState, useSyncExternalStore, useEffect } from "react";
import {
  View,
  Pressable,
  Text,
  TextInput,
  Share,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { setStringAsync } from "expo-clipboard";
import Bookmark from "lucide-react-native/icons/bookmark";
import Mail from "lucide-react-native/icons/mail";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import MessageCircle from "lucide-react-native/icons/message-circle";
import { Identity } from "@/components/Identity";
import { Action } from "@/components/Kit";
import { RelativeTimestamp } from "@/components/RelativeTimestamp";
import { useViewerState, useStandingWith } from "@/providers/Viewer";
import { useToast, errorText } from "@/providers/Feedback";
import { publicName } from "@/utils/identity";
import { font, useTheme } from "@/theme";
import { session } from "@/auth/native";
import type {
  PostDto,
  PublicUserDto,
  ReactionType,
  ReportReason,
} from "@/api/types";
import { react } from "./store";

export function useProfile(username?: string) {
  const name = username?.toLowerCase();
  const [profile, set] = useState<PublicUserDto>();
  const [failure, fail] = useState("");
  const [attempt, retry] = useState(0);
  const feed = useViewerState()!.feed;
  useEffect(() => {
    set(undefined);
    fail("");
    if (!name) return;
    const controller = new AbortController();
    session
      .request<PublicUserDto>(
        "GET",
        "accounts/profile/" + username + "/",
        undefined,
        controller.signal,
      )
      .then((p) => {
        if (controller.signal.aborted) return;
        if (
          p.username?.toLowerCase() !== name ||
          !isUUID(p.id) ||
          (p.companion_status != null &&
            !isCompanionId(p.companion_status.id)) ||
          p.is_private !== false ||
          p.has_blocked_me ||
          p.blocked_by_me ||
          feed.blocked.has(name)
        ) {
          fail("Profile unavailable.");
          return;
        }
        set(p);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(errorText(e));
      });
    return () => controller.abort();
  }, [username, name, attempt, feed]);
  return {
    profile: profile?.username.toLowerCase() === name ? profile : undefined,
    failure,
    retry: () => retry((n) => n + 1),
  };
}
export function Stand({ name }: { name: string }) {
  const social = useViewerState()!;
  const active = useStandingWith(name);
  return (
    <Action
      secondary
      label={active ? "Standing with · Undo" : "Stand With"}
      onPress={() => social.stand(name)}
    />
  );
}
const intents = {
  vent: "Just venting",
  advice: "Looking for advice",
  similar: "Looking for similar experiences",
  talk: "Open to talking",
};
const reasons: ReportReason[] = [
  "spam",
  "harassment",
  "hate",
  "self_harm",
  "violence",
  "misinformation",
  "other",
];
type Menu = "options" | "letter" | "delete" | "block" | "report";
function Tools({
  post,
  menu,
  close,
  open,
  detail,
}: {
  post: PostDto;
  menu: Menu;
  close: () => void;
  open: (m: Menu) => void;
  detail: boolean;
}) {
  const c = useTheme(),
    toast = useToast(),
    { feed } = useViewerState()!;
  const [input, set] = useState("");
  const [reason, choose] = useState<ReportReason>();
  const name = post.is_mine ? undefined : publicName(post.author_info);
  const { profile } = useProfile(
    menu === "options" && name
      ? (post.author_info.username ?? undefined)
      : undefined,
  );
  const url = "ornder://post/" + post.id;
  const base = "posts/" + post.id + "/";
  const letter = menu === "letter";
  return (
    <View
      style={{
        gap: 8,
        padding: 10,
        backgroundColor: c.elevated,
        borderRadius: 16,
      }}
    >
      {menu === "options" ? (
        <>
          {name && profile && (
            <>
              <Stand name={name} />
              <Action
                secondary
                label="Block user"
                onPress={() => open("block")}
              />
            </>
          )}
          {post.is_mine ? (
            <Action
              secondary
              label="Delete post"
              onPress={() => open("delete")}
            />
          ) : (
            <Action
              secondary
              label="Report post"
              onPress={() => open("report")}
            />
          )}
          {Platform.OS !== "web" && (
            <Action
              secondary
              label="Share post"
              onPress={async () => {
                await Share.share({ message: url });
                close();
              }}
            />
          )}
          <Action
            secondary
            label="Copy post link"
            onPress={async () => {
              if (!(await setStringAsync(url))) throw Error();
              toast("Post link copied.");
              close();
            }}
          />
        </>
      ) : menu === "delete" || menu === "block" ? (
        <Action
          label={menu === "delete" ? "Delete this post?" : "Confirm block"}
          onPress={async () => {
            if (menu === "delete") {
              await session.request("DELETE", base);
              feed.remove(post.id);
              toast("Post deleted.");
            } else if (name) {
              const result = await session.request<{ blocked: boolean }>(
                "POST",
                "accounts/" + name + "/block/",
                {},
              );
              if (!result.blocked) throw Error();
              feed.block(name);
              toast("User blocked.");
            }
            if (detail) {
              if (router.canGoBack()) router.back();
              else router.replace("/home");
            }
          }}
        />
      ) : (
        <>
          <Text style={{ color: c.text, fontFamily: font.medium }}>
            {letter ? "Send a private letter anonymously" : "Report post"}
          </Text>
          {!letter && (
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {reasons.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => choose(r)}
                  style={{ padding: 12 }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: r === reason }}
                >
                  <Text
                    style={{
                      color: r === reason ? c.accent : c.text,
                      textTransform: "capitalize",
                    }}
                  >
                    {r.replace("_", " ")}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <TextInput
            multiline
            maxLength={letter ? 500 : 1000}
            accessibilityLabel={letter ? "Letter" : "Details"}
            placeholder={letter ? "Share a little support" : "Optional details"}
            placeholderTextColor={c.muted}
            style={{
              color: c.text,
              padding: 12,
              minHeight: 92,
              backgroundColor: c.surface,
              borderRadius: 12,
            }}
            value={input}
            onChangeText={set}
          />
          <Action
            label={letter ? "Send letter" : "Submit report"}
            disabled={letter ? !input.trim() : !reason}
            onPress={async () => {
              if (letter) {
                await session.request("POST", base + "letters/", {
                  content: input.trim(),
                  is_sender_anonymous: true,
                });
                toast("Anonymous letter sent.");
              } else {
                await session.request("POST", "moderation/reports/", {
                  content_type: "post",
                  object_id: post.id,
                  reason,
                  details: input.trim(),
                });
                toast("Report submitted.");
              }
              close();
            }}
          />
        </>
      )}
      <Action secondary label="Cancel" onPress={close} />
    </View>
  );
}
export const Card = memo(function Card({
  id,
  detail = false,
  saved = false,
}: {
  id: string;
  detail?: boolean;
  saved?: boolean;
}) {
  const { feed } = useViewerState()!,
    c = useTheme(),
    toast = useToast();
  const post = useSyncExternalStore(feed.subscribe, () => feed.get(id));
  const [menu, open] = useState<Menu>();
  if (!post || (saved && !post.is_saved)) return null;
  const name = publicName(post.author_info);
  function toggle(kind: ReactionType | "save") {
    const path = "posts/" + id + "/";
    const changed = (p: PostDto) =>
      kind === "save"
        ? { ...p, is_saved: !p.is_saved }
        : react(p, kind, !p.reactions.mine.includes(kind));
    void feed
      .mutate(id, changed, async (p) => {
        if (kind === "save") {
          const { saved } = await session.request<{ saved: boolean }>(
            "POST",
            path + "save/",
            {},
          );
          return { ...p, is_saved: saved };
        }
        const { toggled } = await session.request<{ toggled: boolean }>(
          "POST",
          path + "react/",
          { type: kind },
        );
        return react(p, kind, toggled);
      })
      .then((p) => {
        if (p && kind === "save")
          toast(p.is_saved ? "Post saved." : "Post removed from Saved.");
      })
      .catch((e) => toast(errorText(e)));
  }
  const go = () => router.push({ pathname: "/post/[id]", params: { id } });
  const target = {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  } as const;
  return (
    <View
      style={{
        marginBottom: 10,
        padding: 14,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        gap: 10,
      }}
    >
      <View className="flex-row items-center gap-1">
        <Pressable
          disabled={!name}
          style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
          onPress={() =>
            name &&
            router.push({
              pathname: "/user/[username]",
              params: { username: post.author_info.username ?? name },
            })
          }
        >
          <Identity author={post.author_info} />
          {name && (
            <Text
              numberOfLines={1}
              style={{ marginLeft: 36, color: c.muted, fontSize: 12 }}
            >
              @{post.author_info.username}
            </Text>
          )}
        </Pressable>
        <RelativeTimestamp value={post.created_at} separator />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Post options"
          style={target}
          onPress={() => open(menu ? undefined : "options")}
        >
          <Ellipsis size={20} color={c.muted} />
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
        }}
      >
        <Text
          style={{
            textTransform: "capitalize",
            backgroundColor: c.elevated,
            borderRadius: 12,
            padding: 6,
            color: c.accent,
            fontSize: 12,
          }}
        >
          {post.category.replace(/_/g, " ")}
        </Text>
        <Text style={{ fontSize: 12, color: c.muted }}>
          {intents[post.intent]}
        </Text>
      </View>
      <Pressable disabled={detail} onPress={go}>
        <Text
          selectable={detail}
          numberOfLines={detail ? undefined : 7}
          style={{
            fontFamily: font.regular,
            fontSize: 15,
            lineHeight: 23,
            color: c.text,
          }}
        >
          {post.content}
        </Text>
      </Pressable>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          borderTopWidth: 1,
          borderColor: c.border,
        }}
      >
        {(["love", "me_too"] as const).map((kind) => {
          const active = post.reactions.mine.includes(kind);
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={kind === "love" ? "Love" : "Me Too"}
              onPress={() => toggle(kind)}
              style={{
                ...target,
                backgroundColor: active ? c.elevated : undefined,
                borderRadius: 14,
                paddingHorizontal: 5,
              }}
            >
              <Text style={{ color: active ? c.accent : c.muted }}>
                {kind === "love" ? "❤️" : "🤝"} {post.reactions[kind]}
              </Text>
            </Pressable>
          );
        })}
        {post.allow_comments && (
          <Pressable
            disabled={detail}
            accessibilityLabel="Comments"
            style={{ ...target, flexDirection: "row", gap: 3 }}
            onPress={go}
          >
            <MessageCircle color={c.muted} size={18} />
            <Text style={{ color: c.muted }}>{post.comments_count ?? 0}</Text>
          </Pressable>
        )}
        {!post.is_mine && (
          <Pressable
            accessibilityLabel="Send a letter"
            style={target}
            onPress={() => open("letter")}
          >
            <Mail color={c.muted} size={19} />
          </Pressable>
        )}
        <Pressable
          accessibilityLabel={post.is_saved ? "Unsave" : "Save"}
          style={target}
          onPress={() => toggle("save")}
        >
          <Bookmark
            color={post.is_saved ? c.accent : c.muted}
            fill={post.is_saved ? c.accent : "none"}
            size={19}
          />
        </Pressable>
      </View>
      {menu && (
        <Tools
          key={menu}
          post={post}
          detail={detail}
          menu={menu}
          close={() => open(undefined)}
          open={open}
        />
      )}
    </View>
  );
});
