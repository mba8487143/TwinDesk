"""Regenerate every BeckScreen app icon from the two SVG masters in this folder.

    python branding/make-icons.py      (needs ImageMagick 7 `magick` and Pillow)

icon.svg      colour icon (tecbeck green -> teal -> cyan)
icon-dark.svg dark icon
Each existing icon file is replaced in place at its own size; whether it gets the colour or the
dark master follows what the original TwinDesk file used. Tray icons are monochrome glyphs and are
left alone.
"""
import io
import os
import subprocess
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, 'branding')
_cache = {}


def master(name, full_bleed=False):
    """The master rendered at 1024 px. full_bleed: square, no rounded corners (iOS masks it)."""
    key = (name, full_bleed)
    if key not in _cache:
        svg = open(os.path.join(HERE, name), encoding='utf-8').read()
        if full_bleed:
            svg = svg.replace('rx="226"', 'rx="0"')
        png = subprocess.run(['magick', '-background', 'none', '-density', '192', 'svg:-', '-resize', '1024x1024', 'png:-'],
                             input=svg.encode(), capture_output=True, check=True).stdout
        _cache[key] = Image.open(io.BytesIO(png)).convert('RGBA')
    return _cache[key]


def sized(img, w, h=None, pad=0.0, bg=None):
    """img scaled into a w x h canvas, with pad (fraction of the short side) around it."""
    h = h or w
    side = int(round(min(w, h) * (1 - 2 * pad)))
    canvas = Image.new('RGBA', (w, h), bg or (0, 0, 0, 0))
    icon = img.resize((side, side), Image.LANCZOS)
    canvas.alpha_composite(icon, ((w - side) // 2, (h - side) // 2))
    return canvas


def put(rel, img):
    path = os.path.join(ROOT, rel)
    img.save(path)
    print('wrote', rel)


COLOR, DARK = 'icon.svg', 'icon-dark.svg'


def same_size(rel, which, **kw):
    w, h = Image.open(os.path.join(ROOT, rel)).size
    put(rel, sized(master(which, kw.pop('full_bleed', False)), w, h, **kw))


def main():
    # shared/icon: the desktop apps' build icons
    for s in (16, 32, 48, 64, 128, 256, 512):
        put(f'shared/icon/teindesk-{s}.png', sized(master(COLOR), s))
        put(f'shared/icon/teindesk-dark-{s}.png', sized(master(DARK), s))
    put('shared/icon/teindesk.png', master(COLOR))
    put('shared/icon/teindesk-dark.png', master(DARK))
    # macOS icons sit inside a 100 px margin (824 of 1024)
    put('shared/icon/teindesk-mac.png', sized(master(COLOR), 1024, pad=100 / 1024))
    put('shared/icon/teindesk-dark-mac.png', sized(master(DARK), 1024, pad=100 / 1024))
    for name, which in (('teindesk', COLOR), ('teindesk-dark', DARK)):
        sizes = [(s, s) for s in (16, 24, 32, 48, 64, 128, 256)]
        master(which).save(os.path.join(ROOT, f'shared/icon/{name}.ico'), sizes=sizes)
        print('wrote', f'shared/icon/{name}.ico')
        sized(master(which), 1024, pad=100 / 1024).save(os.path.join(ROOT, f'shared/icon/{name}.icns'))
        print('wrote', f'shared/icon/{name}.icns')

    # Windows installer
    master(DARK).save(os.path.join(ROOT, 'windows/installer/icon.ico'),
                      sizes=[(s, s) for s in (16, 20, 24, 32, 40, 48, 64, 128, 256)])
    print('wrote windows/installer/icon.ico')
    same_size('windows/installer/icon.png', DARK)
    for f in ('Square150x150Logo.png', 'Square44x44Logo.png', 'StoreLogo.png'):
        same_size(f'windows/installer/appx/{f}', COLOR)
    put('windows/installer/appx/Wide310x150Logo.png', sized(master(COLOR), 310, 150, pad=0.12, bg=(0x32, 0x37, 0x3C, 255)))

    # desktop app window / sidebar icons
    for plat in ('windows', 'mac', 'linux'):
        for s in (1, 2, 3, 4):
            same_size(f'{plat}/assets/sidebar-icon@{s}x.png', DARK)
            same_size(f'{plat}/assets/sidebar-icon-light@{s}x.png', COLOR)
    for plat in ('windows', 'linux'):
        same_size(f'{plat}/assets/icon.png', DARK)

    # web (served by the desktop app to phones' browsers)
    same_size('web/icon.png', COLOR)
    same_size('web/touch-icon.png', COLOR)
    same_size('web/logo-light.png', COLOR)
    same_size('web/logo-dark.png', DARK)

    # Android
    for d in ('mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'):
        same_size(f'android/app/src/main/res/mipmap-{d}/ic_launcher.png', COLOR)
    same_size('android/app/src/main/res/drawable-nodpi/twindesk_logo.png', DARK)
    same_size('android/app/src/main/res/drawable-nodpi/twindesk_logo_dark.png', DARK)
    same_size('android/app/src/main/res/drawable-nodpi/twindesk_logo_light.png', COLOR)

    # iOS: the App Store icon is a full square, iOS rounds it
    ios = master(COLOR, full_bleed=True).convert('RGB')
    ios.save(os.path.join(ROOT, 'ios/TwinDesk/Assets.xcassets/AppIcon.appiconset/icon-1024.png'))
    print('wrote ios AppIcon')
    same_size('ios/TwinDesk/Assets.xcassets/Mark.imageset/mark.png', DARK)


if __name__ == '__main__':
    sys.exit(main())
