#!/usr/bin/env python3
"""Paint and pack the Devin pocket terminal's motion tracks."""
import hashlib
import json
import math
from pathlib import Path
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
CHARACTER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from sprite_compression import ENCODING, word_up
from sprite_export import DISPLAY_HEIGHT, DISPLAY_WIDTH, rgb565, write_if_changed

TRACKS = ("right", "left", "up", "down", "up_right", "up_left", "down_right",
          "down_left", "surprise", "working", "complete", "attention", "attention_alternate")
LOOKS = ((1, 0), (-1, 0), (0, -1), (0, 1), (1, -1), (-1, -1), (1, 1), (-1, 1))
STEPS = 24
BLINK = (1, .75, .5, .25, 0)
SCALE = 2
SIZE = (DISPLAY_WIDTH, DISPLAY_HEIGHT)
PEACH = "#ffbc91"
MINT = "#abf2cf"
CREAM = "#fff0db"
INK = "#281b3d"


def render(track, pose, blink):
    image = Image.new("RGB", tuple(axis * SCALE for axis in SIZE))
    draw = ImageDraw.Draw(image)

    def coords(values):
        return tuple(round(value * SCALE) for value in values)

    def box(xy, radius, fill):
        draw.rounded_rectangle(coords(xy), radius=round(radius * SCALE), fill=fill)

    def line(xy, fill, width=4, joint="curve"):
        draw.line(coords(xy), fill=fill, width=width * SCALE, joint=joint)

    def oval(xy, fill):
        draw.ellipse(coords(xy), fill=fill)

    amount = pose / 12
    mode = TRACKS[track] if pose else ""
    dx, dy = LOOKS[track] if track < len(LOOKS) else (0, 0)
    dx = round(22 * dx * amount)
    dy = round(16 * dy * amount)
    accent = MINT if mode == "complete" else PEACH
    tilt = (7 if mode == "attention" else -7 if mode == "attention_alternate" else 0) * amount
    lift = round((21 if mode == "surprise" else 14 if mode == "complete" else 0) * amount)

    oval((115, 298, 297, 313), "#21152d")
    body = Image.new("RGB", image.size)
    draw = ImageDraw.Draw(body)
    box((125, 250, 167, 296), 18, "#493064")
    box((245, 250, 287, 296), 18, "#493064")
    box((125, 249, 166, 288), 15, "#a979d6")
    box((246, 249, 287, 288), 15, "#a979d6")
    box((126, 65, 134, 101), 4, "#935dbb")
    draw.polygon(coords((130, 42, 145, 57, 130, 72, 115, 57)), fill="#a66bc6")
    draw.polygon(coords((130, 45, 142, 57, 130, 69, 118, 57)), fill=accent)
    oval((126, 51, 132, 57), CREAM)
    box((76, 145, 102, 202), 12, "#8457b0")
    box((310, 145, 336, 202), 12, "#8457b0")
    box((87, 91, 325, 275), 48, "#52336e")
    box((87, 86, 325, 266), 48, "#b083df")
    box((88, 86, 322, 255), 48, "#d9b5f5")
    box((119, 93, 272, 104), 5, "#ead0fc")
    box((105, 113, 307, 232), 31, "#9668c1")
    box((109, 115, 303, 228), 27, INK)
    box((115, 120, 297, 220), 22, "#32224b")
    for x in (144, 155, 166):
        oval((x, 242, x + 4, 246), "#9567bd")
    box((247, 239, 276, 249), 4, "#af81d3")
    box((249, 240, 263 + round(7 * amount), 246), 3, accent)

    eye_y = 165 + dy + round((8 if mode == "working" else 0) * amount)
    for side, center in enumerate((171 + dx, 241 + dx)):
        height = 31 if mode == "surprise" else 25
        if mode == "working":
            height -= round(13 * amount)
        if tilt:
            height += round((1 if side == (tilt > 0) else -1) * 8 * amount)
        if mode == "complete" and amount > .5 and blink > .25:
            draw.arc(coords((center - 12, eye_y - 9, center + 12, eye_y + 12)),
                     185, 355, fill=CREAM, width=5 * SCALE)
        else:
            radius = max(1.5, height * blink / 2)
            box((center - 7, eye_y - radius, center + 7, eye_y + radius), 7, CREAM)
        oval((center - 8, eye_y + 22, center + 8, eye_y + 27), "#66416a")

    x, y = 206 + dx, 190 + dy
    if mode == "complete" and amount > .5:
        line((x - 8, y + 1, x - 2, y + 7, x + 9, y - 5), accent, width=4)
    elif (mode == "surprise" or tilt) and amount > .5:
        oval((x - 5, y - 3, x + 5, y + 7), PEACH)
    elif mode == "working" and amount > .25:
        line((x - 6, y + 6, x + 6, y + 6), MINT, width=3)
    else:
        draw.arc(coords((x - 9, y - 4, x + 9, y + 9)),
                 13, 167, fill=PEACH, width=3 * SCALE)

    if tilt:
        body = body.rotate(tilt, Image.Resampling.BICUBIC)
    mask = body.convert("L").point(lambda value: 255 if value else 0)
    image.paste(body, (0, -lift * SCALE), mask)
    return image.resize(SIZE, Image.Resampling.BOX)


def export():
    blocks = []
    data = bytearray()
    cache = {}
    for track in range(len(TRACKS)):
        for step in range(STEPS):
            progress = step / (STEPS - 1)
            amount = math.sin(math.pi * progress) if track == 8 else progress
            pose = round(12 * amount)
            for blink in BLINK:
                key = (track if pose else -1, pose, blink)
                if key not in cache:
                    pixels = rgb565(np.asarray(render(track, pose, blink))).astype(">u2").tobytes()
                    packed = zlib.compress(word_up(pixels, DISPLAY_WIDTH), level=9)
                    cache[key] = (len(data), len(packed))
                    data.extend(packed)
                blocks.append(cache[key])
    metadata = {
        "formatVersion": 1, "layout": "full-frame", "encoding": ENCODING,
        "width": DISPLAY_WIDTH, "height": DISPLAY_HEIGHT, "steps": STEPS,
        "blinkLevels": BLINK, "directions": TRACKS, "frameBlocks": len(blocks),
        "dataBytes": len(data), "dataSha256": hashlib.sha256(data).hexdigest(),
    }
    lines = ",\n".join("    " + ", ".join(json.dumps(block) for block in blocks[i:i + 5])
                       for i in range(0, len(blocks), 5))
    table = json.dumps(metadata, indent=2)[:-2] + ',\n  "blocks": [\n' + lines + "\n  ]\n}\n"
    write_if_changed(CHARACTER / "frames.bin", bytes(data))
    write_if_changed(CHARACTER / "frames.json", table)


if __name__ == "__main__":
    export()
