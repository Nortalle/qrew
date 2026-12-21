import type { AppContract, AppParticipant, Json } from '@qrew/sdk';
import type { Action } from '../domain/action.ts';
import type { AppJson } from '../domain/app-json.ts';
import { AppLimits } from '../domain/app-limits.ts';
import type { AppStep } from '../domain/app-step.ts';
import type { Participant } from '../domain/participant.ts';
import { toBase64Url } from '../protocol/base64url.ts';

/** Realizes the domain's AppStep with an app contract. */
export class AppAdapter implements AppStep {
  constructor(readonly app: AppContract<Json>) {}

  limits(): AppLimits {
    return new AppLimits(this.app.minParticipants, this.app.maxParticipants);
  }

  toAppParticipant(member: Participant): AppParticipant {
    return {
      id: toBase64Url(member.id.bytes),
      displayName: member.displayName.text,
      connected: member.status === 'connected',
    };
  }

  initialState(members: readonly Participant[]): AppJson {
    return this.app.initialState(members.map((member) => this.toAppParticipant(member)));
  }

  /** The app's rules, asked with the proposer as the app sees it; an action of no member is refused. */
  validate(state: AppJson, action: Action, members: readonly Participant[]): boolean {
    const proposer = members.find(({ id }) => id.compare(action.proposer) === 0);
    return (
      proposer !== undefined &&
      this.app.validate(state, action.payload, this.toAppParticipant(proposer))
    );
  }

  apply(state: AppJson, action: Action): AppJson {
    return this.app.apply(state, action.payload);
  }
}
