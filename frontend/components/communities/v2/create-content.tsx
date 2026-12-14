"use client";

import { toast } from "sonner";

import { useRef, useState } from "react";
import Link from "next/link";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { canPublish, communityError, createCommunityPostV2, isCommunityModerator } from "@/lib/api/communities-v2";
import type { CommunityDetailV2, CommunityKind } from "@/lib/api/communities-v2";
import { ApiError } from "@/lib/api/errors";
import { useCommunity } from "./community-detail";
import { button, ConfirmAction, Feedback, input, Loading, panel, primary, safeUrl } from "./shared";

export default function CreateCommunityContent({ slug, kind }: { slug: string; kind: CommunityKind }) {
  const community = useCommunity(slug);
  const back = `/communities/${slug}`;
  return <main className="mx-auto max-w-3xl space-y-5 pb-12 text-foreground">
    <Link className="text-sm text-muted hover:text-purple-500" href={back}>← Back to community</Link>
    <h1 className="text-2xl font-bold">Create {kind === "article" ? "an article" : "a post"}</h1>
    <nav className="flex gap-2" aria-label="Content type">
      <Link className={kind === "post" ? primary : button} aria-current={kind === "post" ? "page" : undefined} href={`${back}/create?kind=post`}>Post</Link>
      <Link className={kind === "article" ? primary : button} aria-current={kind === "article" ? "page" : undefined} href={`${back}/create?kind=article`}>Article</Link>
    </nav>
    {community.error && <Feedback error={community.error} retry={community.refresh} />}
    {!community.data && !community.error && <Loading />}
    {community.data && (community.data.viewer_role === undefined ?
      <Feedback error="Publishing is currently unavailable." /> :
      canPublish(community.data) ?
        <ContentForm key={`${slug}:${kind}`} community={community.data} kind={kind} /> :
        <p className={panel}>{community.data.viewer_is_suspended ? "Posting is unavailable while your membership is suspended." : "Join this community to publish."}</p>)}
  </main>;
}

function ContentForm({ community, kind }: { community: CommunityDetailV2; kind: CommunityKind }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [media, setMedia] = useState<File | null>(null);
  const [anonymous, setAnonymous] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const upload = useRef<HTMLInputElement>(null);
  const article = kind === "article";
  const staff = isCommunityModerator(community.viewer_role);
  return <form className={`${panel} space-y-4`} onSubmit={async event => {
    event.preventDefault();
    if (lock.current || !content.trim() || (article && !title.trim())) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await createCommunityPostV2(community.slug, {
        ...(article ? { kind, title: title.trim() } : { kind }), content: content.trim(), media,
        is_anonymous: !staff && !media && anonymous,
      });
      if (!response.id || response.kind !== kind || (response.status !== "approved" && response.status !== "pending")) {
        setError("The server returned an unexpected submission result. Check the community before trying again.");
        return;
      }
      const message = response.status === "pending"
        ? article ? "Your article is under review." : "Your post is under review. Moderators will approve it shortly."
        : article ? "Article published." : "Post published.";
      toast.success(message);
      setSuccess(message);
    } catch (error) { setError(communityError(error, "Publishing is currently unavailable.")); }
    finally { lock.current = false; setBusy(false); }
  }}>
    {success ? <><p role="status" className="rounded-xl bg-purple-500/10 p-4 font-medium">{success}</p><Link className={button} href={`/communities/${community.slug}`}>Return to community</Link></> : <fieldset className="space-y-4" disabled={busy}>
      {article ? <>
        <label className="block text-sm font-semibold">Title<input className={`${input} mt-2`} maxLength={300} required value={title} onChange={event => setTitle(event.target.value)} /></label>
        {title.trim().length > 200 && <p className="text-sm text-amber-600 dark:text-amber-400">The current server may reject titles over 200 characters.</p>}
        <ArticleEditor onChange={setContent} />
        {content.length > 5000 && <p className="text-sm text-amber-600 dark:text-amber-400">The current server may reject articles over 5,000 characters including formatting.</p>}
      </> : <label className="block text-sm font-semibold">Post content
        <textarea className={`${input} mt-2`} rows={7} required maxLength={2000} value={content} onChange={event => setContent(event.target.value)} />
        <span className="block text-right text-xs text-muted">{content.length.toLocaleString()}/2,000</span>
      </label>}
      <label className="block text-sm font-semibold">{article ? "Cover image" : "Image or video"} <span className="font-normal text-muted">(optional)</span>
        <input ref={upload} className={`${input} mt-2`} type="file" accept={article ? "image/*" : "image/*,video/*"} onChange={event => {
          const file = event.target.files?.[0];
          if (!file) { setMedia(null); return; }
          if ((!file.type.startsWith("image/") && (article || !file.type.startsWith("video/"))) || file.size > 50 * 1024 * 1024) {
            setMedia(null);
            event.target.value = "";
            setError(article ? "Choose an image up to 50 MB." : "Choose an image or video up to 50 MB.");
            return;
          }
          setMedia(file);
          setError("");
        }} />
      </label>
      {media && <button className={button} type="button" onClick={() => { setMedia(null); if (upload.current) upload.current.value = ""; }}>Remove attachment</button>}
      {!staff && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-purple-600" disabled={Boolean(media)} checked={!media && anonymous} onChange={event => setAnonymous(event.target.checked)} /> Publish anonymously</label>}
      {!staff && media && <p className="text-sm text-muted">Attaching media makes your identity public.</p>}
      {error && <Feedback error={error} />}
      <button className={primary} disabled={!content.trim() || (article && !title.trim())}>{busy ? "Sending…" : staff ? `Publish ${kind}` : "Submit for review"}</button>
    </fieldset>}
  </form>;
}

