
"use client";

import { useRef, useState } from "react";
import {
  ImagePlus,
  Video,
  Send,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import { createCommunityPostV2, isCommunityModerator, type CommunityRole } from "@/lib/api/communities-v2";
import { createCommunityPost } from "@/lib/api/communities";
import { ApiError } from "@/lib/api/errors";
import type { CommunityPostDto } from "@/lib/api/types";

function sanitizeDiagnostic(
  value: unknown,
  privateValues: string[],
  fieldName = "",
): unknown {
  if (/authorization|cookie|password|secret|token|email|username|media/i.test(fieldName)) {
    return "[redacted]";
  }

  if (typeof value === "string") {
    let safeValue = value;
    for (const privateValue of privateValues) {
      if (privateValue) safeValue = safeValue.split(privateValue).join("[redacted]");
    }
    return safeValue
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
      .replace(/\bBearer\s+[^\s"']+/gi, "Bearer [redacted]")
      .slice(0, 2500);
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeDiagnostic(item, privateValues));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).slice(0, 40).map(([key, item]) => [
        key,
        sanitizeDiagnostic(item, privateValues, key),
      ]),
    );
  }

  return value;
}

interface CommunityPostComposerProps {
  slug: string;
  viewerRole?: CommunityRole | null;
  onPostCreated: (post: CommunityPostDto) => void;
}

export default function CommunityPostComposer({
  slug,
  viewerRole,
  onPostCreated,
}: CommunityPostComposerProps) {
  const usesV2 = viewerRole !== undefined;
  const forcePublic = usesV2 && isCommunityModerator(viewerRole ?? null);
  const contentLimit = usesV2 ? 2000 : 5000;
  const submissionLock = useRef(false);
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [media, setMedia] = useState<File | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [diagnostic, setDiagnostic] = useState("");

  const handleMediaChange = (file: File | undefined) => {
    if (!file) return;

    if (!["image/", "video/"].some((type) => file.type.startsWith(type))) {
      setError("Please select an image or video.");
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError("Media must not exceed 50 MB.");
      return;
    }

    setMedia(file);
    setIsAnonymous(false);
    setError("");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submissionLock.current) return;
    if ((!usesV2 && !title.trim()) || !content.trim()) {
      setError("Please enter both a title and post content.");
      return;
    }

    submissionLock.current = true;
    try {
      setNotice("");
      setIsSubmitting(true);
      setError("");
      setDiagnostic("");

      const payload = {
        content: content.trim(),
        media,
        is_anonymous: !media && !forcePublic && isAnonymous,
      };
      if (usesV2) {
        const post = await createCommunityPostV2(slug, { ...payload, kind: "post" });
        if (!post.id || post.kind !== "post" || (post.status !== "pending" && post.status !== "approved")) {
          setError("The server returned an unexpected submission result. Check the community before trying again.");
          return;
        }
        if (post.status === "pending") setNotice("Your post is under review. Moderators will approve it shortly.");
        else onPostCreated(post);
      } else {
        onPostCreated(await createCommunityPost(slug, { ...payload, title: title.trim() }));
      }

      setTitle("");
      setContent("");
      setMedia(null);
      setIsAnonymous(true);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      if (err instanceof ApiError) {
        console.error("Community post request failed", {
          status: err.status,
          code: err.code,
        });

        if (process.env.NODE_ENV !== "production") {
          const response = sanitizeDiagnostic(
            err.raw,
            [title.trim(), content.trim(), media?.name ?? ""],
          );
          setDiagnostic(
            JSON.stringify(
              { status: err.status, code: err.code, response },
              null,
              2,
            ).slice(0, 4000),
          );
        }
      } else {
        console.error("Community post request failed");
      }
      setError(err instanceof Error ? err.message : "Unable to publish your post. Please try again.");
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-6 rounded-2xl border border-theme bg-surface p-5 sm:p-6"
    >
      <div className="mb-5">
        <h2 className="text-lg font-semibold">Create a post</h2>
        <p className="mt-1 text-sm text-muted">
          Share your thoughts with this community.
        </p>
      </div>

      <div className="space-y-4">
        {!usesV2 && <div>
          <label htmlFor="community-post-title" className="mb-2 block text-sm font-medium">
            Post title
          </label>

          <input
            id="community-post-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            placeholder="Give your post a title..."
            className="w-full rounded-xl border border-theme bg-background px-4 py-3 text-sm outline-none transition focus:border-purple-500"
            required
          />

          <p className="mt-1 text-right text-xs text-muted">
            {title.length}/200
          </p>
        </div>}

        <div>
          <label htmlFor="community-post-content" className="mb-2 block text-sm font-medium">
            What&apos;s on your mind?
          </label>

          <textarea
            id="community-post-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={contentLimit}
            rows={5}
            placeholder="Share your experience, thoughts or advice..."
            className="w-full resize-y rounded-xl border border-theme bg-background px-4 py-3 text-sm leading-6 outline-none transition focus:border-purple-500"
            required
          />

          <p className="mt-1 text-right text-xs text-muted">
            {content.length}/{contentLimit.toLocaleString()}
          </p>
        </div>

        {/* Media preview */}
        {media && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-theme p-3">
            <div className="flex min-w-0 items-center gap-3">
              {media.type.startsWith("image/") ? (
                <ImagePlus size={20} className="shrink-0 text-purple-500" />
              ) : (
                <Video size={20} className="shrink-0 text-purple-500" />
              )}

              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{media.name}</p>
                <p className="text-xs text-muted">
                  {(media.size / (1024 * 1024)).toFixed(2)} MB
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMedia(null);
                if (fileInputRef.current) {
                  fileInputRef.current.value = "";
                }
              }}
              className="rounded-lg p-2 text-muted hover:bg-background hover:text-red-500"
              aria-label="Remove attachment"
            >
              <X size={18} />
            </button>
          </div>
        )}

        {/* Attachment and anonymity */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(event) =>
                handleMediaChange(event.target.files?.[0])
              }
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-theme px-3 py-2 text-xs font-medium transition hover:border-purple-500/40 hover:text-purple-500"
            >
              <ImagePlus size={16} />
              Add media
            </button>
          </div>

          {!forcePublic && <button
            type="button"
            disabled={!!media}
            onClick={() => setIsAnonymous((previous) => !previous)}
            className="inline-flex items-center gap-2 rounded-xl border border-theme px-3 py-2 text-xs font-medium transition hover:border-purple-500/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAnonymous ? (
              <EyeOff size={16} className="text-purple-500" />
            ) : (
              <Eye size={16} className="text-purple-500" />
            )}

            {isAnonymous ? "Post anonymously" : "Post publicly"}
          </button>}
        </div>

        {media && (
          <p className="text-xs leading-5 text-amber-500">
            Attaching media will post publicly. Photos and videos can
            identify you.
          </p>
        )}

        {notice && <p role="status" className="text-sm text-purple-500">{notice}</p>}
        {error && (
          <div>
            <p role="alert" className="text-sm text-red-500">{error}</p>
            {diagnostic && (
              <details className="mt-3 rounded-xl border border-theme bg-background p-3 text-xs text-muted">
                <summary className="cursor-pointer font-medium">Development response details (sanitized)</summary>
                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words">{diagnostic}</pre>
              </details>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || (!usesV2 && !title.trim()) || !content.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <OrnderSpinner size={18} label="Publishing post" className="text-current" />
              Publishing...
            </>
          ) : (
            <>
              <Send size={17} />
              Publish post
            </>
          )}
        </button>
      </div>
    </form>
  );
}
