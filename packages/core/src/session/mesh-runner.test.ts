import { describe, expect, it, vi } from 'vitest';
import { Epoch } from '../domain/epoch.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { encodeUtf8 } from '../protocol/utf8.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MeshRunner } from './mesh-runner.ts';

const ben = new ParticipantId(new Uint8Array(16).fill(2));
const link = { value: 1 };

describe('MeshRunner', () => {
  it('numbers the messages it sends, from 1', () => {
    const { transport } = new FakeWorld().device('Ben', 1);
    const send = vi.spyOn(transport, 'send');
    const mesh = new MeshRunner(transport, () => undefined);
    const message = { t: 'JoinRequest', body: { participant: ben, realAddress: false } } as const;
    mesh.send(link, ben, Epoch.FIRST, message);
    mesh.send(link, ben, Epoch.FIRST, message);
    const ids = send.mock.calls.map(([, bytes]) => JSON.parse(String.fromCharCode(...bytes)).id);
    expect(ids).toEqual([1, 2]);
  });

  it('Protocol, Transport and encoding: drops and counts a message that fails validation, and gives the others', () => {
    const received: string[] = [];
    const mesh = new MeshRunner(new FakeWorld().device('Ana', 1).transport, (_, envelope) =>
      received.push(envelope.t),
    );
    mesh.message(link, encodeUtf8('{"v":1}'));
    expect(mesh.droppedMessages).toBe(1);
    const join = { v: 1, t: 'JoinRequest', id: 1, from: 'AgICAgICAgICAgICAgICAg', e: 1 };
    mesh.message(
      link,
      encodeUtf8(JSON.stringify({ ...join, body: { participant: join.from, realAddress: false } })),
    );
    expect(received).toEqual(['JoinRequest']);
    expect(mesh.droppedMessages).toBe(1);
  });
});
