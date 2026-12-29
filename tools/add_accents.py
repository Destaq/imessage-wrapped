"""Adds Central European letters to Bagel Fat One by combining its own letters and accents.
The font is under the SIL Open Font License, which allows this. Needs: pip install fonttools brotli
Usage: python3 add_accents.py in.woff2 out.woff2"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.misc.transform import Transform

f = TTFont(sys.argv[1]); cm = f.getBestCmap(); gs = f.getGlyphSet(); glyf = f["glyf"]
def box(ch):
    p = BoundsPen(gs); gs[cm[ord(ch)]].draw(p); return p.bounds
gap = 24    # the space the font itself leaves under the accent in "á"
C, A, R, D, U, O, M, K = "caron acute ring dot dacute ogonek macron cedilla".split()
want = {}
for mark, letters in {
    C: "ČC ĎD ĚE ŇN ŘR ŠS ŤT ŽZ čc ěe ňn řr šs žz", A: "ĽL ŔR ŃN ŚS ŹZ ĆC ŕr ńn śs źz ćc".replace("ĽL ", ""), R: "ŮU ůu", D: "ŻZ żz ĖE ėe",
    U: "ŐO ŰU őo űu", O: "ĄA ĘE ąa ęe", M: "ĀA ĒE ŌO ŪU āa ēe ōo ūu", K: "ŞS şs ȘS șs ȚT țt", "tick": "ďd ťt ľl ĽL", "bar": "ŁL łl"}.items():
    for pair in letters.split(): want[pair[0]] = (pair[1], mark)

def at(ch, cx, y, flipY=False, flipX=False, k=1.0, top=False):
    """Transform placing glyph `ch` centred on cx, with its lower (or upper) edge at y."""
    x0, y0, x1, y1 = box(ch)
    t = Transform(-k if flipX else k, 0, 0, -k if flipY else k, 0, 0)
    ys = sorted((t.transformPoint((0, y0))[1], t.transformPoint((0, y1))[1])); xm = t.transformPoint(((x0 + x1) / 2, 0))[0]
    return Transform(t[0], 0, 0, t[3], cx - xm, y - ys[1 if top else 0])

order = f.getGlyphOrder()[:]; made = []
for ch, (base, mark) in want.items():
    if ord(ch) in cm: continue
    x0, y0, x1, y1 = box(base); cx, up = (x0 + x1) / 2, y1 + gap; adv = f["hmtx"][cm[ord(base)]][0]
    parts = [(base, Transform())]
    if mark == C: parts.append(("\u02c6", at("\u02c6", cx, up, flipY=True)))
    elif mark == A: parts.append(("\u00b4", at("\u00b4", cx + 15, up)))
    elif mark == R: parts.append(("\u02da", at("\u02da", cx, up)))
    elif mark == D: parts.append((".", at(".", cx, up, k=.85)))
    elif mark == M: parts.append(("\u00af", at("\u00af", cx, up)))
    elif mark == U:
        w = (box("\u00b4")[2] - box("\u00b4")[0]) * .8
        parts += [("\u00b4", at("\u00b4", cx - w * .48, up, k=.86)), ("\u00b4", at("\u00b4", cx + w * .62, up, k=.86))]
    elif mark == K: parts.append(("\u00b8", at("\u00b8", cx, 12, top=True)))
    elif mark == O: parts.append(("\u00b8", at("\u00b8", x1 - (box("\u00b8")[2] - box("\u00b8")[0]) * .6, 14, flipX=True, top=True)))
    elif mark == "tick":
        q = box("'"); w = (q[2] - q[0]) * .8
        inside = base == "L"
        parts.append(("'", at("'", (x1 - w * .2) if inside else x1 + w * .55 + 6, y1, k=.8, top=True)))
        if not inside: adv += int(w * .95)
    elif mark == "bar":
        h = box("-"); t = Transform().translate(cx if base == "l" else x0 + (x1 - x0) * .3, (y0 + y1) / 2).rotate(.42).scale(1.05, .62).translate(-(h[0] + h[2]) / 2, -(h[1] + h[3]) / 2)
        parts.append(("-", t))
    pen = TTGlyphPen(gs)
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.reverseContourPen import ReverseContourPen
    for g, t in parts:
        out = TransformPen(pen, t)
        if t[0] * t[3] < 0: out = ReverseContourPen(out)    # mirrored outlines must keep their winding
        gs[cm[ord(g)]].draw(out)
    name = "uni%04X" % ord(ch); made.append((name, ch, pen.glyph(), int(adv)))
for name, ch, g, adv in made:
    glyf[name] = g; g.recalcBounds(glyf); f["hmtx"][name] = (adv, g.xMin)
    for t in f["cmap"].tables:
        if t.isUnicode(): t.cmap[ord(ch)] = name
f["maxp"].numGlyphs = len(f.getGlyphOrder())
for t in ("GDEF",):
    if t in f and getattr(f[t].table, "GlyphClassDef", None): [f[t].table.GlyphClassDef.classDefs.setdefault(n, 1) for n, *_ in made]
f.flavor = "woff2"; f.save(sys.argv[2]); print("added", len(made), "letters:", "".join(c for _, c, *_ in made))
