import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { useTroupe } from '../context/TroupeContext';
import type { ReminderItem } from '../types/troupe';

export const RemindersPage: React.FC = () => {
  const {
    activeTrip,
    currentRole,
    currentMember,
    addReminder,
    toggleReminderRead,
    deleteReminder,
    clearReminders,
  } = useTroupe();
  const [searchParams] = useSearchParams();
  const [showForm, setShowForm] = useState(() => searchParams.get('compose') === '1');

  useEffect(() => {
    if (searchParams.get('compose') === '1') {
      setShowForm(true);
    }
  }, [searchParams]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [dateLabel, setDateLabel] = useState('Just now');
  const [type, setType] = useState<ReminderItem['type']>('travel');

  const isAdmin = currentRole === 'admin';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    addReminder({
      title: `${currentMember.name.split(' ')[0]} says:`,
      message: message.trim(),
      dateLabel,
      type,
      targetAudience: type === 'payment' ? 'unpaid' : 'all',
    });
    setMessage('');
    setShowForm(false);
  };

  return (
    <AppShell backTo="/trip" pageTitle="Reminders">
      {activeTrip.reminders.length > 0 && (
        <div className="flex items-center justify-between gap-md">
          <span className="font-label text-label-md text-on-surface-variant tabular-nums">
            {activeTrip.reminders.length}{' '}
            {activeTrip.reminders.length === 1 ? 'reminder' : 'reminders'}
          </span>
          <button
            type="button"
            onClick={clearReminders}
            className="inline-flex items-center gap-xs min-h-[36px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-md hover:bg-error-container/50 hover:text-error hover:border-error/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              clear_all
            </span>
            <span>Clear</span>
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md"
        >
          <div className="flex flex-col gap-xs">
            <label htmlFor="ann-msg" className="font-label text-label-md text-on-surface">
              Group announcement <span className="text-error">*</span>
            </label>
            <textarea
              id="ann-msg"
              rows={2}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder='Say something to the group (e.g. "Bilisan Nyo!")'
              className="w-full px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-sm">
            <input
              type="text"
              value={dateLabel}
              onChange={(e) => setDateLabel(e.target.value)}
              className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ReminderItem['type'])}
              className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
            >
              <option value="travel">Travel</option>
              <option value="payment">Payment</option>
              <option value="task">Task</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors"
          >
            Post to Trip Summary
          </button>
        </form>
      )}

      <section className="flex flex-col gap-md">
        {activeTrip.reminders.length === 0 ? (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              No reminders right now.
            </p>
          </div>
        ) : (
        activeTrip.reminders.map((rem) => {
          const isHighlight = !rem.isRead;
          const isDeleting = confirmDeleteId === rem.id;
          return (
            <article
              key={rem.id}
              onClick={() => {
                if (!isDeleting) toggleReminderRead(rem.id);
              }}
              className={`relative rounded-lg p-lg overflow-hidden transition-colors ${
                isDeleting ? 'cursor-default' : 'cursor-pointer'
              } ${
                isHighlight
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'bg-surface-container-lowest border border-outline-variant text-on-surface'
              }`}
            >
              <div
                className={`flex items-start gap-md transition-all duration-surface-enter ${
                  isDeleting ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
                }`}
              >
              <span
                className={`inline-flex items-center justify-center w-[40px] h-[40px] rounded-full shrink-0 ${
                  isHighlight
                    ? 'bg-secondary text-on-secondary'
                    : 'bg-surface-container text-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[20px] icon-filled">
                  {rem.type === 'payment'
                    ? 'alarm'
                    : rem.type === 'task'
                      ? 'checklist'
                      : 'notifications_active'}
                </span>
              </span>
              <div className="flex flex-col gap-xs flex-1">
                <div className="flex items-center justify-between gap-sm">
                  <h3 className="font-body text-title-md">{rem.title}</h3>
                  <div className="flex items-center gap-xs shrink-0">
                    {!rem.isRead && (
                      <span className="w-[8px] h-[8px] rounded-full bg-secondary shrink-0" />
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        aria-label={`Delete ${rem.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(rem.id);
                        }}
                        className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full opacity-75 hover:opacity-100 hover:bg-error-container/60 hover:text-error transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    )}
                  </div>
                </div>
                <p className="font-body text-body-sm text-pretty opacity-90">{rem.message}</p>
                <span className="font-mono text-mono-sm opacity-75 tabular-nums">
                  {rem.dateLabel}
                </span>
              </div>
              </div>
              <ConfirmDeleteOverlay
                open={isDeleting}
                subtitle={rem.title}
                onConfirm={() => {
                  deleteReminder(rem.id);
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
