"""Recap of the platform work so far, in four scenes: the framing, the
decisions, the feasibility spike, and the handshake flow with what comes next.
Sources: docs/platform/00-framing/ (README, scope, risks, spike) and
docs/decisions/."""
import numpy as np
from manim import (
    DOWN, LEFT, RIGHT, UP, Arrow, Create, FadeIn, FadeOut, GrowArrow, Line,
    RoundedRectangle, VGroup, WHITE,
)

from base import (
    BLUE, DIM, FAINT, GREEN, INK, ORANGE, POS, PURPLE, Phone, TopologyScene,
    pill, text,
)
from topology import qr_icon

POS["P"] = np.array([-2.6, 1.0, 0])
POS["N"] = np.array([2.6, 1.0, 0])


def card(title, lines, color=INK, width=3.6, size=22):
    """A framed card: a bold title and a few short lines."""
    rows = [text(title, size=size + 4, color=color, bold=True)]
    rows += [text(s, size=size) for s in lines]
    body = VGroup(*rows).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
    frame = RoundedRectangle(corner_radius=0.12, width=max(width, body.width + 0.4),
                             height=body.height + 0.4, stroke_color=color, stroke_width=3,
                             fill_color=WHITE, fill_opacity=1)
    body.move_to(frame).align_to(frame, LEFT).shift(RIGHT * 0.2)
    return VGroup(frame, body)


class RecapScene(TopologyScene):
    def title(self):
        t = text(self.title_text, size=40, bold=True).move_to([0, 3.5, 0])
        self.add(t)
        return t

    def clear_stage(self, *mobs):
        self.act(*[FadeOut(m) for m in mobs], run_time=0.5)


class Framing(RecapScene):
    title_text = "Qrew so far: the framing"

    def construct(self):
        self.title()
        a = Phone("A").move_to([-2.4, 1.0, 0])
        b = Phone("B").move_to([2.4, 1.0, 0])
        wifi = text("same Wi-Fi, no server", size=24, color=DIM, bold=True).move_to([0, -0.4, 0])
        link = Line(a.get_right(), b.get_left(), stroke_color=FAINT, stroke_width=5)
        qr = qr_icon().scale(1.6).next_to(a, LEFT, buff=0.3)
        self.act(FadeIn(a), FadeIn(b), FadeIn(wifi))
        self.say("Qrew links nearby devices on the same Wi-Fi, with no server.")
        self.act(FadeIn(qr))
        self.say("Two devices connect by scanning QR codes.")
        self.act(Create(link), FadeOut(qr))
        self.say("Apps then run peer to peer, over WebRTC data channels.")
        ttt = pill("first app: tic-tac-toe", BLUE).move_to([0, 2.3, 0])
        lang = pill("English, then French", PURPLE).move_to([0, -1.3, 0])
        self.act(FadeIn(ttt), FadeIn(lang))
        self.say("The first app, tic-tac-toe, validates the platform.")
        self.clear_stage(a, b, wifi, link, ttt, lang)

        steps = ["produce", "review", "show", "validate", "commit"]
        boxes = VGroup(*[pill(s, INK if i != 1 else ORANGE) for i, s in enumerate(steps)])
        boxes.arrange(RIGHT, buff=0.7).move_to([0, 1.6, 0])
        arrows = VGroup(*[Arrow(boxes[i].get_right(), boxes[i + 1].get_left(), buff=0.08,
                                stroke_color=DIM, stroke_width=4, max_tip_length_to_length_ratio=0.3)
                          for i in range(len(steps) - 1)])
        self.act(FadeIn(boxes), *[GrowArrow(x) for x in arrows], run_time=1.0)
        self.say("Every step follows one loop, and nothing is skipped.")
        note = text("a separate reviewer, with only the deliverable and a skill",
                    size=24, color=ORANGE).next_to(boxes, DOWN, buff=0.35)
        self.act(FadeIn(note))
        self.say("A separate subagent reviews each deliverable with a skill.")
        self.clear_stage(note)

        cards = VGroup(
            card("Vision", ["goals G1 to G7", "success criteria K1 to K9"]),
            card("Scope", ["in, out, assumptions", "constraints C1 to C8"]),
            card("Risks", ["R-01 to R-17", "each with sources"]),
            card("Glossary", ["one word per idea", "no synonyms"]),
        ).arrange(RIGHT, buff=0.25).scale(0.82).move_to([0, -0.9, 0])
        self.act(FadeIn(cards, shift=UP * 0.2))
        self.say("Step 0 framed the platform: vision, scope, risks, words.")
        self.say("Docs, code and commits are in English; we talk in French.", extra=0.3)
        self.outro()


