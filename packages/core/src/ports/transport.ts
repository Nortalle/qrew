/** A link of this device, as the transport names it. */
export interface LinkId {
  readonly value: number;
}

/** A link handle with this end's description, which the other end needs. */
export interface Opened {
  readonly link: LinkId;
  readonly description: string;
}

export interface TransportListener {
  /**
   * Connectivity checks with the other end started, from which LINK_OPEN_TIMEOUT
   * counts: on the offerer once it has the answer, on the answerer at the first
   * check it receives, so that a device showing its answer waits (DR-04).
   */
  linkChecking(link: LinkId): void;
  linkOpen(link: LinkId): void;
  message(link: LinkId, bytes: Uint8Array): void;
  linkClosed(link: LinkId): void;
}

/** Port: the links between devices (WebRTC data channels in the browser). */
export interface Transport {
  createOffer(): Promise<Opened>;
  acceptOffer(description: string): Promise<Opened>;
  acceptAnswer(link: LinkId, description: string): void;
  send(link: LinkId, bytes: Uint8Array): void;
  close(link: LinkId): void;
  /**
   * Whether this device's offers carry a local address, not only `.local`
   * names, learnt from a throwaway offer that opens no link (DR-02).
   */
  publishesRealAddress(): Promise<boolean>;
  listen(listener: TransportListener): void;
}
