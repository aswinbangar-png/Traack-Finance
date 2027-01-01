export function TraackLogo({
  size = 36,
  showWordmark = false,
  subtitle = 'Finance',
  inverted = false,
}: {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  inverted?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 rounded-xl shadow-sm"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tfLogoBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#12315E" />
            <stop offset="100%" stopColor="#071529" />
          </linearGradient>
          <linearGradient id="tfLogoArrow" x1="18" y1="44" x2="52" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="100%" stopColor="#34D399" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#tfLogoBg)" />
        <rect x="1" y="1" width="62" height="62" rx="15" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
        {/* Architectural T */}
        <path d="M13 19H38L42 15H47L40 23H29.5V31L25.5 35V23H19L22.5 26.8V30.8L13 19Z" fill="#FFFFFF" />
        <path d="M25.5 39.5L29.5 35.5V49L25.5 53V39.5Z" fill="#FFFFFF" />
        <path d="M33.5 31.8L37.5 27.8V44L33.5 48V31.8Z" fill="rgba(255,255,255,0.85)" />
        {/* Rising emerald arrow */}
        <path d="M21 38L31 28.5H35L43 20.5L40 17.5L51.5 14.5L49 26L46 23L36.5 32.5H32L21 43V38Z" fill="url(#tfLogoArrow)" />
      </svg>
      {showWordmark && (
        <div className="leading-tight">
          <div
            className="text-[1.05rem] font-extrabold tracking-tight"
            style={{
              fontFamily: 'var(--font-display)',
              color: inverted ? '#FFFFFF' : 'var(--ink)',
            }}
          >
            Traack
          </div>
          <div
            className="text-[0.68rem] font-semibold uppercase tracking-[0.14em]"
            style={{ color: inverted ? '#6EE7B7' : 'var(--accent)' }}
          >
            {subtitle}
          </div>
        </div>
      )}
    </div>
  );
}
