interface InstitutionLogosProps {
  compact?: boolean;
  dark?: boolean;
}

export function InstitutionLogos({ compact = false, dark = false }: InstitutionLogosProps) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border ${
        compact ? 'px-2 py-1' : 'px-3 py-1.5'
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
        className={`${compact ? 'h-5' : 'h-7'} w-auto object-contain`}
      />
      <span className={`${compact ? 'h-4' : 'h-5'} w-px bg-slate-200`} aria-hidden="true" />
      <img
        src="/assets/aiml-club-logo.jpg"
        alt="DPES AIML Club"
        className={`${compact ? 'h-6 w-6' : 'h-8 w-8'} rounded-full object-cover`}
      />
    </div>
  );
}
