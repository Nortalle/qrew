import { useEffect, useRef, type ReactNode } from 'react';

export interface ScreenHeadingProps {
  readonly id?: string;
  readonly children: ReactNode;
}

/** A screen's h1, which takes the focus when the screen appears (mockups, Arrival on a new screen). */
export function ScreenHeading({ id, children }: ScreenHeadingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <h1
      ref={heading}
      id={id}
      tabIndex={-1}
      className="m-0 text-2xl leading-tight font-bold text-ink outline-none"
    >
      {children}
    </h1>
  );
}
