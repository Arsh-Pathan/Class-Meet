interface InstitutionLogosProps {
  compact?: boolean;
  dark?: boolean;
  variant?: 'pill' | 'lockup';
}

export function InstitutionLogos({
  compact = false,
  dark = false,
  variant = 'pill',
}: InstitutionLogosProps) {
  if (variant === 'lockup') {
    return (
      <div
        className="flex flex-wrap items-center gap-5"
        aria-label="Hosted by Dhole Patil Education Society and AIML Club"
      >
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/dpes-logo.png"
            alt="DPES — Dhole Patil Education Society"
            className="h-12 w-auto object-contain"
          />
        </div>
        <span className="h-10 w-px bg-slate-200" aria-hidden="true" />
        <div className="flex items-center gap-3">
          <img
            src="/assets/aiml-club-logo.png"
            alt="DPES AIML Club"
            className="h-14 w-14 shrink-0 object-contain"
          />
          <div className="leading-tight">
            <div className={`text-sm font-bold ${dark ? 'text-white' : 'text-slate-800'}`}>
              AIML Club
            </div>
            <div className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              DPES • Est. 2026
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-full border ${
        compact ? 'px-2.5 py-1' : 'px-3.5 py-1.5'
      } ${
        dark
          ? 'border-white/15 bg-white/95'
          : 'border-slate-200/90 bg-white shadow-xs'
      }`}
      aria-label="DPES and AIML Club"
    >
      <img
        src="/assets/dpes-logo.png"
        alt="DPES — Dhole Patil Education Society"
        className={`${compact ? 'h-7' : 'h-9'} w-auto object-contain`}
      />
      <span className={`${compact ? 'h-5' : 'h-6'} w-px bg-slate-200`} aria-hidden="true" />
      <img
        src="/assets/aiml-club-logo.png"
        alt="DPES AIML Club"
        className={`${compact ? 'h-8 w-8' : 'h-10 w-10'} shrink-0 object-contain`}
      />
    </div>
  );
}
