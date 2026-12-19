interface UserAvatarProps {
  userId?: string;
  fullName: string;
  role?: 'admin' | 'student';
  size?: number;
  className?: string;
}

interface Palette {
  from: string;
  via: string;
  to: string;
  accent: string;
  accent2: string;
}

const PALETTES: Palette[] = [
  { from: '#2563EB', via: '#3B82F6', to: '#38BDF8', accent: '#DBEAFE', accent2: '#1D4ED8' },
  { from: '#059669', via: '#10B981', to: '#34D399', accent: '#D1FAE5', accent2: '#047857' },
  { from: '#7C3AED', via: '#8B5CF6', to: '#C084FC', accent: '#EDE9FE', accent2: '#5B21B6' },
  { from: '#0284C7', via: '#0EA5E9', to: '#22D3EE', accent: '#E0F2FE', accent2: '#0369A1' },
  { from: '#EA580C', via: '#F97316', to: '#FBBF24', accent: '#FFEDD5', accent2: '#C2410C' },
  { from: '#DB2777', via: '#EC4899', to: '#F472B6', accent: '#FCE7F3', accent2: '#9D174D' },
  { from: '#0D9488', via: '#14B8A6', to: '#2DD4BF', accent: '#CCFBF1', accent2: '#0F766E' },
  { from: '#4F46E5', via: '#6366F1', to: '#818CF8', accent: '#E0E7FF', accent2: '#3730A3' },
  { from: '#D97706', via: '#F59E0B', to: '#FCD34D', accent: '#FEF3C7', accent2: '#B45309' },
  { from: '#E11D48', via: '#F43F5E', to: '#FB7185', accent: '#FFE4E6', accent2: '#9F1239' },
];

const TEACHER_PALETTE: Palette = {
  from: '#1557B0',
  via: '#1A73E8',
  to: '#38BDF8',
  accent: '#E8F0FE',
  accent2: '#0D47A1',
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function getInitials(name: string): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Sleek, smooth GitHub / Linear / Vercel-inspired geometric gradient avatar
 * with subtle overlapping translucent planes and crisp monogram.
 */
export function UserAvatar({
  userId,
  fullName,
  role = 'student',
  size = 44,
  className = '',
}: UserAvatarProps) {
  const hash = hashString(userId || fullName || 'user');
  const p = role === 'admin' ? TEACHER_PALETTE : PALETTES[hash % PALETTES.length];
  const pattern = hash % 4;
  const safeKey = `${(userId || fullName || 'u').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}-${size}`;
  const gradId = `cm-g-${safeKey}`;
  const clipId = `cm-c-${safeKey}`;
  const initials = getInitials(fullName);
  const fontSize = Math.max(11, Math.round(size * 0.36));

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={role === 'admin' ? `${fullName} (Teacher)` : fullName}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block h-full w-full rounded-full shadow-xs ring-1 ring-black/5"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={p.from} />
            <stop offset="55%" stopColor={p.via} />
            <stop offset="100%" stopColor={p.to} />
          </linearGradient>
          <clipPath id={clipId}>
            <circle cx="32" cy="32" r="32" />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {/* Smooth gradient base */}
          <rect width="64" height="64" fill={`url(#${gradId})`} />

          {/* Subtle organic geometric sheen unique per user */}
          {pattern === 0 && (
            <>
              <circle cx="50" cy="14" r="24" fill={p.accent} fillOpacity="0.22" />
              <circle cx="14" cy="54" r="22" fill={p.accent2} fillOpacity="0.26" />
            </>
          )}
          {pattern === 1 && (
            <>
              <ellipse cx="18" cy="12" rx="28" ry="20" fill={p.accent} fillOpacity="0.2" />
              <circle cx="52" cy="50" r="24" fill={p.accent2} fillOpacity="0.24" />
            </>
          )}
          {pattern === 2 && (
            <>
              <path d="M-8 44Q24 22 72 42V72H-8Z" fill={p.accent2} fillOpacity="0.22" />
              <circle cx="46" cy="16" r="18" fill={p.accent} fillOpacity="0.22" />
            </>
          )}
          {pattern === 3 && (
            <>
              <path d="M0 0H42L18 64H0Z" fill={p.accent} fillOpacity="0.16" />
              <circle cx="48" cy="48" r="20" fill={p.accent2} fillOpacity="0.22" />
            </>
          )}

          {/* Crisp delicate inner rim */}
          <circle cx="32" cy="32" r="31.2" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.4" />
        </g>

        {/* Crisp centered monogram */}
        <text
          x="32"
          y="33"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize={Math.round((fontSize / size) * 64)}
          fontWeight="700"
          letterSpacing="-0.02em"
          fontFamily='"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif'
        >
          {initials}
        </text>
      </svg>

      {/* Subtle verified online dot for Teacher */}
      {role === 'admin' && size >= 28 && (
        <span
          className="absolute right-0 bottom-0 block rounded-full bg-[#34A853] ring-2 ring-white"
          style={{
            width: Math.max(8, Math.round(size * 0.24)),
            height: Math.max(8, Math.round(size * 0.24)),
          }}
          aria-hidden="true"
        />
      )}
    </span>
  );
}
