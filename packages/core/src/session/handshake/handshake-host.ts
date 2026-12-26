import type { GroupSummary } from '../../domain/group-summary.ts';
import type { Replica } from '../../domain/replica.ts';
import type { MessageCode } from '../view-state.ts';

/** What the handshake asks of the session logic. */
export interface HandshakeHost {
  changed(): void;
  /** Sound and vibration are on (DR-05). */
  feedbackOn(): boolean;
  /** This device's replica, once it is a member. */
  replica(): Replica | undefined;
  /** Tells a status message on the screen that comes next (SC-12). */
  announce(code: MessageCode, values: Readonly<Record<string, string>>): void;
  /**
   * A member that comes back through this QR handshake: the summary of the
   * group it comes from, which its JoinRequest carries and its merge starts
   * from (message protocol, Linking groups again, step 1).
   */
  returning(): GroupSummary | undefined;
  /** A merge is under way: a member that comes back starts no forwarded handshake until it decides. */
  merging(): boolean;
  /**
   * A new QR handshake starts on this device, not a later step of one on
   * screen: a merge decided against its own branch is abandoned first
   * (message protocol, Linking groups again, step 4).
   */
  starting(): void;
}
