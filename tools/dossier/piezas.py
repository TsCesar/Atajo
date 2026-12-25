"""Piezas del dossier: página, tablas, barras, cajas y estilos. Se imprime a PDF con Chromium (tools/dossier/imprimir.mjs)."""
import base64, html
from pathlib import Path

e = html.escape
INK, INK2, LINE, PANEL2, ROAD, GRAY, PINE = '#16191b', '#55616a', '#dbe0de', '#eef1f0', '#c4006a', '#8b959b', '#0f5c52'
def es(v, d=1):
    return f'{v:,.{d}f}'.replace(',', 'X').replace('.', ',').replace('X', '.') if isinstance(v, (int, float)) else str(v)
b64 = lambda p: base64.b64encode(Path(p).read_bytes()).decode()


class Dossier:
    def __init__(self, repo, shots, pie):
        self.repo, self.shots, self.pie, self.pages, self.n = Path(repo), Path(shots), pie, [], 0
        f = self.repo / 'web/node_modules/@fontsource/overpass/files'
        self.fonts = ''.join(f"@font-face{{font-family:'Overpass';font-weight:{w};src:url(data:font/woff2;base64,{b64(f / f'overpass-latin-{w}-normal.woff2')}) format('woff2');}}" for w in (400, 600, 700, 800))
        self.icon = f"data:image/png;base64,{b64(self.repo / 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png')}"

    def img(self, n):
        """Las capturas pasan a JPEG: son mapas y fotos, y el PDF pesa la cuarta parte."""
        import io
        from PIL import Image
        i = Image.open(self.shots / f'{n}.png').convert('RGB'); o = io.BytesIO()
        if i.width > 1300: i = i.resize((1300, round(i.height * 1300 / i.width)), Image.LANCZOS)
        i.save(o, 'JPEG', quality=86); return 'data:image/jpeg;base64,' + base64.b64encode(o.getvalue()).decode()

    def phone(self, n, alt, cls='phone'):
        return f'<img class="{cls}" src="{self.img(n)}" alt="{e(alt)}">'

    def page(self, body, cls='pg'):
        self.n += 1
        foot = '' if 'cover' in cls else f'<div class="foot"><span>{e(self.pie)}</span><span>{self.n}</span></div>'
        self.pages.append(f'<section class="{cls}">{body}{foot}</section>')

    def html(self, title):
        return f'<!doctype html><html lang="es"><head><meta charset="utf-8"><title>{e(title)}</title><style>{self.fonts}{CSS}</style></head><body>{"".join(self.pages)}</body></html>'


def table(head, rows, cls='', num=()):
    """`num`: columnas de cifras, alineadas a la derecha."""
    h = ''.join(f'<th{" class=r" if i in num else ""}>{e(str(c))}</th>' for i, c in enumerate(head))
    b = ''.join('<tr>' + ''.join(f'<td{" class=n" if i in num else ""}>{c if isinstance(c, Raw) else e(str(c))}</td>' for i, c in enumerate(r)) + '</tr>' for r in rows)
    return f'<table class="{cls}"><tr>{h}</tr>{b}</table>'


class Raw(str):
    """Texto que ya es HTML."""


