/**
 * The failures that a handshake explains (SC-12 to SC-16): ownMustUpdate,
 * this device must update Qrew, otherMustUpdate, the other device must
 * (SC-13); sessionFull, the leader's JoinRefused with full (SC-12);
 * otherSession, a JoinRefused that names another session to a returner (SC-24);
 * fullAfterMerge, a member refused over the app's maximum when two groups
 * are linked again, with no handshake under way too (SC-28);
 * linkClosedBeforeJoining, the newcomer's QR link closed before Welcome
 * (SC-14); the camera failures on any device (SC-14, SC-16); a local
 * network denied (SC-14); a link that did not open after a role swap (SC-15).
 */
export type HandshakeFailure =
  | 'cameraDenied'
  | 'cameraMissing'
  | 'inAppBrowser'
  | 'linkFailedAfterSwap'
  | 'linkClosedBeforeJoining'
  | 'localNetworkDenied'
  | 'ownMustUpdate'
  | 'otherMustUpdate'
  | 'encodingImpossible'
  | 'sessionFull'
  | 'otherSession'
  | 'fullAfterMerge';
