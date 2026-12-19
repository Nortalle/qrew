"""Common scene for the topology videos (Manim Community 0.22).

Four devices (A, B, C, D) at the corners of a rectangle, the links between
them, one replica panel per device, a title and one caption at a time. A caption
is faded out while the next action plays, then the new caption stays on screen
long enough to be read. States are never shown by color alone: every token,
badge and panel also carries a word.
"""
import manimpango
import numpy as np
from manim import (
    BOLD, DOWN, LEFT, UP, Create, DashedLine, FadeIn, FadeOut, Line,
    ManimColor, ReplacementTransform, RoundedRectangle, Scene,
    SurroundingRectangle, Text, UpdateFromAlphaFunc, VGroup, WHITE,
)

FONT = "Atkinson Hyperlegible"
INK = ManimColor("#1A1A1A")
DIM = ManimColor("#767676")
FAINT = ManimColor("#D4D4D4")
ORANGE = ManimColor("#C2410C")
GREEN = ManimColor("#047857")
BLUE = ManimColor("#0072B2")
PURPLE = ManimColor("#6D28D9")

if FONT not in manimpango.list_fonts():
    raise SystemExit(f"Missing font: {FONT}. Pango would replace it silently.")

POS = {
    "A": np.array([-2.4, 1.55, 0]),
    "B": np.array([2.4, 1.55, 0]),
    "C": np.array([2.4, -1.35, 0]),
    "D": np.array([-2.4, -1.35, 0]),
}
PANEL_X = 5.05
PHONE_W, PHONE_H = 0.95, 1.3
TITLE_Y = 3.5
CAPTION_Y = -3.2
CAPTION_SIZE = 34
PANEL_SIZE = 24
MAX_WIDTH = 12.8


def reading_time(sentence):
    return 0.8 + 0.25 * len(sentence.split())


def text(s, size=PANEL_SIZE, color=INK, bold=False):
    return Text(s, font=FONT, color=color, font_size=size, weight=BOLD if bold else "NORMAL")


def pill(label, color):
    t = text(label, size=22, color=WHITE, bold=True)
    box = RoundedRectangle(corner_radius=0.14, width=t.width + 0.3, height=t.height + 0.22,
                           fill_color=color, fill_opacity=1, stroke_width=0)
    t.move_to(box)
    return VGroup(box, t)


class Phone(VGroup):
    def __init__(self, name, **kw):
        super().__init__(**kw)
        body = RoundedRectangle(corner_radius=0.16, width=PHONE_W, height=PHONE_H,
                                stroke_color=INK, stroke_width=4,
                                fill_color=WHITE, fill_opacity=1)
        notch = Line([-0.15, PHONE_H / 2 - 0.12, 0], [0.15, PHONE_H / 2 - 0.12, 0],
                     stroke_color=INK, stroke_width=4)
        label = text(name, size=44, bold=True)
        self.add(body, notch, label)
        self.name = name


