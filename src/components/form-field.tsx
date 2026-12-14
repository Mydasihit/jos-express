import type { ReactNode } from "react";

/** A visible label above one form control. Wrapping the control in the
 *  <label> ties them together for screen readers and click-to-focus. */
export function FormField({
  label,
  hint,
  className = "",
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={`grid content-start gap-1 text-xs font-medium text-muted-foreground ${className}`}
    >
      {label}
      {children}
      {hint && <span className="font-normal">{hint}</span>}
    </label>
  );
}