class Decisions(RecapScene):
    title_text = "The decisions"

    def construct(self):
        self.title()
        models = ["star: one host", "3 mesh + leader", "4 ordered log", "5 CRDTs"]
        row = VGroup(*[pill(m, DIM) for m in models]).arrange(RIGHT, buff=0.3).move_to([0, 2.1, 0])
        self.act(FadeIn(row))
        self.say("A study compared three ways to drop the single host.")
        chosen = pill("3 mesh + leader", ORANGE).move_to(row[1])
        self.act(FadeIn(chosen), *[row[i].animate.set_opacity(0.35) for i in (0, 2, 3)])
        self.say("Model 3 won: everyone is linked, one leader orders actions.")
        why = card("Why model 3", ["quizzes and a role-playing game", "need one fair order",
                                   "for simultaneous actions"], color=ORANGE, width=5.2)
        why.move_to([-3.3, -0.2, 0])
        fail = card("If the leader goes silent", ["the oldest member takes over",
                                                  "new epoch, no new scan"], color=GREEN, width=5.2)
        fail.move_to([3.3, -0.2, 0])
        self.act(FadeIn(why), FadeIn(fail))
        self.say("Future quizzes and an RPG need one fair order of actions.")
        self.say("If the leader goes silent, the oldest member takes over.")
        self.clear_stage(row, chosen, why, fail)

        adrs = [
            "0001 decisions as MADR files",
            "0002 Node.js 26 LTS, pinned",
            "0003 npm workspaces",
            "0004 Prettier",
            "0005 GitHub Actions CI",
            "0006 devcontainer",
            "0007 PlantUML rendered locally",
            "0008 Dependabot",
            "0009 actions lockfile",
            "0010 mesh with elected leader",
        ]
        col1 = VGroup(*[text(s, size=24) for s in adrs[:5]]).arrange(DOWN, aligned_edge=LEFT, buff=0.18)
        col2 = VGroup(*[text(s, size=24, color=ORANGE if s.startswith("0010") else INK, bold=s.startswith("0010"))
                        for s in adrs[5:]]).arrange(DOWN, aligned_edge=LEFT, buff=0.18)
        cols = VGroup(col1, col2).arrange(RIGHT, buff=1.0, aligned_edge=UP).move_to([0, 0.4, 0])
        self.act(FadeIn(cols, shift=UP * 0.2))
        self.say("Ten decision records, each with options and consequences.")
        self.say("Every stack choice is an ADR, and can be challenged.", extra=0.3)
        self.outro()


class Spike(RecapScene):
    title_text = "The feasibility spike, on real devices"

    def construct(self):
        self.title()
        devs = VGroup(
            card("Laptop", ["Debian 13", "Chrome 159"], width=3.0),
            card("Fairphone 3", ["Android 15", "Firefox 162"], width=3.0),
            card("Android phone", ["Chrome 159"], width=3.0),
        ).arrange(RIGHT, buff=0.5).move_to([0, 1.7, 0])
        self.act(FadeIn(devs))
        self.say("Throwaway code on GitHub Pages, tested on three devices.")

        qr = card("QR size", ["SDP of 716 to 1412 bytes", "reduced to 95 to 121 bytes",
                              "QR version 8 to 10"], color=GREEN, width=4.6)
        qr.move_to([0, -1.0, 0])
        self.act(FadeIn(qr))
        self.say("The connection data shrinks to fit one small QR code.")
        self.clear_stage(qr)

        bad = card("Offer with .local names only", ["Firefox answers", "fails after 5 s: 2 of 2"],
                   color=ORANGE, width=5.0).move_to([-3.2, -1.0, 0])
        good = card("Offer with local addresses", ["link opens: 3 of 3",
                                                   "even 41 s later"], color=GREEN, width=5.0)
        good.move_to([3.2, -1.0, 0])
        self.act(FadeIn(bad))
        self.say("Hidden .local names never resolved: Firefox gave up.")
        self.act(FadeIn(good))
        self.say("With local addresses in the offer, the link always opened.")
        self.say("Chrome shows local addresses once the camera is allowed.")
        self.clear_stage(devs, bad, good)

        res = VGroup(
            card("Forwarded handshake", ["0.4 to 0.5 s", "no scan"], color=GREEN, width=3.7),
            card("Load, 7 links", ["median 28 to 32 ms", "0 messages lost"], color=GREEN, width=3.7),
            card("Background", ["link survives 46 s", "but goes silent"], color=ORANGE, width=3.7),
        ).arrange(RIGHT, buff=0.35).move_to([0, 0.9, 0])
        self.act(FadeIn(res, shift=UP * 0.2))
        self.say("Forwarded handshakes and load passed easily.")
        self.say("A page in the background keeps its link but stops talking.")
        todo = text("Not tested yet: Safari, iOS camera app, hotspot.", size=28,
                    color=DIM, bold=True).move_to([0, -1.2, 0])
        self.act(FadeIn(todo))
        self.say("Those stay open risks, to test in Step 6.", extra=0.3)
        self.outro()


