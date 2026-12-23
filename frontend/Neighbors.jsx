import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  Building2,
  Flag,
  MessageSquare,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { api } from "./common";
import "./neighbors.css";

const MAX_CHARS = 600;
const POLL_MS = 10000;
const BOTTOM_THRESHOLD = 48;

const charCount = (text) => Array.from(text || "").length;

function formatSent(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  const sameDay =
    sameYear && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  if (sameDay) return time;
  const day = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return `${day} · ${time}`;
}

export default function Neighbors({ user, config }) {
  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");
  const [roomId, setRoomId] = useState(null);

  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState("");

  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [busyPosts, setBusyPosts] = useState(() => new Set());
  const [hasNewBelow, setHasNewBelow] = useState(false);

  const activeRoomRef = useRef(null);
  const roomsReqRef = useRef(0);
  const postsReqRef = useRef(0);
  const submittingRef = useRef(false);
  const busyPostsRef = useRef(new Set());
  const streamRef = useRef(null);
  const stickBottomRef = useRef(true);
  const forceScrollRef = useRef(true);
  const lastPostIdRef = useRef(null);

  const loadRooms = useCallback(async () => {
    const reqId = ++roomsReqRef.current;
    setRoomsLoading(true);
    setRoomsError("");
    try {
      const res = await api("neighbors");
      if (reqId !== roomsReqRef.current) return;
      const list = Array.isArray(res?.rooms) ? res.rooms : [];
      setRooms(list);
      setRoomId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev;
        return list.length ? list[0].id : null;
      });
    } catch (err) {
      if (reqId !== roomsReqRef.current) return;
      setRooms([]);
      setRoomId(null);
      setRoomsError(err?.message || "Could not load building chat rooms.");
    } finally {
      if (reqId === roomsReqRef.current) setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    activeRoomRef.current = null;
    postsReqRef.current += 1;
    setPosts([]);
    setPostsError("");
    setActionError("");
    setConfirmRemoveId(null);
    setDraft("");
    loadRooms();
  }, [user, loadRooms]);

  const fetchPosts = useCallback(async (targetRoomId, { silent = false } = {}) => {
    if (!targetRoomId) return;
    const reqId = ++postsReqRef.current;
    if (!silent) {
      setPostsLoading(true);
      setPostsError("");
    }
    try {
      const res = await api("neighbors?room=" + encodeURIComponent(targetRoomId));
      if (reqId !== postsReqRef.current || activeRoomRef.current !== targetRoomId) {
        return;
      }
      const next = Array.isArray(res?.posts) ? res.posts : [];
      setPosts(next);
      setPostsError("");
    } catch (err) {
      if (reqId !== postsReqRef.current || activeRoomRef.current !== targetRoomId) {
        return;
      }
      setPosts([]);
      setPostsError(err?.message || "Could not load messages.");
    } finally {
      if (reqId === postsReqRef.current && activeRoomRef.current === targetRoomId) {
        setPostsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    activeRoomRef.current = roomId;
    postsReqRef.current += 1;
    lastPostIdRef.current = null;
    stickBottomRef.current = true;
    forceScrollRef.current = true;
    setPosts([]);
    setPostsError("");
    setActionError("");
    setConfirmRemoveId(null);
    setHasNewBelow(false);

    if (!roomId) return;

    fetchPosts(roomId, { silent: false });

    let timer = null;
    const startPoll = () => {
      if (timer || document.visibilityState !== "visible") return;
      timer = window.setInterval(() => {
        if (document.visibilityState === "visible" && activeRoomRef.current === roomId) {
          fetchPosts(roomId, { silent: true });
        }
      }, POLL_MS);
    };
    const stopPoll = () => {
      if (!timer) return;
      window.clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (activeRoomRef.current === roomId) {
          fetchPosts(roomId, { silent: true });
        }
        startPoll();
      } else {
        stopPoll();
      }
    };

    if (document.visibilityState === "visible") startPoll();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopPoll();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [roomId, fetchPosts]);

  useLayoutEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    const newestId = posts.length ? posts[posts.length - 1].id : null;
    const prevId = lastPostIdRef.current;
    lastPostIdRef.current = newestId;

    if (forceScrollRef.current || stickBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      forceScrollRef.current = false;
      stickBottomRef.current = true;
      setHasNewBelow(false);
    } else if (newestId && newestId !== prevId) {
      setHasNewBelow(true);
    }
  }, [posts]);

  const handleStreamScroll = () => {
    const el = streamRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_THRESHOLD;
    stickBottomRef.current = atBottom;
    if (atBottom && hasNewBelow) setHasNewBelow(false);
  };

  const scrollToLatest = () => {
    const el = streamRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    stickBottomRef.current = true;
    setHasNewBelow(false);
  };

  const activeRoom = rooms.find((r) => r.id === roomId) || null;
  const count = charCount(draft);
  const trimmed = draft.trim();
  const overLimit = count > MAX_CHARS;
  const canPost = Boolean(activeRoom && !postsError && !postsLoading && trimmed.length > 0 && !overLimit && !submitting);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!canPost || submittingRef.current) return;
    const body = draft.trim();
    if (!body || charCount(draft) > MAX_CHARS || charCount(body) > MAX_CHARS) return;

    submittingRef.current = true;
    setSubmitting(true);
    setActionError("");
    const targetRoom = activeRoom.id;
    try {
      const res = await api("neighbors", {
        room: targetRoom,
        action: "post",
        body,
      });
      if (res?.ok) {
        setDraft("");
        forceScrollRef.current = true;
        if (activeRoomRef.current === targetRoom) {
          await fetchPosts(targetRoom, { silent: true });
        }
      }
    } catch (err) {
      setActionError(err?.message || "Could not send message.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const runPostAction = async (action, postId) => {
    if (!activeRoom || !postId || busyPostsRef.current.has(postId)) return;
    busyPostsRef.current.add(postId);
    setBusyPosts(new Set(busyPostsRef.current));
    setActionError("");
    const targetRoom = activeRoom.id;
    try {
      const res = await api("neighbors", {
        room: targetRoom,
        action,
        post: postId,
      });
      if (res?.ok) {
        if (action === "remove") setConfirmRemoveId(null);
        if (activeRoomRef.current === targetRoom) {
          await fetchPosts(targetRoom, { silent: true });
        }
      }
    } catch (err) {
      setActionError(
        err?.message ||
          (action === "remove" ? "Could not remove message." : "Could not report message."),
      );
    } finally {
      busyPostsRef.current.delete(postId);
      setBusyPosts(new Set(busyPostsRef.current));
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canPost) handleSubmit();
    }
  };

  const demoBanner = config?.demo ? (
    <div className="nbBanner" role="note">
      <AlertTriangle aria-hidden="true" />
      <span>
        <b>Shared demo account:</b> Anyone can use this account. Use fictional messages only.
      </span>
    </div>
  ) : null;

  if (roomsLoading) {
    return (
      <div className="nbWrap">
        {demoBanner}
        <section className="panel nbEmpty" aria-busy="true">
          <p>Loading building chat…</p>
        </section>
      </div>
    );
  }

  if (roomsError) {
    return (
      <div className="nbWrap">
        {demoBanner}
        <section className="panel nbEmpty" role="alert">
          <h2>Building chat unavailable</h2>
          <p>{roomsError}</p>
          <button type="button" className="secondary" onClick={loadRooms}>
            Try again
          </button>
        </section>
      </div>
    );
  }

  if (!rooms.length || !activeRoom) {
    return (
      <div className="nbWrap">
        {demoBanner}
        <section className="panel nbEmpty">
          <div className="nbEmptyIcon" aria-hidden="true">
            <Building2 size={20} />
          </div>
          <h2>No current building chat</h2>
          <p>
            Neighbors connects current residents of the same building using a random building
            alias. Your building chat will appear here once you have an active lease.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="nbWrap">
      {demoBanner}

      {rooms.length > 1 && (
        <div className="nbRooms" role="tablist" aria-label="Buildings">
          {rooms.map((r) => {
            const selected = r.id === activeRoom.id;
            return (
              <button
                key={r.id}
                type="button"
                role="tab"
                disabled={submitting}
                aria-selected={selected}
                className={selected ? "nbRoomTab active" : "nbRoomTab"}
                onClick={() => {
                  if (r.id !== roomId) {
                    activeRoomRef.current = r.id;
                    setPosts([]);
                    setDraft("");
                    setRoomId(r.id);
                  }
                }}
              >
                <Building2 aria-hidden="true" />
                <span>{r.building}</span>
              </button>
            );
          })}
        </div>
      )}

      <section className="panel nbShell" aria-label={`${activeRoom.building} chat`}>
        <div className="nbHead">
          <div className="nbHeadTitle">
            <Building2 aria-hidden="true" />
            <h2>{activeRoom.building}</h2>
          </div>
          <span className="nbAlias">
            Posting as <b>{activeRoom.alias}</b>
          </span>
        </div>

        <div className="nbPrivacy">
          <ShieldCheck aria-hidden="true" />
          <span>
            Only current residents can join. Glen can link aliases to accounts for moderation. Keep names and unit numbers out of posts.
          </span>
        </div>

        {(postsError || actionError) && (
          <div className="nbAlert" role="alert">
            <span>{actionError || postsError}</span>
            <button
              type="button"
              onClick={() => {
                setActionError("");
                fetchPosts(activeRoom.id, { silent: posts.length > 0 });
              }}
            >
              Retry
            </button>
          </div>
        )}

        <div className="nbStreamWrap">
          <div
            ref={streamRef}
            className="nbStream"
            onScroll={handleStreamScroll}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {postsError ? null : postsLoading && !posts.length ? (
              <div className="nbStreamState">
                <p>Loading messages…</p>
              </div>
            ) : !posts.length ? (
              <div className="nbStreamState">
                <MessageSquare aria-hidden="true" />
                <b>No messages yet</b>
                <p>
                  Start the conversation for {activeRoom.building} as{" "}
                  <b>{activeRoom.alias}</b>.
                </p>
              </div>
            ) : (
              posts.map((post) => {
                const isBusy = busyPosts.has(post.id);
                const confirming = confirmRemoveId === post.id;
                return (
                  <div
                    key={post.id}
                    className={post.mine ? "nbPost mine" : "nbPost"}
                  >
                    <div className="nbPostHead">
                      <span className="nbPostMeta">
                        <span className="nbPostAlias">{post.alias}</span>
                        {post.mine && <span className="nbYou">You</span>}
                        {post.sent && (
                          <time className="nbPostTime" dateTime={post.sent}>
                            {formatSent(post.sent)}
                          </time>
                        )}
                      </span>

                      <span className="nbPostActions">
                        {post.mine ? (
                          confirming ? (
                            <>
                              <button
                                type="button"
                                className="nbActionBtn nbDanger"
                                disabled={isBusy}
                                onClick={() => runPostAction("remove", post.id)}
                              >
                                {isBusy ? "Removing…" : "Confirm remove"}
                              </button>
                              <button
                                type="button"
                                className="nbActionBtn"
                                disabled={isBusy}
                                onClick={() => setConfirmRemoveId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="nbActionBtn"
                              disabled={isBusy}
                              onClick={() => setConfirmRemoveId(post.id)}
                            >
                              <Trash2 aria-hidden="true" />
                              Remove
                            </button>
                          )
                        ) : post.reported ? (
                          <span className="nbReported">
                            <Flag aria-hidden="true" />
                            Reported
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="nbActionBtn"
                            disabled={isBusy}
                            onClick={() => runPostAction("report", post.id)}
                          >
                            <Flag aria-hidden="true" />
                            {isBusy ? "Reporting…" : "Report"}
                          </button>
                        )}
                      </span>
                    </div>
                    <p className="nbPostBody">{post.body}</p>
                  </div>
                );
              })
            )}
          </div>

          {hasNewBelow && (
            <button type="button" className="nbJump" onClick={scrollToLatest}>
              <ArrowDown aria-hidden="true" />
              New messages
            </button>
          )}
        </div>

        <form className="nbComposer" onSubmit={handleSubmit}>
          <textarea
            aria-label={`Message ${activeRoom.building} as ${activeRoom.alias}`}
            placeholder={`Message ${activeRoom.building}…`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            disabled={submitting}
          />
          <div className="nbComposerBar">
            <span className="nbHint">
              Enter to post · Shift+Enter for a new line
            </span>
            <span className="nbComposerRight">
              <span
                className={
                  overLimit
                    ? "nbCount over"
                    : count >= MAX_CHARS - 60
                      ? "nbCount nbWarn"
                      : "nbCount"
                }
                aria-live="polite"
              >
                {count} / {MAX_CHARS}
              </span>
              <button
                type="submit"
                className="primary nbSend"
                disabled={!canPost}
              >
                <Send aria-hidden="true" />
                {submitting ? "Posting…" : "Post"}
              </button>
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}
