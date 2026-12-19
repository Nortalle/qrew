"""Four scenes: the common mesh, then models 3, 4 and 5 of the topology study
(docs/platform/00-framing/topology-study.md)."""
from manim import Create, FadeIn, FadeOut, LEFT, RIGHT, Square, VGroup

from base import (
    BLUE, DIM, GREEN, INK, ORANGE, POS, PURPLE, Phone, TopologyScene, pill, text,
)


def qr_icon():
    """A small stylized QR code, drawn with squares (no glyph involved)."""
    cells = [(0, 0), (0, 1), (1, 0), (2, 2), (1, 2), (2, 0), (0, 2), (3, 1), (3, 3),
             (1, 3), (2, 3)]
    g = VGroup(*[Square(0.09, fill_color=INK, fill_opacity=1, stroke_width=0)
                 .move_to([0.1 * x, -0.1 * y, 0]) for x, y in cells])
    frame = Square(0.52, stroke_color=INK, stroke_width=3).move_to(g)
    return VGroup(frame, g)


class Mesh(TopologyScene):
    title_text = "Common ground: one scan per newcomer"

    def construct(self):
        self.build(names="ABC")
        self.say("Three devices are already connected to each other.")
        d = Phone("D").move_to(POS["D"])
        self.phones["D"] = d
        qr = qr_icon().scale(1.8).next_to(self.phones["A"], LEFT, buff=0.3)
        self.act(FadeIn(d), FadeIn(qr))
        self.say("D arrives and scans the QR code of any member, here A.")
        self.act(Create(self.make_edge("A", "D")), FadeOut(qr))
        self.say("This first link is the only one that needs the camera.")
        self.send([("B", "A", "offer B", BLUE)], run_time=0.9)
        self.send([("A", "D", "offer B", BLUE)], run_time=0.9)
        self.say("A forwards B's offer to D over the open channel.")
        self.send([("D", "A", "answer D", GREEN)], run_time=0.9)
        self.send([("A", "B", "answer D", GREEN)], run_time=0.9)
        self.act(Create(self.make_edge("B", "D")))
        self.say("D's answer goes back the same way: B and D are linked.")
        self.send([("C", "A", "offer C", BLUE)], run_time=0.6)
        self.send([("A", "D", "offer C", BLUE)], run_time=0.6)
        self.send([("D", "A", "answer D", GREEN)], run_time=0.6)
        self.send([("A", "C", "answer D", GREEN)], run_time=0.6)
        self.act(Create(self.make_edge("C", "D")))
        self.say("Forwarded handshakes take milliseconds, with no scan.")
        self.say("Anyone can let a newcomer in. Everyone is linked.")
        self.say("The models differ in how the copies stay equal.", extra=0.5)
        self.outro()


