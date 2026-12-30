"use client";

import { useEffect, useRef, useState, type SetStateAction } from "react";
import type { Blog } from "@/lib/site-config";
import { blogDraftKey, blogRevision, draftFields, readBlogDraft, removeBlogDraft, sameDraftFields, sessionDraftStorage, storeBlogDraft, type DraftRecord } from "@/lib/blog-session-draft";

type Notice = "none" | "recovered" | "stale" | "local" | "unavailable";

export function useBlogSessionDraft(initialBlog: Blog, isNew: boolean, editorUserId: string | null, isEditing: boolean) {
  const [blog, setBlogState] = useState(initialBlog);
  const [notice, setNotice] = useState<Notice>("none");
  const [omittedMedia, setOmittedMedia] = useState(false);
  const current = useRef(initialBlog);
  const baseline = useRef(initialBlog);
  const revision = useRef(blogRevision(initialBlog, isNew));
  const openedKey = useRef<string | null>(null);
  const pending = useRef<DraftRecord | null>(null);
  const omittedRef = useRef(false);
  const mounted = useRef(true);
  const key = editorUserId && isEditing ? blogDraftKey(editorUserId, isNew ? null : initialBlog.slug) : null;

  function apply(next: Blog) {
    current.current = next;
    setBlogState(next);
  }

  function persist(next: Blog, activeKey = key, keepRecovered = false) {
    if (!activeKey || pending.current) return;
    const storage = sessionDraftStorage();
    if (sameDraftFields(next, baseline.current)) {
      removeBlogDraft(storage, activeKey);
      setNotice("none");
      omittedRef.current = false;
      setOmittedMedia(false);
      return;
    }
    const result = storeBlogDraft(storage, activeKey, revision.current, draftFields(next), omittedRef.current);
    omittedRef.current ||= result.omittedMedia;
    setOmittedMedia(omittedRef.current);
    setNotice(previous => result.stored ? (keepRecovered || previous === "recovered" ? "recovered" : "local") : "unavailable");
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!key || openedKey.current === key) return;
    openedKey.current = key;
    const { record, unavailable } = readBlogDraft(sessionDraftStorage(), key);
    if (unavailable) {
      // This effect deliberately synchronizes the editor with browser session storage.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNotice("unavailable");
      return;
    }
    if (!record) return;
    if (record.base !== revision.current) {
      pending.current = record;
      setNotice("stale");
      omittedRef.current = record.omittedMedia;
      setOmittedMedia(record.omittedMedia);
      return;
    }
    apply({ ...baseline.current, ...record.fields });
    omittedRef.current = record.omittedMedia;
    setOmittedMedia(record.omittedMedia);
    setNotice("recovered");
  }, [key]);

  function setBlog(action: SetStateAction<Blog>) {
    if (!mounted.current) return;
    const next = typeof action === "function" ? action(current.current) : action;
    apply(next);
    persist(next);
  }

  function discard() {
    if (!key) return;
    removeBlogDraft(sessionDraftStorage(), key);
    const wasStale = Boolean(pending.current);
    pending.current = null;
    omittedRef.current = false;
    if (wasStale) persist(current.current);
    else {
      apply(baseline.current);
      setNotice("none");
      setOmittedMedia(false);
    }
  }

  function restoreStale() {
    if (!key || !pending.current) return;
    const record = pending.current;
    pending.current = null;
    const next = { ...baseline.current, ...record.fields };
    omittedRef.current = record.omittedMedia;
    apply(next);
    persist(next, key, true);
  }

  // Preserve any edit that arrived during the request; the submitted revision
  // is cleared, and only truly newer edits are retained under the target slug.
  function markSaved(submitted: Blog, targetSlug: string) {
    if (!mounted.current) return;
    if (key) removeBlogDraft(sessionDraftStorage(), key);
    pending.current = null;
    omittedRef.current = false;
    baseline.current = { ...submitted, slug: targetSlug };
    revision.current = blogRevision(baseline.current, false);
    const next = { ...current.current, status: submitted.status, slug: targetSlug };
    apply(next);
    const targetKey = editorUserId ? blogDraftKey(editorUserId, targetSlug) : null;
    persist(next, targetKey);
  }

  function clearDeleted() {
    if (key) removeBlogDraft(sessionDraftStorage(), key);
  }

  return { blog, setBlog, notice, omittedMedia, discard, restoreStale, markSaved, clearDeleted };
}
