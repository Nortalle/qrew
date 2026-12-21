import type { ParticipantId } from './participant-id.ts';

/** The participants that one member has a direct link with, as it tells them (LinkState). */
export interface LinkList {
  readonly owner: ParticipantId;
  readonly peers: readonly ParticipantId[];
}

interface Step {
  readonly node: ParticipantId;
  /** The participants after the start, up to and including node. */
  readonly path: readonly ParticipantId[];
}

/** The links between the members as one device knows them, from which it routes its messages (IN-04). */
export class Mesh {
  static readonly EMPTY = new Mesh([]);

  private constructor(readonly lists: readonly LinkList[]) {}

  /** The mesh once owner has a direct link with these peers, and with no other. */
  withLinks(owner: ParticipantId, peers: readonly ParticipantId[]): Mesh {
    const others = this.lists.filter((list) => list.owner.compare(owner) !== 0);
    return new Mesh([...others, { owner, peers }]);
  }

  /**
   * The relays from one participant to another: none for a direct link, else
   * those of the shortest path, through the relay with the highest seniority
   * between paths of equal length (message protocol, Relays); undefined when
   * no known link reaches it. Seniority is the membership list's order; a
   * participant not in it ranks after the members, by identifier, so that
   * every device computes the same route.
   */
  routeTo(
    from: ParticipantId,
    to: ParticipantId,
    seniority: readonly ParticipantId[],
  ): readonly ParticipantId[] | undefined {
    const rank = (id: ParticipantId) => {
      const at = seniority.findIndex((member) => member.compare(id) === 0);
      return at === -1 ? seniority.length : at;
    };
    const seen = [from];
    const queue: Step[] = [{ node: from, path: [] }];
    for (let step = queue.shift(); step !== undefined; step = queue.shift()) {
      const peers = this.peersOf(step.node).toSorted((a, b) => rank(a) - rank(b) || a.compare(b));
      for (const peer of peers) {
        if (peer.compare(to) === 0) return step.path;
        if (seen.some((known) => known.compare(peer) === 0)) continue;
        seen.push(peer);
        queue.push({ node: peer, path: [...step.path, peer] });
      }
    }
    return undefined;
  }

  private peersOf(owner: ParticipantId): readonly ParticipantId[] {
    return this.lists.find((list) => list.owner.compare(owner) === 0)?.peers ?? [];
  }
}