def bars(title, rows, legend, unit='', mx=None, lab=150, note='', colors=(GRAY, ROAD, PINE), dec=0):
    """Barras horizontales agrupadas, una por serie, con su valor escrito. Una escala por gráfico."""
    k = len(legend); w, bh, gap = 560, 9, 8; mx = mx or max(v for _, *vs in rows for v in vs if v is not None) or 1
    h = len(rows) * (k * (bh + 2) + gap) + 30; o = [f'<svg viewBox="0 0 {w} {h}" width="100%" role="img" aria-label="{e(title)}">']; x = lab
    for t, c in zip(legend, colors): o.append(f'<rect x="{x}" y="3" width="10" height="10" rx="2" fill="{c}"/><text x="{x + 15}" y="12" class="bn">{e(t)}</text>'); x += 26 + 6.2 * len(t)
    y = 26
    for name, *vs in rows:
        o.append(f'<text x="{lab - 10}" y="{y + k * (bh + 2) / 2 + 3}" text-anchor="end" class="bl">{e(name)}</text>')
        for v, c in zip(vs, colors):
            bw = 0 if v is None else max(2, (w - lab - 70) * v / mx)
            o.append(f'<rect x="{lab}" y="{y}" width="{bw:.1f}" height="{bh}" rx="2.5" fill="{c}"/><text x="{lab + bw + 6:.1f}" y="{y + bh - 1.2}" class="bv">{"sin dato" if v is None else es(v, dec) + unit}</text>'); y += bh + 2
        y += gap
    o.append(f'<line x1="{lab}" x2="{lab}" y1="22" y2="{y - gap}" stroke="{LINE}"/></svg>')
    return f'<figure class="chart"><figcaption>{e(title)}</figcaption>{"".join(o)}{f"<p class=fine>{e(note)}</p>" if note else ""}</figure>'


def box(x, y, w, h, title, sub='', fill=PANEL2, stroke=LINE, col=INK, bold=True):
    lines = [title] if isinstance(title, str) else title; ty = y + (h - (len(lines) * 13 + (12 if sub else 0))) / 2 + 11
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}"/>'
    s += ''.join(f'<text x="{x + w / 2}" y="{ty + i * 13}" text-anchor="middle" class="{"dt" if bold else "ds"}" style="fill:{col}">{e(t)}</text>' for i, t in enumerate(lines))
    return s + (f'<text x="{x + w / 2}" y="{ty + len(lines) * 13 + 1}" text-anchor="middle" class="ds" style="fill:{col}">{e(sub)}</text>' if sub else '')


