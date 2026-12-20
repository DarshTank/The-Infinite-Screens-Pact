import { formatTimecode } from "@pact/protocol";

const SIZES = {
  sm: "text-sm",
  md: "text-xl",
  lg: "text-4xl sm:text-5xl",
  xl: "text-5xl sm:text-7xl lg:text-8xl",
  /** Sized to the nearest @container (a slate), so it always fits its cell. */
  fluid: "text-[clamp(1.6rem,12.5cqw,3.25rem)]",
} as const;

/** HH:MM:SS in tabular mono. Fixed width, so stepping seconds never jitters. Not announced live. */
export function Timecode({
  ms,
  size = "md",
  className = "",
  placeholder = "--:--:--",
  label,
}: {
  ms: number | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
  placeholder?: string;
  label?: string;
}) {
  const text = ms === null || ms === undefined ? placeholder : formatTimecode(ms);
  return (
    <time
      aria-live="off"
      aria-label={label ? `${label} ${text}` : undefined}
      className={`timecode inline-block whitespace-nowrap ${SIZES[size]} ${className}`}
    >
      {text}
    </time>
  );
}
