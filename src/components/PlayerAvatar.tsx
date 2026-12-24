import React, { useEffect, useState } from 'react';
import { BotSkillLevel, Player, PlayerGender, TeamId } from '../types/canasta';
import {
  SkillAvatarId,
  getDefaultAvatarIdForPlayer,
  getDefaultProfileById,
  getDefaultProfileByName,
  normalizeSkillAvatarId,
} from '../data/players';

function getBotAvatarSvg(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colorIndex = Math.abs(hash) % 12;
  const colors = [
    ['#10b981', '#065f46', '#34d399'],
    ['#3b82f6', '#1e40af', '#60a5fa'],
    ['#8b5cf6', '#4c1d95', '#a78bfa'],
    ['#ec4899', '#831843', '#f472b6'],
    ['#f59e0b', '#78350f', '#fbbf24'],
    ['#06b6d4', '#164e63', '#22d3ee'],
    ['#14b8a6', '#134e4a', '#2dd4bf'],
    ['#6366f1', '#312e81', '#818cf8'],
    ['#d946ef', '#701a75', '#e879f9'],
    ['#84cc16', '#365314', '#a3e635'],
    ['#f97316', '#7c2d12', '#fb923c'],
    ['#e11d48', '#881337', '#fb7185'],
  ];
  const [c1, c2, c3] = colors[colorIndex];
  const symbolType = Math.abs(hash) % 6; // 0: crown, 1: glasses, 2: star, 3: joker hat, 4: shield, 5: gem

  let extraSymbol = '';
  if (symbolType === 0) {
    extraSymbol = `<polygon points="32,18 40,28 56,28 64,18 48,34" fill="#fbbf24" stroke="#d97706" stroke-width="2"/><circle cx="32" cy="18" r="3" fill="#ef4444"/><circle cx="48" cy="15" r="3.5" fill="#3b82f6"/><circle cx="64" cy="18" r="3" fill="#10b981"/>`;
  } else if (symbolType === 1) {
    extraSymbol = `<rect x="30" y="40" width="22" height="12" rx="4" fill="none" stroke="#fbbf24" stroke-width="3"/><line x1="52" y1="46" x2="60" y2="43" stroke="#fbbf24" stroke-width="3"/><line x1="30" y1="46" x2="22" y2="43" stroke="#fbbf24" stroke-width="3"/>`;
  } else if (symbolType === 2) {
    extraSymbol = `<polygon points="48,16 52,26 62,26 54,32 57,42 48,36 39,42 42,32 34,26 44,26" fill="#fbbf24"/>`;
  } else if (symbolType === 3) {
    extraSymbol = `<path d="M30,32 Q48,10 66,32 Z" fill="#ef4444"/><circle cx="48" cy="12" r="5" fill="#fbbf24"/><circle cx="30" cy="32" r="5" fill="#ffffff"/><circle cx="66" cy="32" r="5" fill="#ffffff"/>`;
  } else if (symbolType === 4) {
    extraSymbol = `<path d="M38,18 L58,18 L58,35 C58,45 48,50 48,50 C48,50 38,45 38,35 Z" fill="none" stroke="#38bdf8" stroke-width="3"/>`;
  } else {
    extraSymbol = `<polygon points="48,14 62,30 48,52 34,30" fill="#a78bfa" stroke="#c084fc" stroke-width="2"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="192" height="192">
    <defs>
      <linearGradient id="bg_${hash}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}" />
        <stop offset="100%" stop-color="${c2}" />
      </linearGradient>
    </defs>
    <rect width="96" height="96" fill="url(#bg_${hash})" />
    <circle cx="48" cy="48" r="38" fill="rgba(0,0,0,0.25)" />
    <!-- Face base -->
    <circle cx="48" cy="52" r="22" fill="${c3}" opacity="0.9" />
    <!-- Eyes -->
    <circle cx="40" cy="48" r="4" fill="#ffffff" />
    <circle cx="40" cy="48" r="2" fill="#0f172a" />
    <circle cx="56" cy="48" r="4" fill="#ffffff" />
    <circle cx="56" cy="48" r="2" fill="#0f172a" />
    <!-- Smile -->
    <path d="M42,58 Q48,64 54,58" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" />
    ${extraSymbol}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface PlayerAvatarProps {
  player?: Pick<Player, 'name' | 'gender' | 'skillLevel' | 'avatarId' | 'customAvatarDataUrl' | 'teamId'> | null;
  name?: string;
  gender?: PlayerGender;
  skillLevel?: BotSkillLevel;
  avatarId?: string;
  customAvatarDataUrl?: string;
  teamId?: TeamId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  className?: string;
}

const SIZE_CLASS: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  player,
  name: nameProp,
  gender: genderProp,
  skillLevel: skillProp,
  avatarId: avatarIdProp,
  customAvatarDataUrl: customUrlProp,
  teamId: teamIdProp,
  size = 'sm',
  active = false,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  const effectiveName = player?.name ?? nameProp ?? 'Player';
  const effectiveGender = player?.gender ?? genderProp;
  const effectiveSkill = player?.skillLevel ?? skillProp;
  const effectiveAvatarId = player?.avatarId ?? avatarIdProp;
  const effectiveCustomUrl = player?.customAvatarDataUrl ?? customUrlProp;
  const effectiveTeamId = player?.teamId ?? teamIdProp;

  useEffect(() => {
    setImgError(false);
  }, [effectiveCustomUrl, effectiveAvatarId, effectiveName, effectiveGender, effectiveSkill]);

  const matchedProfile = getDefaultProfileByName(effectiveName);
  const resolvedGender = effectiveGender ?? matchedProfile?.gender;
  const resolvedAvatarId =
    effectiveAvatarId && effectiveAvatarId.startsWith('/assets/')
      ? effectiveAvatarId
      : matchedProfile?.defaultAvatarId;

  let src: string | null = null;
  let isCustomUploadedPhoto = false;
  if (!imgError) {
    if (effectiveCustomUrl && effectiveCustomUrl.startsWith('data:image/')) {
      src = effectiveCustomUrl;
      isCustomUploadedPhoto = true;
    } else if (effectiveCustomUrl && effectiveCustomUrl.startsWith('/assets/')) {
      src = effectiveCustomUrl;
    } else if (resolvedAvatarId && resolvedAvatarId.startsWith('/assets/')) {
      src = resolvedAvatarId;
    } else {
      src = getBotAvatarSvg(effectiveName);
    }
  }

  const isMedallionAsset = Boolean(src && src.startsWith('/assets/'));
  const shapeClass = isMedallionAsset
    ? size === 'lg'
      ? 'rounded-xl'
      : size === 'md'
        ? 'rounded-lg'
        : 'rounded-md'
    : 'rounded-full';

  const bgGradient = isMedallionAsset
    ? 'bg-slate-950'
    : resolvedGender === 'female'
      ? 'bg-gradient-to-br from-pink-600 to-purple-900'
      : 'bg-gradient-to-br from-sky-600 to-emerald-800';

  const ringClass = active
    ? 'ring-2 ring-emerald-400 shadow-md shadow-emerald-400/35'
    : resolvedGender === 'female'
      ? 'ring-1 ring-pink-400/60'
      : effectiveTeamId === 'team1'
        ? 'ring-1 ring-sky-400/60'
        : 'ring-1 ring-white/25';

  return (
    <div
      className={`relative ${shapeClass} overflow-hidden shrink-0 aspect-square flex items-center justify-center ${bgGradient} ${SIZE_CLASS[size]} ${ringClass} ${className}`}
      title={effectiveName}
    >
      {src ? (
        <img
          src={src}
          alt={effectiveName}
          width={192}
          height={192}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-full h-full ${isCustomUploadedPhoto ? 'object-cover' : 'object-contain'}`}
        />
      ) : (
        <span className="font-extrabold text-white tracking-tight select-none">
          {getInitials(effectiveName)}
        </span>
      )}
    </div>
  );
};
