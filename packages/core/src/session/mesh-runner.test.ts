import { describe, expect, it, vi } from 'vitest';
import { Epoch } from '../domain/epoch.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import type { Envelope } from '../protocol/codec.ts';
import { encodeUtf8 } from '../protocol/utf8.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MeshRunner } from './mesh-runner.ts';

const ben = new ParticipantId(new Uint8Array(16).fill(2));
const chloe = new ParticipantId(new Uint8Array(16).fill(3));
const dan = new ParticipantId(new Uint8Array(16).fill(4));
const link = { value: 1 };
const join = { t: 'JoinRequest', body: { participant: ben, realAddress: false } } as const;

/** A mesh runner on Ben's fake transport, which records what it receives. */
function bensMesh(self: ParticipantId | null = ben) {
  const { transport } = new FakeWorld().device('Ben', 1);
  const received: Envelope[] = [];
  const mesh = new MeshRunner(transport, {
    self: () => self ?? undefined,
    epoch: () => Epoch.FIRST,
    received: (_, envelope) => received.push(envelope),
  });
  return { mesh, received, sent: vi.spyOn(transport, 'send') };
}

/** The link, the identifier and the receiver of each message sent. */
const sentJson = (sent: ReturnType<typeof bensMesh>['sent']) =>
  sent.mock.calls.map(([to, bytes]) => {
    const { id, to: receiver } = JSON.parse(String.fromCharCode(...bytes));
    return { link: to.value, id, to: receiver };
  });

describe('MeshRunner', () => {
  it('numbers the messages it sends, from 1', () => {
    const { mesh, sent } = bensMesh();
    mesh.send(link, join);
    mesh.send(link, join);
    expect(sentJson(sent).map(({ id }) => id)).toEqual([1, 2]);
  });

  it('sends nothing before this device has a participant identifier', () => {
    const { mesh, sent } = bensMesh(null);
    mesh.send(link, join);
    mesh.broadcast(join);
    expect(sent).not.toHaveBeenCalled();
  });

  it('broadcasts one message, under one identifier, to each known peer but the one left out', () => {
    const { mesh, sent } = bensMesh();
    for (const value of [1, 2, 3, 4]) mesh.linkOpen({ value });
    mesh.identify({ value: 1 }, chloe);
    mesh.identify({ value: 2 }, dan);
    mesh.identify({ value: 3 }, ben);
    mesh.broadcast(join, ben);
    expect(sentJson(sent).map(({ link: to, id }) => [to, id])).toEqual([
      [1, 1],
      [2, 1],
    ]);
    expect(mesh.peerOf({ value: 2 })?.compare(dan)).toBe(0);
    expect(mesh.peerOf({ value: 4 })).toBeUndefined();
  });

  it('names the receiver of a message sent to one participant', () => {
    const { mesh, sent } = bensMesh();
    mesh.send(link, join, dan);
    expect(sentJson(sent)[0]?.to).toBe('BAQEBAQEBAQEBAQEBAQEBA');
  });

  it('knows no peer on a link that is not open', () => {
    const { mesh } = bensMesh();
    mesh.identify(link, chloe);
    expect(mesh.peerOf(link)).toBeUndefined();
  });

  it('Protocol: Transport and encoding: drops and counts a message that fails validation, and gives the others', () => {
    const { mesh, received } = bensMesh();
    mesh.message(link, encodeUtf8('{"v":1}'));
    expect(mesh.droppedMessages).toBe(1);
    const head = { v: 1, t: 'JoinRequest', id: 1, from: 'AgICAgICAgICAgICAgICAg', e: 1 };
    mesh.message(
      link,
      encodeUtf8(JSON.stringify({ ...head, body: { participant: head.from, realAddress: false } })),
    );
    expect(received.map(({ t }) => t)).toEqual(['JoinRequest']);
    expect(mesh.droppedMessages).toBe(1);
  });
});
