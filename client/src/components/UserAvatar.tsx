interface UserAvatarProps {
  userId?: string;
  fullName: string;
  role?: 'admin' | 'student';
  size?: number;
  className?: string;
}

interface StudentVariant {
  bg: string;
  ring: string;
  shirt: string;
  skin: string;
  hair: string;
  hairStyle: 'short' | 'bob' | 'curly' | 'bun' | 'side' | 'spiky';
  accessory: 'none' | 'glasses' | 'headphones' | 'cap';
  capColor?: string;
}

const STUDENT_VARIANTS: StudentVariant[] = [
  {
    bg: '#E8F0FE',
    ring: '#C2D7FB',
    shirt: '#1A73E8',
    skin: '#F3C69F',
    hair: '#2D241E',
    hairStyle: 'short',
    accessory: 'headphones',
  },
  {
    bg: '#E6F4EA',
    ring: '#B7E1C4',
    shirt: '#1E8E3E',
    skin: '#E0AC84',
    hair: '#1E1B18',
    hairStyle: 'bob',
    accessory: 'glasses',
  },
  {
    bg: '#FEF7E0',
    ring: '#FDE293',
    shirt: '#E37400',
    skin: '#F6D1B0',
    hair: '#4A3121',
    hairStyle: 'curly',
    accessory: 'none',
  },
  {
    bg: '#FCE8E6',
    ring: '#F5C2C0',
    shirt: '#D93025',
    skin: '#D69A72',
    hair: '#1F1A17',
    hairStyle: 'bun',
    accessory: 'glasses',
  },
  {
    bg: '#E0F2FE',
    ring: '#BAE6FD',
    shirt: '#0284C7',
    skin: '#F0C097',
    hair: '#3B281E',
    hairStyle: 'side',
    accessory: 'cap',
    capColor: '#0369A1',
  },
  {
    bg: '#F3E8FF',
    ring: '#DDD6FE',
    shirt: '#7C3AED',
    skin: '#E5B28A',
    hair: '#251D1A',
    hairStyle: 'bob',
    accessory: 'headphones',
  },
  {
    bg: '#CCFBF1',
    ring: '#99F6E4',
    shirt: '#0F766E',
    skin: '#C88D66',
    hair: '#181412',
    hairStyle: 'spiky',
    accessory: 'none',
  },
  {
    bg: '#FFEDD5',
    ring: '#FED7AA',
    shirt: '#EA580C',
    skin: '#F4CAA4',
    hair: '#5B3A29',
    hairStyle: 'short',
    accessory: 'glasses',
  },
  {
    bg: '#E8F0FE',
    ring: '#C2D7FB',
    shirt: '#2563EB',
    skin: '#DEB08B',
    hair: '#1B1917',
    hairStyle: 'curly',
    accessory: 'headphones',
  },
  {
    bg: '#E6F4EA',
    ring: '#B7E1C4',
    shirt: '#15803D',
    skin: '#F1C7A2',
    hair: '#3A261B',
    hairStyle: 'bun',
    accessory: 'none',
  },
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Editorial Google-style illustrated circular avatar for Teachers and Students.
 */
export function UserAvatar({
  userId,
  fullName,
  role = 'student',
  size = 44,
  className = '',
}: UserAvatarProps) {
  const safeId = (userId || fullName || 'user').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
  const clipId = `cm-av-${safeId}-${size}`;

  if (role === 'admin') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${fullName} (Teacher)`}
        className={`shrink-0 rounded-full ${className}`}
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="32" cy="32" r="30" />
          </clipPath>
        </defs>
        <circle cx="32" cy="32" r="31" fill="#E8F0FE" stroke="#C2D7FB" strokeWidth="2" />
        <g clipPath={`url(#${clipId})`}>
          {/* Shoulders & crisp blue blazer */}
          <path d="M10 64C10 50 19.5 43 32 43C44.5 43 54 50 54 64H10Z" fill="#1A73E8" />
          {/* White shirt collar V */}
          <path d="M26 43L32 54L38 43H26Z" fill="#FFFFFF" />
          {/* Neck */}
          <rect x="27.5" y="36.5" width="9" height="8" rx="3" fill="#E8B892" />
          {/* Hair back */}
          <ellipse cx="32" cy="24" rx="14.5" ry="13.5" fill="#1E293B" />
          {/* Head */}
          <ellipse cx="32" cy="28" rx="12" ry="13" fill="#F1C6A1" />
          {/* Hair front sweep */}
          <path
            d="M19.5 26C19.5 17 25 13 32.5 13C40 13 44.5 17.5 44.5 24.5C41.5 21 37 19.5 31.5 19.5C26 19.5 22 22 19.5 26Z"
            fill="#1E293B"
          />
          {/* Friendly glasses */}
          <rect x="22.8" y="25.5" width="7.2" height="5.2" rx="2.2" stroke="#1557B0" strokeWidth="1.6" fill="#FFFFFF" fillOpacity="0.4" />
          <rect x="34" y="25.5" width="7.2" height="5.2" rx="2.2" stroke="#1557B0" strokeWidth="1.6" fill="#FFFFFF" fillOpacity="0.4" />
          <line x1="30" y1="28" x2="34" y2="28" stroke="#1557B0" strokeWidth="1.6" />
          {/* Eyes & warm smile */}
          <circle cx="26.4" cy="28.1" r="1.4" fill="#1E293B" />
          <circle cx="37.6" cy="28.1" r="1.4" fill="#1E293B" />
          <path d="M28 34C29.4 35.8 34.6 35.8 36 34" stroke="#7C4A2D" strokeWidth="1.8" strokeLinecap="round" />
          {/* Small green live-teacher code pin */}
          <circle cx="43.5" cy="54" r="4.2" fill="#34A853" stroke="#FFFFFF" strokeWidth="1.6" />
        </g>
      </svg>
    );
  }

  const v = STUDENT_VARIANTS[hashString(userId || fullName) % STUDENT_VARIANTS.length];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={fullName}
      className={`shrink-0 rounded-full ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="30" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="31" fill={v.bg} stroke={v.ring} strokeWidth="2" />
      <g clipPath={`url(#${clipId})`}>
        {/* Back hair styles */}
        {v.hairStyle === 'bun' && <circle cx="32" cy="12" r="7.5" fill={v.hair} />}
        {v.hairStyle === 'bob' && (
          <path
            d="M17.5 34C17.5 21 23 14 32 14C41 14 46.5 21 46.5 34V42H17.5V34Z"
            fill={v.hair}
          />
        )}
        {v.hairStyle === 'curly' && (
          <g fill={v.hair}>
            <circle cx="20" cy="21" r="6" />
            <circle cx="26" cy="15" r="6.5" />
            <circle cx="34" cy="14" r="6.5" />
            <circle cx="41" cy="17" r="6" />
            <circle cx="45" cy="23" r="5.5" />
            <circle cx="19" cy="27" r="4.5" />
          </g>
        )}

        {/* Shirt / Hoodie */}
        <path d="M11 64C11 50.5 20 43.5 32 43.5C44 43.5 53 50.5 53 64H11Z" fill={v.shirt} />
        <path d="M25 43.5C27 48.5 37 48.5 39 43.5" fill="#FFFFFF" fillOpacity="0.22" />

        {/* Neck */}
        <rect x="27.5" y="36.5" width="9" height="8" rx="3" fill={v.skin} />

        {/* Head */}
        <ellipse cx="32" cy="28" rx="11.5" ry="12.5" fill={v.skin} />

        {/* Ears */}
        <circle cx="20.5" cy="28.5" r="2.6" fill={v.skin} />
        <circle cx="43.5" cy="28.5" r="2.6" fill={v.skin} />

        {/* Front hair styles */}
        {(v.hairStyle === 'short' || v.hairStyle === 'bun') && (
          <path
            d="M20 26C20 18 25 14 32 14C39 14 44 18 44 26C41 21.5 37 20 32 20C27 20 23 21.5 20 26Z"
            fill={v.hair}
          />
        )}
        {v.hairStyle === 'side' && (
          <path
            d="M19.5 26C19.5 17 24.5 13 33 13C40.5 13 44.5 17.5 44.5 25C41 21 36 18.5 29 20.5C24.5 21.8 21.5 23.5 19.5 26Z"
            fill={v.hair}
          />
        )}
        {v.hairStyle === 'spiky' && (
          <path
            d="M20 26L19 19L24 18L26 12L31 16L36 11L39 17L44 16L43.5 26C40 21 36 19.5 32 19.5C28 19.5 24 21 20 26Z"
            fill={v.hair}
          />
        )}
        {v.hairStyle === 'bob' && (
          <path
            d="M20 24C21.5 17.5 26 15 32 15C38 15 42.5 17.5 44 24C39.5 20 35 19 32 19C29 19 24.5 20 20 24Z"
            fill={v.hair}
          />
        )}

        {/* Cap accessory */}
        {v.accessory === 'cap' && (
          <g>
            <path d="M19.5 21.5C19.5 14 25 10.5 32 10.5C39 10.5 44.5 14 44.5 21.5H19.5Z" fill={v.capColor || '#1A73E8'} />
            <path d="M18 20.5H48C48.5 22.8 46.8 24 44.5 24H18V20.5Z" fill="#0F172A" fillOpacity="0.25" />
          </g>
        )}

        {/* Headphones accessory */}
        {v.accessory === 'headphones' && (
          <g>
            <path d="M18.5 27C18.5 17 24.5 11.5 32 11.5C39.5 11.5 45.5 17 45.5 27" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
            <rect x="15.5" y="24" width="5.2" height="10" rx="2.6" fill="#1A73E8" />
            <rect x="43.3" y="24" width="5.2" height="10" rx="2.6" fill="#1A73E8" />
          </g>
        )}

        {/* Glasses accessory */}
        {v.accessory === 'glasses' && (
          <g stroke="#334155" strokeWidth="1.5">
            <circle cx="27" cy="28" r="3.6" fill="#FFFFFF" fillOpacity="0.35" />
            <circle cx="37" cy="28" r="3.6" fill="#FFFFFF" fillOpacity="0.35" />
            <line x1="30.6" y1="28" x2="33.4" y2="28" />
          </g>
        )}

        {/* Eyes & happy cheeks */}
        <circle cx="27" cy="28" r="1.45" fill="#1E293B" />
        <circle cx="37" cy="28" r="1.45" fill="#1E293B" />
        <circle cx="24" cy="31.8" r="1.9" fill="#F472B6" fillOpacity="0.28" />
        <circle cx="40" cy="31.8" r="1.9" fill="#F472B6" fillOpacity="0.28" />
        <path d="M28.3 33.8C29.7 35.6 34.3 35.6 35.7 33.8" stroke="#7C4A2D" strokeWidth="1.7" strokeLinecap="round" />
      </g>
    </svg>
  );
}
