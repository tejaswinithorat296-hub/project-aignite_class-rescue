interface LogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export function ClassRescueLogo({ variant = 'dark', compact = false }: LogoProps) {
  const textColor = variant === 'light' ? 'text-white' : 'text-[#172554]';
  const subColor = variant === 'light' ? 'text-blue-200' : 'text-slate-500';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#172554] shadow-md shadow-blue-900/20">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="M8 2v4M16 2v4M3 9.5h18" />
          <path d="M8.5 14.5l2.2 2.2 4.8-4.8" className="text-emerald-300" stroke="currentColor" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className={`text-[17px] font-extrabold tracking-tight ${textColor}`}>
            Class<span className={variant === 'light' ? 'text-blue-300' : 'text-[#2563EB]'}>Rescue</span>
          </div>
          <div className={`text-[10.5px] font-medium tracking-wide ${subColor}`}>
            Smart Scheduling. Zero Conflicts.
          </div>
        </div>
      )}
    </div>
  );
}
