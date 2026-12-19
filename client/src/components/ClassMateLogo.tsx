interface ClassMateLogoProps {
  size?: number;
  showWordmark?: boolean;
  dark?: boolean;
  subtitle?: string;
}

export function ClassMateLogo({
  size = 36,
  showWordmark = true,
  dark = false,
  subtitle,
}: ClassMateLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Right camera wing — Meet-inspired folded green lens */}
        <path
          d="M44 25.5L56.4 15.8C58.1 14.5 60.5 15.7 60.5 17.8V32H44V25.5Z"
          fill="#34A853"
        />
        <path
          d="M44 32H60.5V46.2C60.5 48.3 58.1 49.5 56.4 48.2L44 38.5V32Z"
          fill="#188038"
        />
        {/* Layered blue geometric camera body */}
        <path
          d="M4 22.5C4 16.7 8.7 12 14.5 12H23V26.5H4V22.5Z"
          fill="#38BDF8"
        />
        <path
          d="M23 12H36C41.5 12 46 16.5 46 22V26.5H23V12Z"
          fill="#1A73E8"
        />
        <path
          d="M4 26.5H23V52H14.5C8.7 52 4 47.3 4 41.5V26.5Z"
          fill="#1557B0"
        />
        <path
          d="M23 26.5H46V42C46 47.5 41.5 52 36 52H23V26.5Z"
          fill="#1E88E5"
        />
        <path
          d="M44 25.5V38.5L46 40.1V23.9L44 25.5Z"
          fill="#0D47A1"
          fillOpacity={0.32}
        />
        {/* Centered crisp white code chevrons < > */}
        <path
          d="M21 25L13.5 32L21 39"
          stroke="#FFFFFF"
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M29.5 25L37 32L29.5 39"
          stroke="#FFFFFF"
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-bold tracking-tight ${
              dark ? 'text-white' : 'text-slate-900'
            }`}
            style={{ fontSize: Math.max(16, Math.round(size * 0.56)) }}
          >
            Class<span className={dark ? 'text-blue-400' : 'text-[#1A73E8]'}>Mate</span>
          </span>
          {subtitle && (
            <span
              className={`mt-0.5 text-[11px] font-medium ${
                dark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
