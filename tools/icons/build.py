"""アプリのアイコンを作る：python3 tools/icons/build.py（要 cairosvg）。重なる声の輪の中から、ひとつを聞きとる図。"""
import cairosvg, os
R = os.path.join(os.path.dirname(__file__), '..', '..')
BG, CREAM, SOUND, INK = '#10201f', '#f5f0e3', '#f3a85c', '#2a1a08'
def mark(mono=False):
    c, s = ('#fff', '#fff') if mono else (CREAM, SOUND)
    dots = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="{c}" stroke-width="7" opacity="{o}"/>' for x, y, r, o in ((-52, -34, 40, .55), (54, -26, 34, .55), (-40, 48, 32, .55), (50, 46, 42, .55)))
    ear = '<path d="M-17 -9a19 19 0 0 1 38 0c0 14-12 15.500-12 26a10.500 10.500 0 0 1-19 5M-6.500 -7a8.600 8.600 0 0 1 17 0c0 5-5 7-7 10.500" fill="none" stroke="%s" stroke-width="7.500" stroke-linecap="round" stroke-linejoin="round"/>' % ('#000' if mono else INK)
    if mono: return dots + '<path fill-rule="evenodd" d="M0 -46a46 46 0 1 0 .01 0z" fill="#fff"/>' + ear
    return dots + f'<circle r="47" fill="{BG}"/><circle r="41" fill="{s}"/>' + ear
def svg(scale, bg=True, mono=False): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -120 240 240">' + (f'<rect x="-120" y="-120" width="240" height="240" fill="{BG}"/>' if bg else '') + f'<g transform="scale({scale})">{mark(mono)}</g></svg>'
def png(name, s, size): cairosvg.svg2png(bytestring=s.encode(), write_to=os.path.join(R, name), output_width=size, output_height=size)
png('assets/icon.png', svg(1.02), 1024); png('assets/favicon.png', svg(1.1), 48); png('assets/splash-icon.png', svg(1.1, False), 1024)
png('assets/android-icon-foreground.png', svg(.68, False), 1024); png('assets/android-icon-monochrome.png', svg(.68, False, True), 1024)
png('public/icons/icon-192.png', svg(1.02), 192); png('public/icons/icon-512.png', svg(1.02), 512); png('public/icons/icon-maskable-512.png', svg(.8), 512); png('public/icons/apple-touch-icon.png', svg(1.02), 180)
