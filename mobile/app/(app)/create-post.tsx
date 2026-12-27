import { useState } from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { Page, Panel, Action } from "@/components/Kit";
import { Choice, Draft, Toggle } from "@/feed/Compose";
import { useToast } from "@/providers/Feedback";
import { useViewerState } from "@/providers/Viewer";
import { useTheme, font } from "@/theme";
import { session } from "@/auth/native";
import { isUUID } from "@/api/ids";
import type {
  PostCategory,
  PostIntent,
  PostDto,
  CreatePostPayload,
} from "@/api/types";
const categories: Record<PostCategory, string> = {
  career: "Career",
  family: "Family",
  education: "Education",
  lifestyle: "Lifestyle",
  relationship: "Relationship",
  mental_wellbeing: "Mental Wellbeing",
  personal_growth: "Personal Growth",
};
const intents: Record<PostIntent, string> = {
  vent: "I just want to vent",
  advice: "I need advice",
  similar: "Similar experiences",
  talk: "I just want to talk",
};
export default function CreatePost() {
  const c = useTheme(),
    toast = useToast(),
    { feed } = useViewerState()!;
  const [text, set] = useState(""),
    [category, choose] = useState<PostCategory>(),
    [intent, need] = useState<PostIntent>("talk"),
    [anonymous, hide] = useState(true),
    [comments, allow] = useState(true);
  async function publish() {
    if (!text.trim() || !category) return;
    const payload: CreatePostPayload = {
      content: text.trim(),
      category,
      intent,
      is_anonymous: anonymous,
      allow_comments: comments,
    };
    const post = await session.request<PostDto>(
      "POST",
      "posts/create/",
      payload,
    );
    if (post.is_mine && isUUID(post.id)) feed.merge([post], feed.revision());
    toast("Post submitted. Visibility depends on moderation.");
    feed.published();
    if (router.canGoBack()) router.back();
    else router.replace("/my-posts");
  }
  return (
    <Page>
      <Panel>
        <Text style={{ color: c.text, fontFamily: font.bold, fontSize: 20 }}>
          What&apos;s on your mind?
        </Text>
        <Draft
          label="What's on your mind?"
          text={text}
          set={set}
          limit={2000}
        />
        <Choice<PostCategory>
          label="Category"
          options={categories}
          value={category}
          set={choose}
        />
        <Choice<PostIntent>
          label="What do you need?"
          options={intents}
          value={intent}
          set={need}
        />
        <Toggle label="Post anonymously" value={anonymous} set={hide} />
        <Text style={{ color: c.muted }}>
          {anonymous
            ? "Anonymous posts hide your public identity."
            : "Your profile will be shown with this post."}
        </Text>
        <Toggle label="Allow comments" value={comments} set={allow} />
        <Action
          label="Post"
          disabled={!text.trim() || !category}
          onPress={publish}
        />
        <Action
          secondary
          label="Cancel"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/home")
          }
        />
      </Panel>
    </Page>
  );
}
