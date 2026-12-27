
"use client";

import { useDialogFocus } from "@/hooks/useDialogFocus";
import NextImage from "next/image";
import { toast } from "@/lib/toast";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Info,
  MessageCircle,
  Send,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";

import { createPost } from "@/lib/api/posts";
import { getCachedMe } from "@/lib/api/accounts";
import type { MeDto, PostCategory, PostIntent } from "@/lib/api/types";

type CreatePostModalProps = {
  onClose: () => void;
  onPublished: () => void;
};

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
    label: "Similar experiences",
    value: "similar",
    description: "Connect with people who understand.",
  },
  {
    label: "I just want to talk",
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
      }} className="relative min-w-0 flex-1">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
        className={`flex w-full items-center justify-between gap-2 rounded-full border px-4 py-2.5 text-left text-sm outline-none transition ${
          open
            ? "border-[#8B5CF6] bg-[#30204B] ring-2 ring-[#8B5CF6]/15"
            : "border-[#6746A0]/50 bg-[#211733] hover:border-[#8B5CF6]/70"
        }`}
      >
        <span className="truncate text-[#EDE9FE]">
          {selectedOption?.label || placeholder}
        </span>

        <ChevronDown
          size={16}
          className={`shrink-0 text-[#C4B5FD] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox" aria-label={placeholder}
          className="absolute left-0 top-full z-[120] mt-2 max-h-64 w-full min-w-[220px] overflow-y-auto rounded-xl border border-[#6746A0] bg-[#21133B] p-2 shadow-2xl shadow-black/40 animate-in fade-in slide-in-from-top-2 duration-150"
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
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left transition ${
                  selected
                    ? "bg-[#8B5CF6]/15 text-[#C4B5FD]"
                    : "text-[#EDE9FE] hover:bg-[#30204B]"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {option.label}
                  </span>

                  {option.description && (
                    <span className="mt-1 block text-xs leading-5 text-[#A78BFA]">
                      {option.description}
                    </span>
                  )}
                </span>

                {selected && (
                  <Check
                    size={16}
                    className="shrink-0 text-[#A78BFA]"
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

export default function CreatePostModal({
  onClose,
  onPublished,
}: CreatePostModalProps) {
  const dialog = useDialogFocus<HTMLDivElement>(true);
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<PostCategory | "">("");
  const [intent, setIntent] = useState<PostIntent>("talk");
  const [anonymous, setAnonymous] = useState(true);
  const [allowComments, setAllowComments] = useState(true);

  const [currentUser, setCurrentUser] = useState<MeDto | null>(null);

  const [isPublishing, setIsPublishing] = useState(false);
  const [showPostInfo, setShowPostInfo] = useState(false);

  const maxCharacters = 2000;

  // Fetch the logged-in user's profile.
  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const user = await getCachedMe();

        if (mounted) {
          setCurrentUser(user);
        }
      } catch (error) {
        console.error("Unable to load composer user:", error);
      }
    }

    loadUser();

    return () => {
      mounted = false;
    };
  }, []);

  const identityOptions: DropdownOption[] = [
    {
      label: "Anonymous",
      value: "anonymous",
      description: "Your public identity will be hidden.",
    },
    {
      label: "Your profile",
      value: "profile",
      description: "Your profile will appear as the author.",
    },
  ];

  // Lock background scrolling while the modal is open.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPublishing) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose, isPublishing]);

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();


    if (!content.trim()) {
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

      setContent("");
      setCategory("");
      setIntent("talk");
      setAnonymous(true);
      setAllowComments(true);

      onPublished();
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
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !isPublishing
        ) {
          onClose();
        }
      }}
    >
      <div
        ref={dialog} tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Create a post"
        className="
          relative flex h-[100dvh] w-full flex-col overflow-hidden
          border border-[#6746A0]/40 bg-[#21133B]
          shadow-2xl shadow-black/50
          animate-in fade-in duration-200
          sm:h-[96dvh] sm:w-[92vw] sm:max-w-4xl sm:rounded-2xl
        "
      >
        {/* Mobile Header */}
        <div className="relative flex h-16 shrink-0 items-center justify-between border-b border-[#6746A0]/30 px-4 sm:hidden">
          <button
            type="button"
            onClick={onClose}
            disabled={isPublishing}
            aria-label="Close create post modal"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4B5FD] transition hover:bg-[#30204B] disabled:opacity-50"
          >
            <X size={25} />
          </button>

          <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
            <h2 className="text-base font-bold text-white">
              Create post
            </h2>

            <button
              type="button"
              onClick={() => setShowPostInfo((previous) => !previous)}
              aria-label="Information about identity and privacy"
              aria-expanded={showPostInfo}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#A78BFA] transition hover:bg-[#30204B] hover:text-white"
            >
              <Info size={18} />
            </button>
          </div>

          <button
            type="submit"
            form="create-post-form"
            disabled={isPublishing || !content.trim() || !category}
            className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#7C3AED] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPublishing ? "Posting..." : "Post"}
          </button>
        </div>

        {/* Desktop Header */}
        <div className="hidden h-[76px] shrink-0 items-center justify-between border-b border-[#6746A0]/30 px-8 sm:flex">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-white">
              Create post
            </h2>

            <button
              type="button"
              onClick={() => setShowPostInfo((previous) => !previous)}
              aria-label="Information about identity and privacy"
              aria-expanded={showPostInfo}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#A78BFA] transition hover:bg-[#30204B] hover:text-white"
            >
              <Info size={19} />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPublishing}
            aria-label="Close create post modal"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4B5FD] transition hover:bg-[#30204B] hover:text-white disabled:opacity-50"
          >
            <X size={24} />
          </button>
        </div>

        {/* Post Information Panel */}
        {showPostInfo && (
          <div className="absolute left-4 right-4 top-[72px] z-[130] rounded-2xl border border-[#6746A0]/60 bg-[#30204B] p-4 shadow-2xl shadow-black/40 sm:left-8 sm:right-auto sm:top-[65px] sm:w-[360px]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  size={19}
                  className="text-[#A78BFA]"
                />
                <h3 className="text-sm font-semibold text-white">
                  Identity & Privacy
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setShowPostInfo(false)}
                aria-label="Close information"
                className="rounded-full p-1 text-[#C4B5FD] transition hover:bg-[#21133B]"
              >
                <X size={17} />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs leading-5 text-[#D8CCF5]">
              <div>
                <p className="font-semibold text-white">
                  <UserRound
                    size={14}
                    className="mr-2 inline-block text-[#A78BFA]"
                  />
                  Posting anonymously
                </p>
                <p className="mt-1">
                  Your public profile identity will not be displayed
                  as the author of your post. Other users will see
                  your post as anonymous.
                </p>
              </div>

              <div>
                <p className="font-semibold text-white">
                  <UserRound
                    size={14}
                    className="mr-2 inline-block text-[#A78BFA]"
                  />
                  Posting with your profile
                </p>
                <p className="mt-1">
                  Your profile identity will be associated with
                  your post. Other users can see who shared it.
                </p>
              </div>

              <div>
                <p className="font-semibold text-white">
                  <ShieldCheck
                    size={14}
                    className="mr-2 inline-block text-[#A78BFA]"
                  />
                  Your privacy matters
                </p>
                <p className="mt-1">
                  Choosing anonymous posting hides your public
                  identity, but it does not mean your account
                  information is never processed. Information may
                  still be used for security, moderation, and
                  platform operations.
                </p>
              </div>
            </div>
          </div>
        )}

        <form
          id="create-post-form"
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* Author and Settings */}
          <div className="shrink-0 space-y-4 border-b border-[#6746A0]/30 px-4 py-4 sm:px-8 sm:py-5">
            {/* Author */}
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#8B5CF6]/40 bg-[#30204B] sm:h-14 sm:w-14">
                {anonymous ? (
                  <NextImage width={176} height={176} loading="eager"
                    src="/anonymous-avatar.png"
                    alt="Anonymous avatar"
                    className="h-full w-full object-cover"
                  />
                ) : currentUser?.avatar_url ? (
                  <NextImage width={176} height={176} loading="eager" unoptimized
                    src={currentUser.avatar_url}
                    alt="Your profile picture"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound
                    size={25}
                    className="text-[#C4B5FD]"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  {anonymous
                    ? "Posting anonymously"
                    : currentUser?.display_name ||
                      currentUser?.username ||
                      "Posting as yourself"}
                </p>

                {/* Identity Dropdown */}
                <div className="mt-2 w-[160px] max-w-full">
                  <CustomDropdown
                    value={anonymous ? "anonymous" : "profile"}
                    options={identityOptions}
                    placeholder="Choose identity"
                    onChange={(value) =>
                      setAnonymous(value === "anonymous")
                    }
                  />
                </div>
              </div>
            </div>

            {/* Post Settings */}
            <div className="flex flex-wrap items-center gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-3">
              <div className="w-[145px] max-w-full sm:w-full">
                <CustomDropdown
                  value={category}
                  options={categories}
                  placeholder="Category"
                  onChange={(value) =>
                    setCategory(value as PostCategory)
                  }
                />
              </div>

              <div className="w-[155px] max-w-full sm:w-full">
                <CustomDropdown
                  value={intent}
                  options={intents}
                  placeholder="What do you need?"
                  onChange={(value) =>
                    setIntent(value as PostIntent)
                  }
                />
              </div>

              {/* Comments Setting */}
              <button
                type="button"
                role="switch" aria-label="Allow comments"
                aria-checked={allowComments}
                onClick={() =>
                  setAllowComments((previous) => !previous)
                }
                className={`flex items-center justify-between gap-2 rounded-full border px-3 py-2.5 text-sm transition sm:w-full sm:px-4 ${
                  allowComments
                    ? "border-[#8B5CF6]/50 bg-[#8B5CF6]/10 text-[#EDE9FE]"
                    : "border-[#6746A0]/50 bg-[#211733] text-[#A78BFA]"
                }`}
              >
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <MessageCircle size={15} />
                  Comments: {allowComments ? "On" : "Off"}
                </span>

                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    allowComments ? "bg-[#A78BFA]" : "bg-gray-500"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Writing Area */}
          <div className="flex min-h-0 flex-1 flex-col px-4 sm:px-8">
            <label
              htmlFor="post-content"
              className="sr-only"
            >
              What&apos;s on your mind?
            </label>

            <textarea aria-label="Post content"
              id="post-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="What's on your mind?"
              maxLength={maxCharacters}
              className="
                min-h-[180px] w-full flex-1 resize-none
                border-0 bg-transparent py-5
                text-base leading-8 text-white
                !outline-none !ring-0 !shadow-none
                placeholder:text-[#A78BFA]/70
                focus:!border-0 focus:!outline-none
                focus:!ring-0 focus:!shadow-none
                focus-visible:!outline-none
                sm:py-6 sm:text-lg
              "
            />
          </div>

          {/* Error Message */}

          {/* Bottom Action Bar */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#6746A0]/40 bg-[#281942] px-4 py-3 sm:px-8 sm:py-4">
            <div className="min-w-0">
              <p
                className={`text-xs font-medium tabular-nums ${
                  content.length >= maxCharacters
                    ? "text-red-400"
                    : "text-[#C4B5FD]"
                }`}
              >
                {content.length}/{maxCharacters} characters
              </p>

              <p className="mt-1 hidden text-[11px] text-[#A78BFA] sm:block">
                Your post will be reviewed before appearing publicly.
              </p>
            </div>

            {/* Desktop Publish Button */}
            <button
              type="submit"
              disabled={isPublishing || !content.trim() || !category}
              className="
                hidden shrink-0 items-center justify-center gap-2
                rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9]
                px-7 py-3 text-sm font-semibold text-white
                shadow-lg shadow-purple-900/30 transition
                hover:-translate-y-0.5 hover:shadow-purple-700/30
                disabled:cursor-not-allowed disabled:opacity-50
                disabled:hover:translate-y-0 sm:flex
              "
            >
              {isPublishing ? (
                "Publishing..."
              ) : (
                <>
                  Publish
                  <Send size={15} />
                </>
              )}
            </button>
          </div>

          {/* Privacy Note */}
          <div className="flex shrink-0 items-start gap-2 border-t border-[#6746A0]/20 bg-[#21133B] px-4 py-3 sm:px-8">
            <ShieldCheck
              size={15}
              className="mt-0.5 shrink-0 text-[#A78BFA]"
            />

            <p className="text-[11px] leading-5 text-[#A78BFA]">
              <span className="font-semibold text-[#C4B5FD]">
                Your privacy matters.
              </span>{" "}
              Anonymous posts hide your public identity. Account
              information may still be processed for security and
              moderation.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