function ArticleEditor({ onChange }: { onChange: (html: string) => void }) {
  const [link, setLink] = useState(false);
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false } })],
    immediatelyRender: false,
    editorProps: { attributes: { class: "min-h-52 p-4 outline-none [&_a]:underline [&_h2]:text-xl [&_li]:ml-5 [&_ul]:list-disc", "aria-label": "Article content", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onChange(editor.getText().trim() ? editor.getHTML() : ""),
  });
  const active = useEditorState({
    editor, selector: ({ editor }) => ({
      bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), heading: editor?.isActive("heading", { level: 2 }),
      bullets: editor?.isActive("bulletList"), link: editor?.isActive("link"),
    }),
  });
  if (!editor) return <Loading />;
  const tools = [
    { label: "Bold", active: active?.bold, run: () => editor.chain().focus().toggleBold().run() },
    { label: "Italic", active: active?.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { label: "Heading", active: active?.heading, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "Bullet list", active: active?.bullets, run: () => editor.chain().focus().toggleBulletList().run() },
    { label: "Link", active: active?.link, run: () => setLink(true) },
  ];
  return <div className="rounded-xl border border-theme focus-within:border-purple-500">
    <div role="group" aria-label="Article formatting" className="flex flex-wrap gap-2 border-b border-theme p-2">
      {tools.map(tool => <button key={tool.label} type="button" className={tool.active ? primary : button} aria-pressed={Boolean(tool.active)} onClick={tool.run}>{tool.label}</button>)}
      {active?.link && <button type="button" className={button} onClick={() => editor.chain().focus().unsetLink().run()}>Remove link</button>}
    </div>
    <EditorContent editor={editor} />
    {link && <ConfirmAction title="Add link" description="Enter an HTTP or HTTPS URL for the selected text." reason reasonLabel="URL" close={() => setLink(false)} run={async value => {
      const href = safeUrl(value);
      if (!href) throw new ApiError({ status: 400, message: "Enter a valid HTTP or HTTPS URL." });
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }} />}
  </div>;
}
