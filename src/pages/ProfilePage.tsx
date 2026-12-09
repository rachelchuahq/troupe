import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar, CUTE_EMOJIS, getDefaultEmoji } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';

export const ProfilePage: React.FC = () => {
  const { currentMember, updateCurrentProfile, signOut, showToast } = useTroupe();
  const navigate = useNavigate();

  const [name, setName] = useState(currentMember.name);
  const [email, setEmail] = useState(currentMember.email);
  const [selectedEmoji, setSelectedEmoji] = useState(
    currentMember.emoji || getDefaultEmoji(currentMember.name)
  );
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [showEditDetails, setShowEditDetails] = useState(false);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentProfile({ avatarUrl: reader.result });
        setShowAvatarPicker(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectEmoji = (emoji: string) => {
    setSelectedEmoji(emoji);
    updateCurrentProfile({ emoji, avatarUrl: null });
    setShowAvatarPicker(false);
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    updateCurrentProfile({ name: name.trim(), email: email.trim() });
    setShowEditDetails(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <AppShell backTo="/trip" pageTitle="Your profile">
      {/* Simplified Profile Hero Card */}
      <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col items-center text-center gap-md">
        <button
          type="button"
          onClick={() => setShowAvatarPicker((v) => !v)}
          aria-label="Change profile photo or emoji"
          className="relative group rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Avatar
            name={currentMember.name}
            role={currentMember.role}
            avatarUrl={currentMember.avatarUrl}
            emoji={currentMember.emoji || selectedEmoji}
            initials={currentMember.initials}
            size="xl"
            showRoleBadge={false}
            className="border-2 group-hover:opacity-90 transition-opacity"
          />
          <span className="absolute bottom-0 right-0 inline-flex items-center justify-center w-[28px] h-[28px] rounded-full bg-primary text-on-primary border-2 border-surface-container-lowest shadow-sm">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              photo_camera
            </span>
          </span>
        </button>

        <div className="flex flex-col items-center gap-xs">
          <h2 className="font-headline text-headline-lg text-on-surface">
            {currentMember.name}
          </h2>
          <span className="font-body text-body-sm text-on-surface-variant">
            {currentMember.email}
          </span>
        </div>

        {/* Avatar Picker (only visible after clicking the photo/avatar) */}
        {showAvatarPicker && (
          <div className="w-full rounded-lg bg-surface-container-low border border-outline-variant p-md flex flex-col gap-md text-left">
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface">
                Update photo or emoji
              </span>
              <button
                type="button"
                onClick={() => setShowAvatarPicker(false)}
                className="font-label text-label-sm text-on-surface-variant hover:text-on-surface"
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-sm">
              <label className="flex-1 inline-flex items-center justify-center gap-xs min-h-[42px] px-md py-xs rounded-md bg-primary text-on-primary font-label cursor-pointer hover:bg-primary-container transition-colors">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  photo_camera
                </span>
                <span className="text-label-md">
                  {currentMember.avatarUrl ? 'Change photo' : 'Upload photo'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>

              {currentMember.avatarUrl && (
                <button
                  type="button"
                  onClick={() => handleSelectEmoji(selectedEmoji)}
                  className="inline-flex items-center justify-center min-h-[42px] px-md py-xs rounded-md bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container transition-colors"
                >
                  Use emoji
                </button>
              )}
            </div>

            <div className="flex flex-col gap-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                Or pick a cute emoji
              </span>
              <div className="grid grid-cols-8 gap-xs">
                {CUTE_EMOJIS.map((emoji) => {
                  const isActive =
                    !currentMember.avatarUrl &&
                    (currentMember.emoji || selectedEmoji) === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Select ${emoji} avatar`}
                      onClick={() => handleSelectEmoji(emoji)}
                      className={`h-[38px] rounded-md flex items-center justify-center text-[20px] transition-all duration-state-change ${
                        isActive
                          ? 'bg-primary-95 ring-2 ring-primary scale-105'
                          : 'bg-surface-container-lowest hover:bg-surface-container'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Edit Profile Details Button */}
        <button
          type="button"
          onClick={() => {
            setName(currentMember.name);
            setEmail(currentMember.email);
            setShowEditDetails((v) => !v);
          }}
          className="w-full inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-md bg-surface-container-low border border-outline-variant text-primary font-label text-label-lg hover:bg-surface-container transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            edit
          </span>
          <span>{showEditDetails ? 'Hide Profile Details' : 'Edit Profile Details'}</span>
        </button>

        {/* Editable Profile Details (only visible after clicking Edit Profile Details) */}
        {showEditDetails && (
          <form
            onSubmit={handleSaveDetails}
            className="w-full rounded-lg bg-surface-container-low border border-outline-variant p-md flex flex-col gap-md text-left"
          >
            <div className="flex flex-col gap-xs">
              <label htmlFor="prof-name" className="font-label text-label-md text-on-surface">
                Display name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="prof-email" className="font-label text-label-md text-on-surface">
                Email address
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-sm">
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors"
              >
                Save profile
              </button>
              <button
                type="button"
                onClick={() => setShowEditDetails(false)}
                className="min-h-[42px] px-md rounded-md bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </article>

      {/* Account Actions */}
      <section className="flex flex-col gap-sm">
        <Link
          to="/trips"
          className="w-full inline-flex items-center justify-center min-h-[44px] px-lg rounded-md bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-lg hover:bg-surface-container-low transition-colors"
        >
          View all my trips
        </Link>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full min-h-[44px] px-lg rounded-md bg-error-container text-on-error-container font-label text-label-lg hover:opacity-90 transition-opacity"
        >
          Sign out
        </button>
      </section>
    </AppShell>
  );
};
