/** A session's identifier: 16 random bytes, drawn by its creator. */
export class SessionId {
  readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes.slice();
  }
}
