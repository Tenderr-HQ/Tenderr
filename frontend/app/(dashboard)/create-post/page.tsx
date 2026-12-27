"use client";

import { toast, focusInvalid } from "@/lib/toast";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Info,
  ShieldCheck,
} from "lucide-react";
import { createPost } from "@/lib/api/posts";
import type { PostCategory, PostIntent } from "@/lib/api/types";

type DropdownOption = {
  label: string;
  value: string;
  description?: string;
};

const categories: DropdownOption[] = [
  { label: "Career", value: "career" },
  { label: "Family", value: "family" },
  { label: "Education", value: "education" },
  { label: "Lifestyle", value: "lifestyle" },
  { label: "Relationship", value: "relationship" },
  { label: "Mental Wellbeing", value: "mental_wellbeing" },
  { label: "Personal Growth", value: "personal_growth" },
];

const intents: DropdownOption[] = [
  {
    label: "I just want to vent",
    value: "vent",
    description: "Sometimes you just need someone to listen.",
  },
  {
    label: "I need advice",
    value: "advice",
    description: "Get different perspectives and suggestions.",
  },
  {
    label: "I want to hear similar experiences",
    value: "similar",
    description: "Connect with people who understand.",
  },
  {
    label: "I don't know, I just want to talk",
    value: "talk",
    description: "Start a conversation without pressure.",
  },
];

type CustomDropdownProps = {
  value: string;
  options: DropdownOption[];
  placeholder: string;
  onChange: (value: string) => void;
};

