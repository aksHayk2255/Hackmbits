import React from "react";

/**
 * Highlights unresolved [PLACEHOLDER] tokens cleanly without breaking normal prose.
 */
export function PlaceholderText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  if (!text) return null;
  const parts = text.split(/(\[[A-Z0-9_]+\])/g);
  return (
    <span className={className}>
      {parts.map((part, idx) =>
        /^\[[A-Z0-9_]+\]$/.test(part) ? (
          <code
            key={idx}
            className="rounded border border-amber-300/60 bg-amber-50 px-1.5 py-0.5 font-mono text-[0.86em] font-medium text-amber-900"
          >
            {part}
          </code>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </span>
  );
}
