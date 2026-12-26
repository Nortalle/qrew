export {
  type ConnectionData,
  type ConnectionKind,
  decodeConnectionData,
  encodeConnectionData,
  encodeRefusal,
  Impossible,
  Invalid,
  isCompatible,
  readVersions,
  type LinkData,
  type LinkKind,
  type ProtocolVersions,
  type RefusalData,
  toDescription,
  type UpdateSide,
  whoMustUpdate,
} from './protocol/connection-data.ts';
export type {
  Camera,
  CameraFailure,
  CameraListener,
  Frame,
  FrameKind,
  PreviewHandle,
} from './ports/camera.ts';
export type { Clock, TimerId } from './ports/clock.ts';
export type { Feedback, FeedbackKind } from './ports/feedback.ts';
export type { Language } from './domain/language.ts';
export type { Random } from './ports/random.ts';
export type { SavedRecord, Storage } from './ports/storage.ts';
export type {
  LinkFailure,
  LinkId,
  Opened,
  Transport,
  TransportListener,
} from './ports/transport.ts';
export type { Visibility, VisibilityListener } from './ports/visibility.ts';
export type { WakeLock } from './ports/wake-lock.ts';
/** The times that the tests and the end-to-end steps move the FakeClock by. */
export {
  ELECTION_WAIT,
  ENTRIES_WAIT,
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LEAVE_GRACE,
  LINK_OPEN_TIMEOUT,
  MAX_HISTORY,
  MAX_LOG,
  SILENCE_TIMEOUT,
} from './protocol/constants.ts';
export type { Ports } from './session/ports.ts';
export type { SessionApi, StateListener, Unsubscribe } from './session/session-api.ts';
export { SessionLogic } from './session/session-logic.ts';
export { CODE_NOT_READ_HINT, type GuidanceMessage } from './session/scan-guidance.ts';
export type { HandshakeFailure } from './domain/handshake-failure.ts';
export type {
  HandshakeSide,
  HandshakeView,
  MessageCode,
  ParticipantView,
  Screen,
  StatusMessage,
  ViewState,
} from './session/view-state.ts';
