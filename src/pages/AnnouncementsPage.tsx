import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';

const REACTION_EMOJIS = ['❤️', '👍', '😂', '🔥', '✈️'];

export const AnnouncementsPage: React.FC = () => {
  const {
    activeTrip,
    currentMember,
    addReminder,
    toggleAnnouncementReaction,
    addAnnouncementComment,
  } = useTroupe();

  const announcements =
    activeTrip.announcements && activeTrip.announcements.length > 0
      ? activeTrip.announcements
      : activeTrip.announcement
        ? [activeTrip.announcement]
        : [];

  const [showModal, setShowModal] = useState(false);
  const [noteMessage, setNoteMessage] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(
    announcements[0]?.id ?? null
  );
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const handlePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteMessage.trim()) return;
    addReminder({
      title: `${currentMember.name.split(' ')[0]} says:`,
      message: noteMessage.trim(),
      dateLabel: 'Just now',
      type: 'travel',
      targetAudience: 'all',
    });
    setNoteMessage('');
    setShowModal(false);
  };

  return (
    <AppShell backTo="/trip" pageTitle="Announcements">
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="w-full inline-flex items-center justify-center gap-xs min-h-[46px] px-lg py-sm rounded-full bg-white text-[#2F4358] font-label font-semibold shadow-sm hover:bg-white/90 active:scale-[0.99] transition-all"
      >
        <span className="material-symbols-outlined text-[18px]">campaign</span>
        <span className="text-label-lg">Post Announcement</span>
      </button>

      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 bg-[#1B2B3B]/65 backdrop-blur-md flex items-center justify-center px-page-margin animate-backdrop-fade"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePost}
            className="w-full max-w-[398px] rounded-[32px] bg-[#2B3F54]/95 backdrop-blur-2xl border border-white/30 text-white p-xl shadow-xl flex flex-col gap-md animate-quick-add-pop"
          >
            <header className="flex items-center justify-between gap-sm">
              <h2 className="font-headline text-title-lg text-white">
                Post announcement
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowModal(false)}
                className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-white/75 hover:bg-white/15"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>
            <textarea
              rows={3}
              required
              autoFocus
              value={noteMessage}
              onChange={(e) => setNoteMessage(e.target.value)}
              placeholder='Say something to the group (e.g. "Bilisan Nyo!")'
              className="w-full px-md py-sm rounded-2xl bg-white/10 border border-white/25 text-white placeholder:text-white/50 text-body-md focus:border-white focus:ring-2 focus:ring-white/40 focus:outline-none"
            />
            <div className="flex items-center gap-sm">
              <button
                type="submit"
                disabled={!noteMessage.trim()}
                className="flex-1 min-h-[44px] rounded-full bg-white text-[#2F4358] font-label text-label-lg font-semibold hover:bg-white/90 disabled:opacity-40 transition-colors"
              >
                Post note
              </button>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[44px] px-lg rounded-full bg-white/15 border border-white/30 font-label text-label-lg text-white hover:bg-white/25 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <section className="flex flex-col gap-md">
        {announcements.length === 0 ? (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              No announcements yet. Tap &ldquo;Post Announcement&rdquo; to share a note with the group.
            </p>
          </div>
        ) : (
          announcements.map((ann, idx) => {
            const annKey = ann.id ?? `ann-${idx}`;
            const reactions = ann.reactions ?? {};
            const comments = ann.comments ?? [];
            const isExpanded = expandedId === annKey;
            const draft = commentDrafts[annKey] ?? '';

            return (
              <article
                key={annKey}
                className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md"
              >
                <div className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm">
                    <Avatar
                      name={ann.authorName}
                      role="member"
                      avatarUrl={ann.authorAvatar}
                      emoji={ann.authorEmoji}
                      size="sm"
                      showRoleBadge={false}
                    />
                    <div className="flex flex-col">
                      <span className="font-headline text-title-md text-on-surface">
                        {ann.authorName} says:
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        {ann.sentAt}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="font-headline text-headline-md text-on-surface text-pretty">
                  &ldquo;{ann.message}&rdquo;
                </p>

                {/* Emoji Reactions + Comments Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-sm pt-xs border-t border-outline-variant">
                  <div className="flex flex-wrap items-center gap-xs">
                    {REACTION_EMOJIS.map((emoji) => {
                      const users = reactions[emoji] ?? [];
                      const reacted = users.includes(currentMember.id);
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleAnnouncementReaction(emoji, ann.id)}
                          className={`inline-flex items-center gap-[4px] min-h-[30px] px-sm py-[2px] rounded-full border text-[12px] transition-colors ${
                            reacted
                              ? 'bg-primary-95 border-primary/40 text-primary-20 font-label'
                              : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:bg-surface-container'
                          }`}
                        >
                          <span>{emoji}</span>
                          {users.length > 0 && (
                            <span className="font-mono text-[11px] tabular-nums">
                              {users.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : annKey)}
                    className={`inline-flex items-center gap-[4px] min-h-[30px] px-sm py-[2px] rounded-full border font-label text-label-sm transition-colors ${
                      isExpanded
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:text-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">chat_bubble</span>
                    <span className="tabular-nums">{comments.length}</span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="rounded-md bg-surface-container-low border border-outline-variant/80 p-md flex flex-col gap-sm">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Comments ({comments.length})
                    </span>
                    {comments.length === 0 ? (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        No comments yet.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-xs max-h-[160px] overflow-y-auto">
                        {comments.map((cmt) => (
                          <div
                            key={cmt.id}
                            className="flex items-start gap-sm rounded-sm bg-surface-container-lowest border border-outline-variant/60 px-sm py-xs"
                          >
                            <Avatar
                              name={cmt.authorName}
                              role={cmt.authorRole}
                              avatarUrl={cmt.authorAvatar}
                              emoji={cmt.authorEmoji}
                              size="xs"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-xs">
                                <span className="font-label text-label-sm text-on-surface">
                                  {cmt.authorName}
                                </span>
                                <span className="font-mono text-[10px] text-on-surface-variant">
                                  {cmt.createdAt}
                                </span>
                              </div>
                              <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                                {cmt.text}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!draft.trim()) return;
                        addAnnouncementComment(draft, ann.id);
                        setCommentDrafts((prev) => ({ ...prev, [annKey]: '' }));
                      }}
                      className="flex items-center gap-xs"
                    >
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [annKey]: e.target.value }))
                        }
                        placeholder="Add a comment..."
                        className="flex-1 min-h-[36px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!draft.trim()}
                        className="min-h-[36px] px-md rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container disabled:opacity-40"
                      >
                        Post
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </AppShell>
  );
};
