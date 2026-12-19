interface PoweredByCodeHostProps {
  dark?: boolean;
  compact?: boolean;
}

export function PoweredByCodeHost({ dark = false, compact = false }: PoweredByCodeHostProps) {
  return (
    <a
      href="https://code-host.online"
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 rounded-full border transition-colors ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      } font-medium ${
        dark
          ? 'border-white/15 bg-white/5 text-slate-300 hover:border-blue-400/50 hover:bg-white/10 hover:text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:border-[#1A73E8]/40 hover:bg-[#E8F0FE]/60 hover:text-slate-900'
      }`}
    >
      <img
        src="/assets/codehost-icon.png"
        alt=""
        width={compact ? 15 : 17}
        height={compact ? 15 : 17}
        className="shrink-0 object-contain"
      />
      <span>
        Powered by{' '}
        <strong className={dark ? 'font-semibold text-white' : 'font-semibold text-slate-900'}>
          Code Host
        </strong>
      </span>
    </a>
  );
}
