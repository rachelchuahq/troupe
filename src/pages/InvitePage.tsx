import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';

export const InvitePage: React.FC = () => {
  const { activeTrip, currentRole, currentMember, removeMember, showToast } = useTroupe();
  const isAdmin = currentRole === 'admin' || currentMember.role === 'admin';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [lastInvite, setLastInvite] = useState<{
    name: string;
    email: string;
    mailtoUrl: string;
    gmailUrl: string;
    message: string;
  } | null>(null);

  const shareLink = `${window.location.origin}/auth?invite=${activeTrip.inviteCode}`;

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${label}`);
    } catch {
      showToast(`${label}: ${text}`);
    }
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) return;

    const subject = `Join my trip "${activeTrip.title}" on Troupe`;
    const body = [
      `Hi ${trimmedName},`,
      '',
      `Join my trip "${activeTrip.title}" (${activeTrip.dateRange}) by signing up to Troupe!`,
      '',
      `Trip invite code: ${activeTrip.inviteCode}`,
      `Sign up & join here: ${shareLink}`,
    ].join('\n');

    const mailtoUrl = `mailto:${encodeURIComponent(trimmedEmail)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      trimmedEmail
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    setLastInvite({
      name: trimmedName,
      email: trimmedEmail,
      mailtoUrl,
      gmailUrl,
      message: `${subject}\n\n${body}`,
    });

    const link = document.createElement('a');
    link.href = mailtoUrl;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Invite ready for ${trimmedEmail}`);
    setName('');
    setEmail('');
  };

  return (
    <AppShell backTo="/members" pageTitle="Invite travelers">
      {/* Shareable Invite Code Card */}
      <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <span className="font-label text-label-md text-on-surface-variant">
            Trip invite code
          </span>
          <div className="flex items-center justify-between gap-md">
            <span className="font-mono text-headline-lg text-primary tracking-wider">
              {activeTrip.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(activeTrip.inviteCode, 'invite code')}
              className="inline-flex items-center gap-xs min-h-[40px] px-md rounded-md bg-surface-container-low border border-outline-variant text-primary font-label text-label-md hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[16px]">content_copy</span>
              <span>Copy</span>
            </button>
          </div>
        </div>

        <div className="pt-sm border-t border-outline-variant flex flex-col gap-sm">
          <span className="font-body text-body-sm text-on-surface-variant">
            Share this link so friends can join <strong>{activeTrip.title}</strong> as
            Members.
          </span>
          <button
            type="button"
            onClick={() => handleCopy(shareLink, 'invite link')}
            className="w-full inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-md bg-primary text-on-primary font-label hover:bg-primary-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">share</span>
            <span className="text-label-lg">Copy invite link</span>
          </button>
        </div>
      </article>

      {/* Email Invite Form */}
      <section className="flex flex-col gap-md">
        <h2 className="font-headline text-title-lg text-on-surface">
          Invite via email
        </h2>
        <form
          onSubmit={handleInvite}
          className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md"
        >
          <div className="flex flex-col gap-xs">
            <label htmlFor="inv-name" className="font-label text-label-md text-on-surface">
              Full name
            </label>
            <input
              id="inv-name"
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Marco Bellini"
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="inv-email" className="font-label text-label-md text-on-surface">
              Email
            </label>
            <input
              id="inv-email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="marco@example.com"
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center min-h-[44px] rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors"
          >
            Send invite
          </button>

          {lastInvite && (
            <div className="rounded-md bg-surface-container-low border border-outline-variant p-md flex flex-col gap-sm">
              <span className="font-label text-label-sm text-on-surface-variant">
                Invite ready for <strong>{lastInvite.name}</strong> ({lastInvite.email})
              </span>
              <div className="flex flex-wrap gap-xs">
                <a
                  href={lastInvite.mailtoUrl}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-primary hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[15px]">mail</span>
                  <span>Open Mail app</span>
                </a>
                <a
                  href={lastInvite.gmailUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-primary hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                  <span>Open in Gmail</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(lastInvite.message, 'invite message')}
                  className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-primary hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[15px]">content_copy</span>
                  <span>Copy message</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Current Travelers Preview */}
      <section className="flex flex-col gap-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-title-lg text-on-surface">
            In this trip ({activeTrip.members.length})
          </h2>
          <Link to="/members" className="font-label text-label-md text-primary">
            Manage roles
          </Link>
        </div>
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-md flex flex-wrap gap-sm">
          {activeTrip.members.map((m) => {
            const canDelete = isAdmin && m.id !== currentMember.id;
            return (
              <div
                key={m.id}
                className="inline-flex items-center gap-xs pr-sm pl-xs py-xs rounded-full bg-surface-container-low border border-outline-variant"
              >
                {m.id === currentMember.id ? (
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-xs hover:opacity-80 transition-opacity"
                  >
                    <Avatar
                      name={m.name}
                      role={m.role}
                      avatarUrl={m.avatarUrl}
                      emoji={m.emoji}
                      initials={m.initials}
                      initialsBg={m.initialsBg}
                      size="xs"
                      showRoleBadge={false}
                    />
                    <span className="font-label text-label-sm text-on-surface">
                      {m.name.split(' ')[0]}
                    </span>
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-xs">
                    <Avatar
                      name={m.name}
                      role={m.role}
                      avatarUrl={m.avatarUrl}
                      emoji={m.emoji}
                      initials={m.initials}
                      initialsBg={m.initialsBg}
                      size="xs"
                      showRoleBadge={false}
                    />
                    <span className="font-label text-label-sm text-on-surface">
                      {m.name.split(' ')[0]}
                    </span>
                  </span>
                )}
                {canDelete && (
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    onClick={() => removeMember(m.id)}
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Continue to Trip Overview CTA */}
      <Link
        to="/trip"
        className="w-full inline-flex items-center justify-center gap-xs min-h-[48px] px-xl py-md rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] transition-colors"
      >
        <span className="text-label-lg">Continue to Trip Summary</span>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          arrow_forward
        </span>
      </Link>
    </AppShell>
  );
};