arrow = lambda x1, y1, x2, y2: f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{GRAY}" stroke-width="1.6" marker-end="url(#ah)"/>'
DEFS = f'<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{GRAY}"/></marker></defs>'
diagram = lambda w, h, label, body: f'<figure class="diagram"><svg viewBox="0 0 {w} {h}" width="100%" role="img" aria-label="{e(label)}">{DEFS}{body}</svg></figure>'

CSS = f'''
@page {{ size: A4; margin: 0; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Overpass', sans-serif; color: {INK}; font-size: 10pt; line-height: 1.48; }}
.pg {{ width: 210mm; height: 297mm; padding: 17mm 17mm 16mm; position: relative; page-break-after: always; overflow: hidden; }}
.pg:last-child {{ page-break-after: auto; }}
h1 {{ font-size: 30pt; line-height: 1.02; margin: 0 0 6mm; font-weight: 800; letter-spacing: -0.01em; }}
h2 {{ font-size: 21pt; line-height: 1.1; margin: 0 0 3.5mm; font-weight: 800; letter-spacing: -0.01em; }}
h3 {{ font-size: 11.5pt; margin: 4.5mm 0 1.5mm; font-weight: 700; }}
p {{ margin: 0 0 2.6mm; }}
.lead {{ font-size: 12pt; color: {INK2}; max-width: 162mm; line-height: 1.42; }}
.fine {{ font-size: 8.5pt; color: {INK2}; }}
.foot {{ position: absolute; bottom: 8mm; left: 17mm; right: 17mm; display: flex; justify-content: space-between; font-size: 8pt; color: {INK2}; }}
.cols {{ display: grid; grid-template-columns: 1fr 58mm; gap: 8mm; align-items: start; }}
.cols.even {{ grid-template-columns: 1fr 1fr; }}
.cols > div > :first-child {{ margin-top: 0; }}
.phone {{ width: 58mm; border-radius: 6mm; border: 1.4mm solid {INK}; display: block; }}
.phones {{ display: flex; gap: 6mm; justify-content: center; margin: 3mm 0; }}
.phones figure {{ margin: 0; flex: 1; }} .phones img {{ width: 100%; border-radius: 5mm; border: 1.2mm solid {INK}; display: block; }}
.phones.grandes {{ gap: 14mm; }} .phones.grandes figure {{ flex: 0 0 60mm; }}
.trio {{ display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6mm; align-items: start; }} .trio figure {{ margin: 0; }} .trio img {{ width: 100%; border-radius: 5mm; border: 1.2mm solid {INK}; display: block; }} .trio > div > :first-child {{ margin-top: 0; }} .trio ul, .trio ol {{ padding-left: 4.5mm; }}
.phones figcaption, .trio figcaption, .shot figcaption {{ font-size: 8.5pt; color: {INK2}; margin-top: 1.6mm; line-height: 1.35; }}
.shot {{ margin: 2mm 0 4mm; }} .shot img {{ width: 100%; border-radius: 3mm; border: 1mm solid {INK}; display: block; }}
ul, ol {{ margin: 0 0 3mm; padding-left: 5mm; }} li {{ margin: 0 0 1.2mm; }}
table {{ border-collapse: collapse; width: 100%; font-size: 9pt; margin: 1mm 0 4mm; }}
th, td {{ text-align: left; padding: 1.4mm 2mm; border-bottom: 0.25mm solid {LINE}; vertical-align: top; }}
th {{ font-weight: 700; border-bottom: 0.45mm solid {INK}; }} th.r {{ text-align: right; }}
td.n {{ text-align: right; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }}
table.tight td, table.tight th {{ padding: 0.9mm 1.6mm; font-size: 8.4pt; }}
table.first td:first-child {{ font-weight: 700; }}
.mono {{ font-family: 'DejaVu Sans Mono', monospace; font-size: 6.8pt; word-break: break-all; }}
.note {{ padding: 3mm 4mm; background: {PANEL2}; border-radius: 2.5mm; margin: 3mm 0; font-size: 9.4pt; }} .note p:last-child {{ margin: 0; }}
.big {{ display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6mm; margin: 3mm 0 4mm; }} .big div {{ font-size: 9pt; color: {INK2}; line-height: 1.35; }} .big b {{ display: block; font-size: 20pt; line-height: 1.1; color: {INK}; font-weight: 800; letter-spacing: -0.01em; }}
.chart {{ margin: 1mm 0 4mm; }} .chart figcaption {{ font-weight: 700; margin-bottom: 1mm; }} .chart .fine {{ margin: 1mm 0 0; }}
.diagram {{ margin: 3mm 0 4mm; }}
.bl {{ font: 9pt Overpass, sans-serif; fill: {INK}; }} .bv {{ font: 700 8.3pt Overpass, sans-serif; fill: {INK}; }} .bn {{ font: 8.3pt Overpass, sans-serif; fill: {INK2}; }}
.dt {{ font: 700 9pt Overpass, sans-serif; fill: {INK}; }} .ds {{ font: 8pt Overpass, sans-serif; fill: {INK2}; }}
.cover {{ padding: 24mm 18mm; }}
.cover .route {{ position: absolute; inset: 0; width: 100%; height: 100%; }}
.cover .logo {{ width: 22mm; height: 22mm; border-radius: 5mm; position: relative; }}
.cover h1 {{ font-size: 56pt; margin: 9mm 0 3mm; position: relative; }}
.cover .sub {{ font-size: 17pt; font-weight: 600; margin: 0; max-width: 118mm; line-height: 1.25; position: relative; }}
.cover .phone {{ position: absolute; right: 18mm; bottom: 24mm; width: 72mm; }}
.cover .meta {{ position: absolute; left: 18mm; bottom: 24mm; font-size: 10pt; color: {INK2}; max-width: 84mm; }}
.cover .meta b {{ color: {INK}; display: block; font-size: 12pt; }}
.two {{ display: grid; grid-template-columns: 1fr 1fr; gap: 3.5mm 8mm; margin: 4mm 0; }} .two div {{ font-size: 9.5pt; }} .two b {{ display: block; font-size: 11.5pt; }}
'''
