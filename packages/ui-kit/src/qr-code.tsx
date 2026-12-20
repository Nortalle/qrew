import { correction, generate } from 'lean-qr';
import { toSvgPath } from 'lean-qr/extras/svg';
import { useMemo } from 'react';

export interface QrCodeProps {
  /** The text that the code carries: an offer URL or an answer. */
  readonly text: string;
  /** The image's accessible name. */
  readonly label: string;
}

/** The quiet zone around the code, in modules (ISO/IEC 18004). */
const QUIET_ZONE = 4;
/** CSS px, quiet zone included (mockups, sc-06-offer-shown). */
const SIZE = 232;

/**
 * A QR code at error correction level M at least (ADR-0015), drawn black on
 * white at 232 CSS px with its quiet zone, in every colour scheme.
 */
export function QrCode({ text, label }: QrCodeProps) {
  const code = useMemo(() => generate(text, { minCorrectionLevel: correction.M }), [text]);
  const side = code.size + 2 * QUIET_ZONE;
  return (
    <svg
      role="img"
      aria-label={label}
      width={SIZE}
      height={SIZE}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${side} ${side}`}
      shapeRendering="crispEdges"
      className="shrink-0 forced-color-adjust-none"
    >
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={side} height={side} fill="#fff" />
      <path d={toSvgPath(code)} fill="#000" />
    </svg>
  );
}
