/** Port: a source of random bytes. */
export interface Random {
  bytes(count: number): Uint8Array;
}