function CustomDropdown({
  value,
  options,
  placeholder,
  onChange,
}: CustomDropdownProps) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(
    (option) => option.value === value
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);


    return () => {
      document.removeEventListener("mousedown", handleClickOutside);

    };
  }, []);

  return (
    <div ref={dropdownRef}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        const root = event.currentTarget;
        const trigger = root.querySelector("button");
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          trigger?.focus();
          return;
        }
        const key = event.key;
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
        event.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => {
          const items = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="option"]'));
          const index = items.findIndex(item => item === document.activeElement);
          const next = key === "Home" ? 0 : key === "End" ? items.length - 1 :
            key === "ArrowUp" ? (index <= 0 ? items.length - 1 : index - 1) : (index + 1) % items.length;
          items[next]?.focus();
        });
      }} className="relative w-full">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
        className={`flex w-full items-center justify-between rounded-xl border bg-surface-elevated px-4 py-3.5 text-left text-sm shadow-sm outline-none transition-colors duration-200 focus-visible:ring-4 focus-visible:ring-purple-500/15 ${
          open
            ? "border-purple-500 ring-4 ring-purple-500/15"
            : "border-theme hover:border-purple-500/60"
        }`}
      >
        <span className={selectedOption ? "text-foreground" : "text-muted"}>
          {selectedOption?.label || placeholder}
        </span>

        <ChevronDown
          size={18}
          className={`text-muted transition-transform duration-200 ${
            open ? "rotate-180 text-purple-500" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox" aria-label={placeholder}
          className="absolute left-0 top-[calc(100%+8px)] z-50 max-h-64 w-full space-y-0.5 overflow-y-auto rounded-xl border border-theme bg-surface p-2 shadow-2xl shadow-black/25 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          {options.map((option) => {
            const selected = value === option.value;

            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(option.value);
                  dropdownRef.current?.querySelector("button")?.focus();
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left outline-none transition-colors duration-150 focus-visible:bg-purple-500/10 ${
                  selected
                    ? "bg-purple-500/10 text-purple-500 ring-1 ring-inset ring-purple-500/20"
                    : "text-foreground hover:bg-surface-elevated hover:text-purple-500"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {option.label}
                  </span>

                  {option.description && (
                    <span className="mt-1 block text-xs text-muted">
                      {option.description}
                    </span>
                  )}
                </span>

                {selected && (
                  <Check
                    size={17}
                    className="shrink-0 text-purple-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function CreatePostPage() {
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<PostCategory | "">("");
  const [intent, setIntent] = useState<PostIntent>("talk");
  const [anonymous, setAnonymous] = useState(true);
  const [allowComments, setAllowComments] = useState(true);

  const [isPublishing, setIsPublishing] = useState(false);

  const maxCharacters = 2000;

  const identityOptions: DropdownOption[] = [
    {
      label: "Anonymous",
      value: "anonymous",
      description: "Hide your public profile identity",
    },
    {
      label: "Your profile",
      value: "profile",
      description: "Show your profile as the author",
    },
  ];

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();


    if (!content.trim()) {
      focusInvalid(document.querySelector("form textarea"));
      toast.error("Please write something before publishing.");
      return;
    }

    if (!category) {
      toast.error("Please select a category for your post.");
      return;
    }

    if (isPublishing) return;

    setIsPublishing(true);

    try {
      await createPost({
        content: content.trim(),
        category,
        intent,
        allow_comments: allowComments,
        is_anonymous: anonymous,
      });

      toast.success(
        "Your post has been submitted successfully. It is awaiting moderation and will appear in the public feed once approved."
      );

      // Reset the form after successful submission.
      setContent("");
      setCategory("");
      setIntent("talk");
      setAnonymous(true);
      setAllowComments(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong while publishing your post.";

      toast.error(message);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-7 text-foreground transition-colors duration-200">
      {/* Page heading */}
      <div>
        <div className="relative flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
            Create a post
          </h1>

          <div className="group sm:relative">
            <button
              type="button"
              aria-label="Information about creating a post" aria-describedby="create-post-hint"
              className="flex size-8 items-center justify-center rounded-full text-muted transition hover:text-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            >
              <Info size={19} />
            </button>

            <div id="create-post-hint" role="tooltip" className="pointer-events-none absolute left-0 top-full z-50 mt-3 w-64 max-w-full sm:max-w-none rounded-xl border border-theme bg-surface-elevated p-4 text-left text-xs leading-6 text-foreground opacity-0 shadow-xl shadow-black/20 transition-colors duration-200 group-hover:opacity-100 group-focus-within:opacity-100 sm:left-0 sm:translate-x-0">
              <p className="mb-1 font-semibold text-purple-500">
                About creating posts
              </p>

              Share your thoughts, experiences, or questions on Ornder.
              Choose a category and tell the community what you need.
              You can publish using your profile or choose to remain anonymous.

              <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-theme bg-surface-elevated sm:left-2 sm:translate-x-0" />
            </div>
          </div>
        </div>

        <p className="mt-2 text-sm leading-6 text-muted">
          Share what&apos;s on your mind. Your voice matters.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-7 rounded-2xl border border-theme bg-surface p-5 shadow-sm sm:p-8"
      >
        {/* Post identity */}
        <div className="w-full space-y-3">
          <div>
            <label className="block text-sm font-semibold text-foreground">
              Post as
            </label>

            <p className="mt-1 text-xs text-muted">
              Choose how others will see your identity.
            </p>
          </div>

          <CustomDropdown
            value={anonymous ? "anonymous" : "profile"}
            options={identityOptions}
            placeholder="Choose your identity"
            onChange={(value) =>
              setAnonymous(value === "anonymous")
            }
          />

          <p className="text-xs leading-5 text-muted">
            {anonymous
              ? "Your public profile identity will not be displayed with this post."
              : "Your public profile will be displayed as the author of this post."}
          </p>
        </div>

        <div className="border-t border-theme" />

        {/* Post content */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="post-content"
              className="block text-sm font-semibold text-foreground"
            >
              What&apos;s on your mind?
            </label>

            <p className="mt-1 text-xs text-muted">
              Express yourself. Someone might need to hear your story.
            </p>
          </div>

          <textarea
            id="post-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Start writing your thoughts..."
            rows={7}
            maxLength={maxCharacters}
            className="w-full resize-y rounded-xl border border-theme bg-surface-elevated px-4 py-4 text-[15px] leading-7 text-foreground shadow-sm outline-none transition-colors duration-200 placeholder:text-muted hover:border-purple-500/60 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/15"
          />

          <div className="flex justify-end">
            <span
              className={`rounded-full bg-surface-elevated px-2.5 py-1 text-xs font-medium tabular-nums ${
                content.length >= maxCharacters
                  ? "text-red-500"
                  : "text-muted"
              }`}
            >
              {content.length}/{maxCharacters}
            </span>
          </div>
        </div>

        {/* Category */}
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-semibold text-foreground">
              Choose a category
            </label>

            <p className="mt-1 text-xs text-muted">
              Help people discover your post.
            </p>
          </div>

          <CustomDropdown
            value={category}
            options={categories}
            placeholder="Select a category"
            onChange={(value) =>
              setCategory(value as PostCategory)
            }
          />
        </div>

        {/* Intent */}
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-semibold text-foreground">
              What do you need right now?
            </label>

            <p className="mt-1 text-xs text-muted">
              Let people understand how they can support you.
            </p>
          </div>

          <CustomDropdown
            value={intent}
            options={intents}
            placeholder="Choose what you need"
            onChange={(value) =>
              setIntent(value as PostIntent)
            }
          />
        </div>

        <div className="border-t border-theme" />

        {/* Allow comments */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Allow comments
            </p>

            <p className="mt-1 text-xs text-muted">
              Let people respond to your post.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={allowComments}
            aria-label="Allow comments"
            onClick={() =>
              setAllowComments((previous) => !previous)
            }
            className={`relative h-6 w-11 shrink-0 rounded-full outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-purple-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent ${
              allowComments
                ? "bg-gradient-to-br from-purple-500 to-purple-700 shadow-md shadow-purple-600/30"
                : "bg-gray-400/50 dark:bg-gray-600"
            }`}
          >
            <span
              className={`absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
                allowComments ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Error message */}

        {/* Form actions */}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Link
            href="/home"
            className="flex items-center justify-center rounded-xl border border-theme px-6 py-3 text-sm font-semibold text-muted outline-none transition-colors duration-200 hover:bg-surface-elevated hover:text-foreground focus-visible:ring-2 focus-visible:ring-purple-500/60"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={isPublishing}
            className="group flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-purple-600/25 outline-none transition-colors duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-purple-600/40 focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-lg"
          >
            {isPublishing ? "Publishing..." : "Publish post"}
            {!isPublishing && (
              <ArrowRight
                size={16}
                className="transition-transform duration-200 group-hover:translate-x-0.5"
              />
            )}
          </button>
        </div>
      </form>

      {/* Privacy note */}
      <div className="flex items-start gap-3 rounded-2xl border border-purple-500/15 bg-purple-500/5 p-4">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-purple-500" />
        <p className="text-xs leading-6 text-muted">
          <span className="font-semibold text-purple-500">
            Your privacy matters.
          </span>{" "}
          Choosing Anonymous hides your public identity on the post.
          The platform may still process account information for
          security and moderation purposes.
        </p>
      </div>
    </div>
  );
}
