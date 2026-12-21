export interface ProgressListProps {
  /** The step in words, such as "Step 1 of 2: show the code" (mockups, QR handshake). */
  readonly label: string;
  /** The current step, from 1. */
  readonly step: number;
  readonly steps: number;
}

/**
 * Where a flow stands: the step in words, then one bar per step, filled up to
 * the current one (Goal-Gradient). The bars repeat the words, so assistive
 * technologies skip them.
 */
export function ProgressList({ label, step, steps }: ProgressListProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="m-0 text-sm font-bold text-ink">{label}</p>
      <div aria-hidden="true" className="flex gap-2">
        {Array.from({ length: steps }, (_, index) => (
          <span
            key={index}
            data-done={index < step}
            className="h-1.5 flex-1 rounded-full border border-ink data-[done=true]:bg-ink"
          />
        ))}
      </div>
    </div>
  );
}