class Leader(TopologyScene):
    title_text = "Model 3: mesh with an elected leader"

    def construct(self):
        self.build(panel_title="log", panel_lines=[])
        lead = self.badge("A", "leader", ORANGE)
        self.act(FadeIn(lead))
        self.say("A is the leader: every action goes through it.")
        self.send([("C", "A", "X: centre", BLUE)])
        self.say("C proposes an action: X plays the centre cell.")
        ok = text("rules OK", size=22, color=GREEN, bold=True).next_to(self.phones["A"], RIGHT, buff=0.15)
        self.act(FadeIn(ok), run_time=0.5)
        self.say("The leader checks the rules, then numbers the action #1.")
        self.act(FadeOut(ok), run_time=0.3)
        self.send([("A", n, "#1", BLUE) for n in "BCD"])
        self.act(*[self.set_panel(n, "log", ["#1 X centre"]) for n in "ABCD"], run_time=0.6)
        self.say("Everyone applies #1: all copies stay the same.")
        for _ in range(2):
            self.send([("A", n, "beat", DIM) for n in "BCD"], run_time=0.7)
        self.say("The leader also sends a heartbeat every second.")
        self.act(*self.down("A"), FadeOut(lead))
        self.say("A goes silent: its tab went to the background.")
        self.say("After a few seconds without heartbeats, the group acts.")
        lead_b = self.badge("B", "leader, epoch 2", ORANGE)
        self.act(FadeIn(lead_b))
        self.say("The oldest member left, B, becomes leader of epoch 2.")
        self.say("No vote and no new scan. Old-epoch messages are refused.")
        self.act(*self.up("A"))
        self.say("A comes back and simply follows the new leader.")
        self.act(*self.split())
        lead_a = self.badge("A", "leader, epoch 3", ORANGE)
        self.act(FadeIn(lead_a))
        self.say("Now the Wi-Fi splits the group. The left half elects A.")
        self.send([("D", "A", "O: corner", PURPLE)], run_time=0.8)
        self.send([("A", "D", "#2", PURPLE)], run_time=0.8)
        self.send([("C", "B", "O: edge", GREEN)], run_time=0.8)
        self.send([("B", "C", "#2", GREEN)], run_time=0.8)
        self.act(*[self.set_panel(n, "log", ["#1 X centre", "#2 O corner"]) for n in "AD"],
                 *[self.set_panel(n, "log", ["#1 X centre", "#2 O edge"]) for n in "BC"],
                 run_time=0.6)
        self.say("Each half accepts a different #2: the logs diverge.")
        self.act(*self.heal(), FadeOut(lead_b))
        anims = [self.strike(self.panels[n][1][2]) for n in "BC"]
        self.act(*anims, run_time=0.6)
        self.say("When they reconnect, one branch wins. The other is lost.")
        self.say("Strong rules, simple apps. Weak spots: splits, false alarms.", extra=0.5)
        self.outro()


class OrderedLog(TopologyScene):
    title_text = "Model 4: no leader, an ordered event log"

    def construct(self):
        self.build(panel_title="log, sorted by clock", panel_lines=[])
        self.say("No leader: every device broadcasts its own actions.")
        self.say("Each action carries a logical clock and its author.")
        moves = [("C", "A", "5,C", BLUE, 0.9), ("D", "A", "5,D", PURPLE, 0.5),
                 ("C", "B", "5,C", BLUE, 0.5), ("D", "B", "5,D", PURPLE, 0.9),
                 ("C", "D", "5,C", BLUE, 0.7), ("D", "C", "5,D", PURPLE, 0.7)]
        self.send(moves, run_time=1.6)
        self.act(self.set_panel("A", "arrival order", ["5,D", "5,C"]),
                 self.set_panel("B", "arrival order", ["5,C", "5,D"]),
                 self.set_panel("C", "arrival order", ["5,C", "5,D"]),
                 self.set_panel("D", "arrival order", ["5,D", "5,C"]), run_time=0.6)
        self.say("C and D act at the same time; arrival orders differ.")
        self.act(*[self.set_panel(n, "log, sorted by clock", ["5,C", "5,D"]) for n in "ABCD"],
                 run_time=0.8)
        self.say("Sorting by clock, then name, gives one order for all.")
        self.say("But an action with an earlier clock may still be coming.")
        self.act(*self.down("D"))
        self.act(*[self.set_panel(n, "log, sorted by clock",
                                  ["5,C", "5,D", text("waiting for D", size=22, color=ORANGE, bold=True)])
                   for n in "ABC"], run_time=0.6)
        self.say("Pessimistic way: apply only once everyone has spoken.")
        self.say("One silent phone, and nobody can move on.", extra=0.3)
        self.act(*self.up("D"))
        self.act(*[self.set_panel(n, "log, sorted by clock", ["5,C", "5,D"]) for n in "ABCD"],
                 run_time=0.5)
        self.say("Optimistic way: apply at once, repair later if needed.")
        self.send([("A", n, "6,A take corner", BLUE) for n in "BCD"], run_time=1.0)
        self.act(*[self.set_panel(n, "log, sorted by clock", ["5,C", "5,D", "6,A take corner"])
                   for n in "ABCD"], run_time=0.5)
        self.say("A takes the corner, and everyone applies it immediately.")
        self.send([("B", n, "4,B take corner", GREEN) for n in "ACD"], run_time=1.4)
        self.act(*[self.set_panel(n, "log, replayed",
                                  ["4,B take corner", "5,C", "5,D", "6,A take corner"])
                   for n in "ABCD"], run_time=0.8)
        self.say("B's older action arrives late: it took the corner first.")
        self.act(*[self.strike(self.panels[n][1][4]) for n in "ABCD"], run_time=0.6)
        self.say("Replay in order: A's move becomes invalid and is undone.")
        self.say("No leader to lose. Weak spots: blocking or undone moves.", extra=0.5)
        self.outro()


