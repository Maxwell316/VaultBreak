export function RouteIcon({ id, className = "h-10 w-10" }: { id: number; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const };
  if (id === 0)
    return (
      <svg viewBox="0 0 48 48" className={className} {...common}>
        <rect x="6" y="10" width="36" height="28" rx="3" />
        {[16, 22, 28, 34].map((y) => (
          <path key={y} d={`M12 ${y}H36`} />
        ))}
      </svg>
    );
  if (id === 1)
    return (
      <svg viewBox="0 0 48 48" className={className} {...common}>
        <path d="M10 42V12l14-6 14 6v30" />
        <path d="M18 42V24h12v18" />
        <circle cx="27" cy="33" r="1" fill="currentColor" />
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" className={className} {...common}>
      <path d="M4 40h40" />
      <path d="M10 40C10 24 18 14 24 14s14 10 14 26" />
      <path d="M17 40c0-9 3-15 7-15s7 6 7 15" />
    </svg>
  );
}