class Next(RecapScene):
    title_text = "Decision D-10, then what comes next"

    def construct(self):
        self.title()
        p = Phone("P").move_to(POS["P"])
        n = Phone("N").move_to(POS["N"])
        lp = text("in the session", size=22, color=DIM).next_to(p, DOWN, buff=0.12)
        ln = text("newcomer", size=22, color=DIM).next_to(n, DOWN, buff=0.12)
        self.act(FadeIn(p), FadeIn(n), FadeIn(lp), FadeIn(ln))
        self.say("D-10 settles the first QR handshake between two devices.")
        cam = pill("camera on", PURPLE).next_to(p, UP, buff=0.12)
        self.act(FadeIn(cam))
        self.say("P starts its camera first, so its offer has local addresses.")
        self.send([("P", "N", "offer QR", BLUE)])
        self.say("P shows the offer; N scans it, or opens it from its camera app.")
        self.send([("N", "P", "answer QR", GREEN)])
        link = Line(p.get_right(), n.get_left(), stroke_color=FAINT, stroke_width=5)
        self.act(Create(link))
        self.say("N shows its answer; P scans it with the running camera.")
        swap = pill("failed? swap roles", ORANGE).move_to([0, 2.3, 0])
        self.act(FadeIn(swap))
        self.say("If the link fails, Qrew offers to swap roles.")
        self.say("Both devices need a usable camera: others are out of scope.")
        self.clear_stage(p, n, lp, ln, cam, link, swap)

        steps = [
            ("0", "Framing and spike", GREEN),
            ("1", "Requirements", ORANGE),
            ("2", "Analysis", DIM),
            ("3", "Mockups", DIM),
            ("4", "Design", DIM),
            ("5", "Test strategy", DIM),
            ("6", "Implementation, TDD", DIM),
            ("7", "Retrospective", DIM),
        ]
        rows = VGroup(*[VGroup(pill(k, c), text(name, size=26, color=INK if c != DIM else DIM))
                        .arrange(RIGHT, buff=0.25) for k, name, c in steps])
        rows.arrange(DOWN, aligned_edge=LEFT, buff=0.14).move_to([-2.2, 0.3, 0])
        done = text("done", size=24, color=GREEN, bold=True).next_to(rows[0], RIGHT, buff=0.4)
        nxt = text("next", size=24, color=ORANGE, bold=True).next_to(rows[1], RIGHT, buff=0.4)
        self.act(FadeIn(rows, shift=UP * 0.2), FadeIn(done), FadeIn(nxt))
        self.say("Step 0 is done. Next: user stories and Gherkin scenarios.")
        side = card("Step 1", ["user stories", "scenarios SC-01, SC-02, ...",
                               "joining follows D-10"], color=ORANGE, width=4.2)
        side.move_to([3.6, 0.6, 0])
        self.act(FadeIn(side))
        self.say("Then analysis, mockups, design, tests, and code in slices.")
        self.say("Each step goes through the same review loop.", extra=0.5)
        self.outro()
