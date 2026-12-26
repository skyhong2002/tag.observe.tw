#!/usr/bin/env python3
"""Assemble a single blind round from the product review inventory."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

TOOLS = Path(__file__).resolve().parent


def inventory():
    return json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {STATES} from './states.mjs'; console.log(JSON.stringify(STATES.filter(s=>s.review)))"
    ], cwd=TOOLS))


def sheet(paths, destination):
    with_images = []
    for path in paths:
        with Image.open(path) as shot:
            with_images.append(shot.convert('RGB'))
    gap = 24
    width = sum(im.width for im in with_images) + gap * (len(paths) + 1)
    height = max(im.height for im in with_images) + gap * 2
    canvas = Image.new('RGB', (width, height), '#e4e4e7')
    x = gap
    for im in with_images:
        canvas.paste(im, (x, gap))
        x += im.width + gap
    canvas.thumbnail((2000, 2000), Image.Resampling.LANCZOS)
    canvas.save(destination, compress_level=3)


def main():
    source, dest = map(Path, sys.argv[1:3])
    files = {}
    for state in inventory():
        sizes = ['card'] if state['og'] else ['mobile'] if state['mobileOnly'] else ['desktop', 'mobile']
        paths = [source / f"{state['id']}_{size}.png" for size in sizes]
        for path in paths:
            if not path.is_file():
                raise FileNotFoundError(path)
        files[state['id']] = paths
    dest.mkdir(parents=True, exist_ok=False)
    (dest / 'full').mkdir()
    (dest / 'sheets').mkdir()
    for i, (key, paths) in enumerate(files.items(), 1):
        for path in paths:
            shutil.copyfile(path, dest / 'full' / path.name)
        sheet(paths, dest / 'sheets' / f'{i:03d}_{key}.png')
    shutil.copyfile(TOOLS.parent / 'brief-product.md', dest / 'brief.md')
    print(len(files), 'sheets,', sum(map(len, files.values())), 'originals')


if __name__ == '__main__':
    main()
