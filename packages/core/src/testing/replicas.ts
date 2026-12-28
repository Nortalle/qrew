import { AppLimits } from '../domain/app-limits.ts';
import type { AppStep } from '../domain/app-step.ts';
import { DisplayName } from '../domain/display-name.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { fail } from './session-queries.ts';

/** Ana, who creates and leads the sessions of replicaOf. */
export const ana = new ParticipantId(new Uint8Array(16).fill(1));
const app: AppStep = {
  initialState: () => null,
  validate: () => true,
  apply: (state) => state,
  participantsChanged: (state) => state,
};
const name = (text: string) => DisplayName.of(text) ?? fail('expected a name');

/** Ana's session, Ana leading, with the members given after her, and the replica of one of them. */
export function replicaOf(self: ParticipantId, others: readonly ParticipantId[]): Replica {
  const created = Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(1, 8),
    new Participant(ana, name('Ana'), 'connected'),
    app,
  ).session;
  const session = others.reduce((current, id, at) => {
    const admitted = current.admit(id, name(`Member ${at}`), false, app);
    return typeof admitted === 'string' ? fail('expected an admission') : admitted.session;
  }, created);
  return Replica.welcome(self, session);
}
