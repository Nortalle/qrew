/**
 * The failures that a handshake explains (SC-12 to SC-16): ownMustUpdate,
 * this device must update Qrew, otherMustUpdate, the other device must
 * (SC-13); sessionFull, the leader's JoinRefused with full (SC-12). The
 * others come with slice 5b.
 */
export type HandshakeFailure =
  | 'cameraDenied'
  | 'cameraMissing'
  | 'inAppBrowser'
  | 'linkFailedAfterSwap'
  | 'localNetworkDenied'
  | 'ownMustUpdate'
  | 'otherMustUpdate'
  | 'encodingImpossible'
  | 'sessionFull';
