import type { AppContract, AppParticipant, Json } from '@qrew/sdk';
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
}
