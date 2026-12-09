import React from 'react';
import type { Role } from '../types/troupe';

export const CUTE_EMOJIS = [
  '🦊',
  '🐼',
  '🐨',
  '🐙',
  '🦋',
  '🐢',
  '🦉',
  '🦩',
  '🐬',
  '🐱',
  '🐶',
  '🐰',
  '🐻',
  '🌻',
  '🧭',
  '✈️',
];

export function getDefaultEmoji(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CUTE_EMOJIS[hash % CUTE_EMOJIS.length];
}

interface AvatarProps {
  name: string;
  role: Role;
  avatarUrl?: string;
  emoji?: string;
  initials?: string;
  initialsBg?: 'tertiary' | 'primary';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showRoleBadge?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-[28px] h-[28px] text-[15px]',
  sm: 'w-[36px] h-[36px] text-[18px]',
  md: 'w-[40px] h-[40px] text-[20px]',
  lg: 'w-[44px] h-[44px] text-[22px]',
  xl: 'w-[84px] h-[84px] text-[42px]',
};

const BADGE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-[14px] h-[14px] text-[9px] -bottom-xs -right-xs',
  sm: 'w-[16px] h-[16px] text-[10px] -bottom-xs -right-xs',
  md: 'w-[16px] h-[16px] text-[9px] -bottom-xs -right-xs',
  lg: 'w-[16px] h-[16px] text-[9px] -bottom-xs -right-xs',
  xl: 'w-[26px] h-[26px] text-[14px] bottom-0 right-0 border-2',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  role,
  avatarUrl,
  emoji,
  initialsBg = 'tertiary',
  size = 'md',
  showRoleBadge = true,
  className = '',
}) => {
  const displayEmoji = emoji || getDefaultEmoji(name);

  const bgClass =
    initialsBg === 'primary'
      ? 'bg-primary-90'
      : 'bg-surface-container-low';

  return (
    <div
      role="img"
      aria-label={`${name}, ${role === 'admin' ? 'Admin' : 'Member'}`}
      className={`relative inline-flex items-center justify-center rounded-full border border-outline-variant shrink-0 select-none ${
        !avatarUrl ? bgClass : ''
      } ${SIZE_CLASSES[size]} ${className}`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className="w-full h-full object-cover rounded-full"
        />
      ) : (
        <span className="leading-none" aria-hidden="true">
          {displayEmoji}
        </span>
      )}

      {showRoleBadge && (
        <span
          title={role === 'admin' ? 'Admin' : 'Member'}
          className={`absolute inline-flex items-center justify-center rounded-full border border-surface-container-lowest ${
            role === 'admin'
              ? 'bg-secondary text-on-secondary'
              : 'bg-primary-container text-on-primary-container'
          } ${BADGE_CLASSES[size]}`}
        >
          <span
            className={`material-symbols-outlined ${
              role === 'admin' ? 'icon-filled' : ''
            }`}
            style={{ fontSize: 'inherit' }}
            aria-hidden="true"
          >
            {role === 'admin' ? 'shield_person' : 'person'}
          </span>
        </span>
      )}
    </div>
  );
};
