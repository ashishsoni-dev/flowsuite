interface FlowSuiteLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export function FlowSuiteLogo({ variant = 'light', size = 'md' }: FlowSuiteLogoProps) {
  const textColor = variant === 'light' ? 'text-white' : 'text-[#0F5257]';
  const dimensions =
    size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';
  const fontSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Option 4 Interlocking Ocean Teal & Warm Amber Geometric Mark */}
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={dimensions}
        aria-hidden="true"
      >
        <rect
          x="13.5"
          y="3.5"
          width="14"
          height="14"
          rx="3.5"
          transform="rotate(45 13.5 3.5)"
          stroke="#14B8A6"
          strokeWidth="3.2"
        />
        <rect
          x="22.5"
          y="12.5"
          width="14"
          height="14"
          rx="3.5"
          transform="rotate(45 22.5 12.5)"
          stroke="#F59E0B"
          strokeWidth="3.2"
        />
      </svg>
      <span className={`font-bold tracking-tight ${fontSize} ${textColor}`}>
        FLOWSUITE
      </span>
    </div>
  );
}
