const PATHS = {
  back: "M15 5l-7 7 7 7",
  menu: "M12 5.5v.01M12 12v.01M12 18.5v.01",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  down: "M6 9l6 6 6-6",
  send: "M4 12l16-8-5 16-3.5-6.5L4 12zM11.5 13.5L20 4",
  clip: "M19 11.5l-7.8 7.8a4.6 4.6 0 01-6.5-6.5l8.2-8.2a3 3 0 014.3 4.3l-8.2 8.1a1.5 1.5 0 01-2.1-2.1l7.4-7.4",
  open: "M9 6h9v9M18 6L7 17",
  happy: "M12 21a9 9 0 100-18 9 9 0 000 18zM8.2 14a4.4 4.4 0 007.6 0M9 9.5v.01M15 9.5v.01",
  neutral: "M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 15h7M9 9.5v.01M15 9.5v.01",
  not_happy: "M12 21a9 9 0 100-18 9 9 0 000 18zM8.2 16a4.4 4.4 0 017.6 0M9 9.5v.01M15 9.5v.01",
} as const;

export function Icon({ name, className = "size-6" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" aria-hidden="true"
      strokeWidth={name === "menu" ? 3.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Ticks() {
  return (
    <svg viewBox="0 0 18 11" className="h-2.5 w-4 text-wa-tick" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Sent">
      <path d="M1 6l3.2 3.5L11 1.5M7.5 9l.5.5L15.5 1.5" />
    </svg>
  );
}

export function Avatar({ className = "size-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`shrink-0 rounded-full ${className}`} aria-hidden="true">
      <rect width="40" height="40" fill="#fff" />
      <path d="M20 9l10.5 21h-6L20 20.5 15.5 30h-6z" fill="#5b2bbf" />
    </svg>
  );
}
