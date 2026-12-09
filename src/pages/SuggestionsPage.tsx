import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';

export const SuggestionsPage: React.FC = () => {
  const {
    activeTrip,
    currentRole,
    currentMember,
    addPoll,
    togglePollVote,
    togglePollDownvote,
    togglePollStatus,
    deletePoll,
    addDiscussionComment,
    deleteDiscussionComment,
  } = useTroupe();

  const isAdmin = currentRole === 'admin';
  const polls = activeTrip.polls ?? [];

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedPollId, setExpandedPollId] = useState<string | null>(
    polls[0]?.id ?? null
  );
  const [commentText, setCommentText] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollDescription, setPollDescription] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [showPollForm, setShowPollForm] = useState(
    () => searchParams.get('compose') === '1'
  );

  useEffect(() => {
    if (searchParams.get('compose') === '1') {
      setShowPollForm(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handlePollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pollQuestion.trim()) return;
    addPoll({ question: pollQuestion, description: pollDescription });
    setPollQuestion('');
    setPollDescription('');
    setShowPollForm(false);
  };

  return (
    <AppShell backTo="/trip" pageTitle="Polls">
      <button
        type="button"
        onClick={() => setShowPollForm(true)}
        className="w-full inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.99] transition-colors"
      >
        <span className="material-symbols-outlined text-[18px]">add</span>
        <span className="text-label-lg">Add a poll</span>
      </button>

      {showPollForm && (
        <div
          onClick={() => setShowPollForm(false)}
          className="fixed inset-0 z-50 bg-surface/65 backdrop-blur-md flex items-center justify-center px-page-margin animate-backdrop-fade"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePollSubmit}
            className="w-full max-w-[398px] rounded-xl bg-surface-container-lowest border border-outline-variant p-xl shadow-xl flex flex-col gap-md animate-quick-add-pop"
          >
            <header className="flex items-center justify-between gap-sm">
              <h2 className="font-headline text-title-lg text-on-surface">Add a poll</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowPollForm(false)}
                className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>
            <input
              type="text"
              required
              autoFocus
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Poll question (e.g. Stay an extra night in Capri?)"
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
            <input
              type="text"
              value={pollDescription}
              onChange={(e) => setPollDescription(e.target.value)}
              placeholder="Details or context for voters"
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
            <div className="flex items-center gap-sm pt-xs">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
              >
                Post poll
              </button>
              <button
                type="button"
                onClick={() => setShowPollForm(false)}
                className="min-h-[44px] px-lg rounded-md bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <section className="flex flex-col gap-md">
        {polls.length === 0 ? (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              {isAdmin
                ? 'No polls yet. Tap "Add a poll" if you need the group to vote.'
                : 'No polls from the admin right now.'}
            </p>
          </div>
        ) : (
          polls.map((poll) => {
            const hasVoted = poll.votes.includes(currentMember.id);
            const downvotes = poll.downvotes ?? [];
            const hasDownvoted = downvotes.includes(currentMember.id);
            const isDeleting = confirmDeleteId === poll.id;
            const isExpanded = expandedPollId === poll.id;
            const pollComments = (activeTrip.comments ?? []).filter(
              (c) => c.suggestionId === poll.id
            );

            return (
              <article
                key={poll.id}
                onClick={() => {
                  if (!isDeleting) {
                    setExpandedPollId((prev) => (prev === poll.id ? null : poll.id));
                  }
                }}
                className={`relative rounded-lg bg-surface-container-lowest border p-lg overflow-hidden transition-colors cursor-pointer ${
                  isExpanded
                    ? 'border-primary/45 shadow-sm'
                    : 'border-outline-variant hover:border-primary/30'
                }`}
              >
                <div
                  className={`flex flex-col gap-md transition-all duration-surface-enter ${
                    isDeleting ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
                  }`}
                >
                  <header className="flex items-start justify-between gap-md">
                    <div className="flex flex-col gap-xs min-w-0">
                      <h3 className="font-body text-title-md text-on-surface">
                        {poll.question}
                      </h3>
                      {poll.description && (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {poll.description}
                        </p>
                      )}
                    </div>
                    <StatusChip
                      status={poll.status === 'open' ? 'pending' : 'confirmed'}
                      label={poll.status === 'open' ? 'Open' : 'Closed'}
                    />
                  </header>

                  {(() => {
                    const totalMembers = Math.max(1, activeTrip.members.length);
                    const yesPct = Math.min(
                      100,
                      Math.round((poll.votes.length / totalMembers) * 100)
                    );
                    return (
                      <div className="flex flex-col gap-xs">
                        <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant tabular-nums">
                          <span>
                            {poll.votes.length} of {activeTrip.members.length} voted yes
                          </span>
                          <span className="font-label text-primary">{yesPct}%</span>
                        </div>
                        <div className="w-full h-[6px] rounded-full bg-surface-container overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-surface-enter"
                            style={{ width: `${yesPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <footer
                    onClick={(e) => e.stopPropagation()}
                    className="flex flex-wrap items-center justify-between gap-sm pt-xs border-t border-outline-variant"
                  >
                    <div className="flex items-center gap-sm">
                      <Avatar
                        name={poll.createdByName}
                        role="admin"
                        avatarUrl={poll.createdByAvatar}
                        size="xs"
                      />
                      <span className="font-body text-body-sm text-on-surface-variant">
                        By {poll.createdByName}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPollId((prev) => (prev === poll.id ? null : poll.id))
                        }
                        className={`inline-flex items-center gap-[4px] min-h-[34px] px-sm py-xs rounded-full border font-label text-label-sm transition-colors ${
                          isExpanded
                            ? 'bg-primary-95 text-primary border-primary/40'
                            : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          chat_bubble
                        </span>
                        <span className="tabular-nums">{pollComments.length}</span>
                      </button>

                      {poll.status === 'open' && (
                        <>
                          <button
                            type="button"
                            aria-label="Thumbs up"
                            onClick={() => togglePollVote(poll.id)}
                            className={`inline-flex items-center gap-xs min-h-[36px] px-md py-xs rounded-full border font-label transition-colors ${
                              hasVoted
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-surface-container-lowest border-outline-variant text-primary hover:bg-surface-container-low'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              thumb_up
                            </span>
                            <span className="text-label-md tabular-nums">
                              {poll.votes.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label="Thumbs down"
                            onClick={() => togglePollDownvote(poll.id)}
                            className={`inline-flex items-center gap-xs min-h-[36px] px-md py-xs rounded-full border font-label transition-colors ${
                              hasDownvoted
                                ? 'bg-error text-on-error border-error'
                                : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-error-container/50 hover:text-error'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              thumb_down
                            </span>
                            <span className="text-label-md tabular-nums">
                              {downvotes.length}
                            </span>
                          </button>
                        </>
                      )}

                      {(isAdmin || poll.createdById === currentMember.id) && (
                        <>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => togglePollStatus(poll.id)}
                              className="min-h-[36px] px-md rounded-full bg-surface-container text-on-surface font-label text-label-sm hover:opacity-90"
                            >
                              {poll.status === 'open' ? 'Close' : 'Reopen'}
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Delete ${poll.question}`}
                            onClick={() => setConfirmDeleteId(poll.id)}
                            className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              delete
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </footer>

                  {isExpanded && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-sm border-t border-outline-variant flex flex-col gap-sm cursor-default"
                    >
                      <span className="font-label text-label-md text-on-surface">
                        Discussion ({pollComments.length})
                      </span>
                      {pollComments.length === 0 ? (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          No comments yet. Share your thoughts on this poll.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-xs max-h-[180px] overflow-y-auto">
                          {pollComments.map((cmt) => (
                            <div
                              key={cmt.id}
                              className="rounded-md bg-surface-container-low px-md py-sm flex items-start justify-between gap-sm"
                            >
                              <div className="flex items-start gap-sm min-w-0">
                                <Avatar
                                  name={cmt.authorName}
                                  role={cmt.authorRole}
                                  avatarUrl={cmt.authorAvatar}
                                  emoji={cmt.authorEmoji}
                                  size="xs"
                                />
                                <div className="flex flex-col gap-[1px] min-w-0">
                                  <span className="font-label text-label-sm text-on-surface">
                                    {cmt.authorName}
                                  </span>
                                  <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                                    {cmt.text}
                                  </p>
                                </div>
                              </div>
                              {(isAdmin || cmt.authorId === currentMember.id) && (
                                <button
                                  type="button"
                                  aria-label="Delete comment"
                                  onClick={() => deleteDiscussionComment(cmt.id)}
                                  className="text-on-surface-variant hover:text-error shrink-0"
                                >
                                  <span className="material-symbols-outlined text-[15px]">
                                    close
                                  </span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!commentText.trim()) return;
                          addDiscussionComment(commentText, poll.id);
                          setCommentText('');
                        }}
                        className="flex items-center gap-xs"
                      >
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Add a comment..."
                          className="flex-1 min-h-[38px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!commentText.trim()}
                          className="min-h-[38px] px-md rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container disabled:opacity-40"
                        >
                          Post
                        </button>
                      </form>
                    </div>
                  )}
                </div>
                <ConfirmDeleteOverlay
                  open={isDeleting}
                  subtitle={poll.question}
                  onConfirm={() => {
                    deletePoll(poll.id);
                    setConfirmDeleteId(null);
                  }}
                  onCancel={() => setConfirmDeleteId(null)}
                />
              </article>
            );
          })
        )}
      </section>
    </AppShell>
  );
};
