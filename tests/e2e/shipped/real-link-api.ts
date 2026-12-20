/** The test page's object: one side of a real WebRTC link, driven by the test (ADR-0016). */
export interface RealLinkApi {
  /** The compact form of a new offer, as base64url text. */
  offer(): Promise<string>;
  /** Answers the compact form of an offer, and gives the compact form of the answer. */
  answer(offer: string): Promise<string>;
  complete(answer: string): void;
  isOpen(): boolean;
  send(text: string): void;
  received(): readonly string[];
  /** The address families of the last compact form made: whether `.local` names were used. */
  families(): readonly string[];
}

declare global {
  interface Window {
    qrewRealLink: RealLinkApi;
  }
}
