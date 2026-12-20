const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64url without padding (RFC 4648 section 5), as identifiers and connection data are written. */
export function toBase64Url(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 3) {
    const chunk = [...bytes.subarray(at, at + 3)];
    const bits = chunk.reduce((value, byte) => (value << 8) | byte, 0) << (8 * (3 - chunk.length));
    for (let digit = 0; digit <= chunk.length; digit += 1) {
      text += ALPHABET.charAt((bits >> (18 - 6 * digit)) & 63);
    }
  }
  return text;
}

/** The bytes of a base64url text, or nothing when it is not one. */
export function fromBase64Url(text: string): Uint8Array | undefined {
  if (text.length % 4 === 1) return undefined;
  const bytes: number[] = [];
  for (let at = 0; at < text.length; at += 4) {
    const digits = Array.from(text.slice(at, at + 4), (character) => ALPHABET.indexOf(character));
    if (digits.includes(-1)) return undefined;
    const bits =
      digits.reduce((value, digit) => (value << 6) | digit, 0) << (6 * (4 - digits.length));
    for (let byte = 0; byte < digits.length - 1; byte += 1) {
      bytes.push((bits >> (16 - 8 * byte)) & 255);
    }
  }
  return Uint8Array.from(bytes);
}