class TopologyScene(Scene):
    title_text = ""

    def setup(self):
        self.camera.background_color = WHITE
        self.caption_mob = None
        self.phones, self.edges, self.panels, self.marks = {}, {}, {}, {}

    # --- building -------------------------------------------------------
    def build(self, names="ABCD", edges=True, panel_title=None, panel_lines=None):
        title = text(self.title_text, size=40, bold=True).move_to([0, TITLE_Y, 0])
        self.add(title)
        if edges:
            for i, a in enumerate(names):
                for b in names[i + 1:]:
                    self.add(self.make_edge(a, b))
        for n in names:
            p = Phone(n).move_to(POS[n])
            self.phones[n] = p
            self.add(p)
        if panel_title is not None:
            for n in names:
                self.panels[n] = self.make_panel(n, panel_title, panel_lines or [])
                self.add(self.panels[n])

    def make_edge(self, a, b, dashed=False):
        key = tuple(sorted((a, b)))
        cls = DashedLine if dashed else Line
        e = cls(POS[key[0]], POS[key[1]], stroke_color=FAINT, stroke_width=5)
        e.set_z_index(-1)
        self.edges[key] = e
        return e

    def make_panel(self, n, title, lines):
        rows = [text(title, size=20, color=DIM, bold=True)]
        rows += [text(s) if isinstance(s, str) else s for s in lines]
        body = VGroup(*rows).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
        frame = SurroundingRectangle(body, buff=0.18, corner_radius=0.1,
                                     stroke_color=DIM, stroke_width=2)
        frame.stretch_to_fit_width(max(frame.width, 2.4))
        body.align_to(frame, LEFT).shift([0.18, 0, 0])
        g = VGroup(frame, body)
        x = -PANEL_X if POS[n][0] < 0 else PANEL_X
        return g.move_to([x, POS[n][1], 0])

    # --- captions -------------------------------------------------------
    def say(self, sentence, extra=0.0):
        new = text(sentence, size=CAPTION_SIZE)
        if new.width > MAX_WIDTH:
            raise ValueError(f"Caption too long ({new.width:.1f}): {sentence}")
        new.move_to([0, CAPTION_Y, 0])
        anims = [FadeIn(new)]
        if self.caption_mob is not None:
            anims.append(FadeOut(self.caption_mob))
        self.play(*anims, run_time=0.3)
        self.caption_mob = new
        self.wait(reading_time(sentence) + extra)

    def act(self, *anims, run_time=0.8):
        """Play an action, fading the current caption out at the same time."""
        anims = [a for a in anims if a is not None]
        if self.caption_mob is not None:
            anims.append(FadeOut(self.caption_mob))
            self.caption_mob = None
        if anims:
            self.play(*anims, run_time=run_time)

    # --- messages -------------------------------------------------------
    def send(self, moves, run_time=1.2):
        """moves: list of (src, dst, label, color[, share]). Each token travels
        from src to dst; share (0 to 1) is the fraction of run_time it takes,
        so tokens sent together can arrive in different orders."""
        tokens = []
        for m in moves:
            src, dst, label, color = m[:4]
            share = m[4] if len(m) > 4 else 1.0
            tok = pill(label, color).move_to(POS[src])
            tok.set_z_index(5)
            tokens.append((tok, POS[src], POS[dst], share))
            self.add(tok)

        def mover(start, end, share):
            def update(mob, alpha):
                s = np.clip(alpha / share, 0, 1)
                s = s * s * (3 - 2 * s)
                mob.move_to(start + s * (end - start))
            return update

        anims = [UpdateFromAlphaFunc(t, mover(a, b, s)) for t, a, b, s in tokens]
        self.act(*anims, run_time=run_time)
        self.play(*[FadeOut(t) for t, *_ in tokens], run_time=0.2)

    # --- state changes (return animations) -------------------------------
    def set_panel(self, n, title, lines):
        new = self.make_panel(n, title, lines)
        old = self.panels[n]
        self.panels[n] = new
        return ReplacementTransform(old, new)

    def badge(self, n, label, color):
        b = pill(label, color).next_to(self.phones[n], UP, buff=0.12)
        return b

    def down(self, n):
        """The device goes silent: faded, with the word 'silent' under it."""
        tag = text("silent", size=22, color=DIM, bold=True).next_to(self.phones[n], DOWN, buff=0.1)
        self.marks[n] = tag
        anims = [self.phones[n].animate.set_opacity(0.25), FadeIn(tag)]
        for key, e in self.edges.items():
            if n in key:
                anims.append(e.animate.set_stroke(opacity=0.25))
        return anims

    def up(self, n):
        anims = [self.phones[n].animate.set_opacity(1)]
        if n in self.marks:
            anims.append(FadeOut(self.marks.pop(n)))
        for key, e in self.edges.items():
            if n in key:
                anims.append(e.animate.set_stroke(opacity=1))
        return anims

    def split(self):
        """The Wi-Fi splits the group: A and D on the left, B and C on the right."""
        wall = DashedLine([0, 2.75, 0], [0, -2.35, 0], stroke_color=INK, stroke_width=6,
                          dash_length=0.2)
        tag = text("network split", size=22, color=INK, bold=True).next_to(wall, UP, buff=0.05)
        self.wall = VGroup(wall, tag)
        anims = [Create(wall), FadeIn(tag)]
        for key, e in self.edges.items():
            if (POS[key[0]][0] < 0) != (POS[key[1]][0] < 0):
                anims.append(e.animate.set_stroke(opacity=0.12))
        return anims

    def heal(self):
        anims = [FadeOut(self.wall)]
        for e in self.edges.values():
            anims.append(e.animate.set_stroke(opacity=1))
        return anims

    def strike(self, mob, color=ORANGE):
        return Create(Line(mob.get_left() + LEFT * 0.05, mob.get_right() + np.array([0.05, 0, 0]),
                           stroke_color=color, stroke_width=5))

    def outro(self):
        self.act(run_time=0.4)
        self.wait(0.6)
