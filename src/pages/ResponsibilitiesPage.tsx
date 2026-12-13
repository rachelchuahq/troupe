import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';
import { formatShortDate, openDatePicker, toIsoDateString } from '../lib/dateUtils';

import type { ResponsibilityTask } from '../types/troupe';

function taskDueToIso(label?: string, fallbackYear = new Date().getFullYear()): string {
  if (!label) return '';
  const parsed = new Date(`${label} ${fallbackYear}`);
  if (!Number.isNaN(parsed.getTime())) {
    return toIsoDateString(parsed);
  }
  return '';
}

function isoToTaskDue(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return '';
  return formatShortDate(new Date(y, m - 1, d));
}

export const ResponsibilitiesPage: React.FC = () => {
  const {
    activeTrip,
    currentRole,
    currentMember,
    cycleTaskStatus,
    addTask,
    updateTask,
    addTaskComment,
    deleteTask,
  } = useTroupe();
  const isAdmin = currentRole === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openCommentTaskId, setOpenCommentTaskId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState(activeTrip.members[0]?.id ?? 'maya');
  const [dueDateIso, setDueDateIso] = useState('');

  const resetForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setDescription('');
    setAssigneeId(activeTrip.members[0]?.id ?? currentMember.id);
    setDueDateIso('');
    setShowForm(false);
  };

  const openCreateForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setDescription('');
    setAssigneeId(activeTrip.members[0]?.id ?? currentMember.id);
    setDueDateIso('');
    setShowForm((v) => !v);
  };

  const openEditForm = (task: ResponsibilityTask) => {
    setEditingTaskId(task.id);
    setTitle(task.title);
    setDescription(task.description);
    setAssigneeId(task.assigneeId);
    const tripYear = Number(activeTrip.startDate?.split('-')[0]) || new Date().getFullYear();
    setDueDateIso(taskDueToIso(task.dueDate, tripYear));
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const formattedDue = isoToTaskDue(dueDateIso);
    const assignee =
      activeTrip.members.find((m) => m.id === assigneeId) ?? activeTrip.members[0];
    if (editingTaskId) {
      updateTask(editingTaskId, {
        title: title.trim(),
        description: description.trim() || 'Shared trip task',
        assigneeId: assignee.id,
        assigneeName: assignee.name,
        assigneeAvatar: assignee.avatarUrl,
        dueDate: formattedDue,
      });
    } else {
      addTask({
        title: title.trim(),
        description: description.trim() || 'Shared trip task',
        assigneeId: assignee.id,
        assigneeName: assignee.name,
        assigneeAvatar: assignee.avatarUrl,
        dueDate: formattedDue,
        status: 'todo',
        category: 'booking',
      });
    }
    resetForm();
  };

  const myTasks = activeTrip.responsibilities.filter(
    (t) => t.assigneeId === currentMember.id
  );
  const otherTasks = activeTrip.responsibilities.filter(
    (t) => t.assigneeId !== currentMember.id
  );

  return (
    <AppShell backTo="/trip" pageTitle="My Tasks">
      <button
        type="button"
        onClick={openCreateForm}
        className="w-full inline-flex items-center justify-center gap-xs min-h-[46px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.99] transition-colors"
      >
        <span className="material-symbols-outlined text-[18px]">add</span>
        <span className="text-label-lg">Add task</span>
      </button>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Details or checklist notes"
            className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
          />
          <div className="grid grid-cols-2 gap-sm items-end">
            <div className="flex flex-col gap-xs">
              <label htmlFor="task-assignee" className="font-label text-label-sm text-on-surface-variant">
                Assignee
              </label>
              <select
                id="task-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
              >
                {activeTrip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-xs">
              <label htmlFor="task-due-date" className="font-label text-label-sm text-on-surface-variant">
                Due Date
              </label>
              <input
                id="task-due-date"
                type="date"
                value={dueDateIso}
                onClick={openDatePicker}
                onChange={(e) => setDueDateIso(e.target.value)}
                className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm cursor-pointer"
              />
            </div>
          </div>
          <div className="flex items-center gap-sm">
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
            >
              {editingTaskId ? 'Save changes' : 'Assign task'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[44px] px-lg rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {(() => {
        const renderTaskCard = (task: ResponsibilityTask) => {
          const member = activeTrip.members.find((m) => m.id === task.assigneeId);
          const isDeleting = confirmDeleteId === task.id;
          const comments = task.comments ?? [];
          const commentsOpen = openCommentTaskId === task.id;
          return (
            <article
              key={task.id}
              onClick={() => {
                if (!isDeleting) cycleTaskStatus(task.id);
              }}
              className={`relative rounded-lg bg-surface-container-lowest border border-outline-variant p-lg overflow-hidden transition-colors ${
                isDeleting ? 'cursor-default' : 'cursor-pointer hover:bg-surface-container-low'
              }`}
            >
              <div
                className={`flex flex-col gap-md transition-all duration-surface-enter ${
                  isDeleting ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
                }`}
              >
                <header className="flex items-start justify-between gap-md">
                  <div className="flex flex-col gap-xs min-w-0">
                    <h3
                      className={`font-body text-title-md ${
                        task.status === 'done'
                          ? 'line-through text-on-surface-variant'
                          : 'text-on-surface'
                      }`}
                    >
                      {task.title}
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {task.description}
                    </p>
                  </div>
                  <StatusChip status={task.status} />
                </header>

                <footer className="flex flex-wrap items-center justify-between gap-sm pt-xs border-t border-outline-variant">
                  <div className="flex items-center gap-sm">
                    <Avatar
                      name={task.assigneeName}
                      role={member?.role ?? 'member'}
                      avatarUrl={task.assigneeAvatar}
                      size="xs"
                    />
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {task.assigneeName}
                    </span>
                  </div>
                  <div className="flex items-center gap-xs">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums mr-xs">
                      {task.dueDate ? `Due ${task.dueDate}` : 'No due date'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenCommentTaskId(commentsOpen ? null : task.id);
                        setCommentDraft('');
                      }}
                      className={`inline-flex items-center gap-[4px] min-h-[30px] px-sm py-[2px] rounded-full border font-label text-[11px] transition-colors ${
                        commentsOpen
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">chat_bubble</span>
                      <span className="tabular-nums">{comments.length}</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        aria-label={`Edit ${task.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditForm(task);
                        }}
                        className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(task.id);
                      }}
                      className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </div>
                </footer>

                {/* Clickable Comments / Details Section */}
                {commentsOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="rounded-md bg-surface-container-low border border-outline-variant/80 p-md flex flex-col gap-sm cursor-default"
                  >
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Comments ({comments.length})
                    </span>
                    {comments.length === 0 ? (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        No details added yet. Leave a note or instruction below.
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
                              role="member"
                              avatarUrl={cmt.authorAvatar}
                              size="xs"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-xs">
                                <span className="font-label text-label-sm text-on-surface">
                                  {cmt.authorName}
                                </span>
                                <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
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
                        if (!commentDraft.trim()) return;
                        addTaskComment(task.id, commentDraft);
                        setCommentDraft('');
                      }}
                      className="flex items-center gap-xs"
                    >
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Add details or instructions..."
                        className="flex-1 min-h-[38px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!commentDraft.trim()}
                        className="min-h-[38px] px-md rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container disabled:opacity-40 transition-colors"
                      >
                        Post
                      </button>
                    </form>
                  </div>
                )}
              </div>
              <ConfirmDeleteOverlay
                open={isDeleting}
                subtitle={task.title}
                onConfirm={() => {
                  deleteTask(task.id);
                  setConfirmDeleteId(null);
                }}
                onCancel={() => setConfirmDeleteId(null)}
              />
            </article>
          );
        };

        if (activeTrip.responsibilities.length === 0) {
          return (
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
              <p className="font-body text-body-md text-on-surface-variant">
                No checklist items yet. Tap &ldquo;Add task&rdquo; to assign one.
              </p>
            </div>
          );
        }

        if (!isAdmin) {
          return (
            <>
              <section className="flex flex-col gap-md">
                <div className="flex items-center justify-between gap-md">
                  <h2 className="font-headline text-title-lg text-on-surface">My Tasks:</h2>
                  <span className="font-label text-label-md text-primary tabular-nums">
                    {myTasks.length} assigned
                  </span>
                </div>
                {myTasks.length === 0 ? (
                  <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-md text-center">
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No tasks assigned to you yet.
                    </p>
                  </div>
                ) : (
                  myTasks.map(renderTaskCard)
                )}
              </section>

              {otherTasks.length > 0 && (
                <section className="flex flex-col gap-md">
                  <div className="flex items-center justify-between gap-md">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Other travelers&apos; tasks
                    </h2>
                    <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                      {otherTasks.length}
                    </span>
                  </div>
                  {otherTasks.map(renderTaskCard)}
                </section>
              )}
            </>
          );
        }

        return (
          <section className="flex flex-col gap-md">
            {activeTrip.responsibilities.map(renderTaskCard)}
          </section>
        );
      })()}
    </AppShell>
  );
};
