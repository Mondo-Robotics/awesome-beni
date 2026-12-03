#!/usr/bin/env python3
"""Render radar charts for repository scores.

Usage:
    python tools/radar.py scores.json -o scorecard.png

`scores.json` is either one object or a list of objects:

    {"name": "OhMyBeni", "scores": {"relevance": 5, "substance": 5,
                                    "maintenance": 5, "adoption": 2, "novelty": 5}}

Each score is 1-5. With several objects the charts are laid out in a grid.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

AXES = [
    ("relevance", "Relevance"),
    ("substance", "Substance"),
    ("maintenance", "Maintenance"),
    ("adoption", "Adoption"),
    ("novelty", "Novelty"),
]
LEVELS = 5
CELL_W, CELL_H = 520, 560
BG = (18, 14, 13)
INK = (240, 233, 228)
MUTED = (150, 136, 128)
GRID = (58, 48, 44)
ACCENT = (224, 96, 70)
ACCENT_FILL = (224, 96, 70, 56)

FONT_DIR = Path("/System/Library/Fonts")


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = [
        (FONT_DIR / "HelveticaNeue.ttc", 1 if bold else 0),
        (FONT_DIR / "Supplemental" / "Arial Bold.ttf", 0),
        (FONT_DIR / "Supplemental" / "Arial.ttf", 0),
    ]
    for path, index in candidates:
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size, index=index)
            except OSError:
                continue
    return ImageFont.load_default()


def point(cx: float, cy: float, angle: float, radius: float) -> tuple[float, float]:
    return cx + radius * math.cos(angle), cy + radius * math.sin(angle)


def draw_radar(name: str, scores: dict[str, int]) -> Image.Image:
    image = Image.new("RGB", (CELL_W, CELL_H), BG)
    draw = ImageDraw.Draw(image, "RGBA")

    cx, cy, radius = CELL_W / 2, CELL_H / 2 + 18, 158
    angles = [-math.pi / 2 + index * 2 * math.pi / len(AXES) for index in range(len(AXES))]

    draw.text((24, 20), name, font=load_font(24, bold=True), fill=INK)
    total = sum(scores.get(key, 0) for key, _ in AXES)
    draw.text((24, 52), f"total {total}/25", font=load_font(15), fill=MUTED)

    for level in range(1, LEVELS + 1):
        ring = radius * level / LEVELS
        polygon = [point(cx, cy, angle, ring) for angle in angles]
        draw.polygon(polygon, outline=GRID, width=1)

    for angle in angles:
        draw.line([(cx, cy), point(cx, cy, angle, radius)], fill=GRID, width=1)

    values = [max(1, min(LEVELS, int(scores.get(key, 1)))) for key, _ in AXES]
    shape = [point(cx, cy, angle, radius * value / LEVELS) for angle, value in zip(angles, values)]
    draw.polygon(shape, fill=ACCENT_FILL, outline=ACCENT, width=2)
    for x, y in shape:
        draw.ellipse([x - 4, y - 4, x + 4, y + 4], fill=ACCENT)

    label_font = load_font(14)
    for angle, (_, label) in zip(angles, AXES):
        lx, ly = point(cx, cy, angle, radius + 34)
        bbox = draw.textbbox((0, 0), label, font=label_font)
        w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
        draw.text((lx - w / 2, ly - h / 2 - 4), label, font=label_font, fill=INK)

    return image


def render(entries: list[dict]) -> Image.Image:
    columns = min(3, len(entries))
    rows = math.ceil(len(entries) / columns)
    canvas = Image.new("RGB", (CELL_W * columns, CELL_H * rows), BG)
    for index, entry in enumerate(entries):
        chart = draw_radar(entry["name"], entry["scores"])
        canvas.paste(chart, ((index % columns) * CELL_W, (index // columns) * CELL_H))
    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scores", help="JSON file with one score object or a list of them")
    parser.add_argument("-o", "--output", default="scorecard.png")
    args = parser.parse_args()

    payload = json.loads(Path(args.scores).read_text())
    entries = payload if isinstance(payload, list) else [payload]
    render(entries).save(args.output, "PNG", optimize=True)
    print(f"wrote {args.output} ({len(entries)} chart(s))")


if __name__ == "__main__":
    main()