class Crdt(TopologyScene):
    title_text = "Model 5: no leader, CRDTs"

    def counter(self, a, b, c, d):
        return ["A%d B%d C%d D%d" % (a, b, c, d), "total = %d" % (a + b + c + d)]

    def construct(self):
        self.build(panel_title="shared counter", panel_lines=self.counter(0, 0, 0, 0))
        self.say("Each device counts its own clicks in its own slot.")
        plus = pill("+1", BLUE).next_to(self.phones["A"], RIGHT, buff=0.15)
        self.act(FadeIn(plus), self.set_panel("A", "shared counter", self.counter(1, 0, 0, 0)))
        self.act(FadeOut(plus), run_time=0.3)
        self.send([("A", n, "A1", BLUE) for n in "BCD"])
        self.act(*[self.set_panel(n, "shared counter", self.counter(1, 0, 0, 0)) for n in "BCD"],
                 run_time=0.5)
        self.say("Updates go to everyone. The value is the slots' sum.")
        self.act(*self.split())
        self.say("The Wi-Fi splits the group. Both halves keep working.")
        self.act(self.set_panel("A", "shared counter", self.counter(2, 0, 0, 0)), run_time=0.5)
        self.send([("A", "D", "A2", BLUE)], run_time=0.8)
        self.act(self.set_panel("D", "shared counter", self.counter(2, 0, 0, 0)), run_time=0.5)
        self.act(self.set_panel("B", "shared counter", self.counter(1, 1, 0, 0)), run_time=0.5)
        self.act(self.set_panel("C", "shared counter", self.counter(1, 0, 1, 0)), run_time=0.5)
        self.send([("B", "C", "B1", GREEN), ("C", "B", "C1", PURPLE)], run_time=0.8)
        self.act(*[self.set_panel(n, "shared counter", self.counter(1, 1, 1, 0)) for n in "BC"],
                 run_time=0.5)
        self.say("Left sees 2, right sees 3. Nobody waits, nobody blocks.")
        self.act(*self.heal())
        self.send([("A", "B", "A2", BLUE), ("B", "A", "B1 C1", GREEN),
                   ("D", "C", "A2", BLUE), ("C", "D", "B1 C1", GREEN)], run_time=1.0)
        self.act(*[self.set_panel(n, "shared counter", self.counter(2, 1, 1, 0)) for n in "ABCD"],
                 run_time=0.8)
        self.say("Merge keeps the maximum of each slot: everyone sees 4.")
        self.say("Any order, any repetition: the copies always converge.")
        self.act(*[self.set_panel(n, "tic-tac-toe cell", ["empty"]) for n in "ABCD"], run_time=0.6)
        self.say("Now a rule: a cell can only have one owner.")
        self.act(*self.split())
        self.act(self.set_panel("A", "tic-tac-toe cell", ["X (A)"]),
                 self.set_panel("B", "tic-tac-toe cell", ["O (B)"]), run_time=0.6)
        self.say("Split again: A and B both take the same cell.")
        self.act(*self.heal())
        self.act(*[self.set_panel(n, "tic-tac-toe cell", ["X (A)", "O (B)"]) for n in "ABCD"],
                 run_time=0.6)
        self.act(*[self.strike(self.panels[n][1][2]) for n in "ABCD"], run_time=0.6)
        self.say("The merge keeps one claim. B's move silently disappears.")
        self.say("Rules like this need coordination: a CRDT cannot give it.")
        self.say("In strict turns, causal delivery avoids this case.")
        self.say("Always available, self-healing. Weak spot: global rules.", extra=0.5)
        self.outro()
