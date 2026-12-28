/** A link of this device, as the transport names it. */
export interface LinkId {
  readonly value: number;
}

/**
 * Why a link did not open (SC-14, R-15): the browser denied local network
 * access, or the connectivity checks failed for any other reason.
 */
export type LinkFailure = 'checksFailed' | 'localNetworkDenied';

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
  /** The link's checks failed before it opened, with why (ICE failed). */
  linkFailed(link: LinkId, reason: LinkFailure): void;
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
  /**
   * Why the link did not open, asked once LINK_OPEN_TIMEOUT has passed: a
   * denied local network, or failed checks (design README, Local network
   * access denied).
   */
  whyNotOpen(link: LinkId): Promise<LinkFailure>;
  listen(listener: TransportListener): void;
}
