#!/usr/bin/env python3
"""Build Blobby's deterministic full-frame payload and appearance extension."""
from __future__ import annotations

import hashlib
import json
import math
import struct
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image
import zopfli.zlib

ROOT = Path(__file__).resolve().parents[3]
CHARACTER = Path(__file__).resolve().parents[1]
SOURCE = CHARACTER / "source"
TOOLS = ROOT / "tools"
sys.path[:0] = [str(TOOLS)]

from sprite_export import BlockStore, rgb565, sha256, write_if_changed

TRACKS = (
    "right", "left", "up", "down", "up_right", "up_left", "down_right", "down_left",
    "surprise", "working", "complete", "attention", "attention_alternate",
)
STEPS = 24
BLINK_LEVELS = [1, .75, .5, .25, 0]
DISPLAY_WIDTH, DISPLAY_HEIGHT = 412, 352
SOURCE_SIZE = 96
SCALE = 3
DRAW_SIZE = SOURCE_SIZE * SCALE
DRAW_X = (DISPLAY_WIDTH - DRAW_SIZE) // 2
DRAW_Y = (DISPLAY_HEIGHT - DRAW_SIZE) // 2
EYE_COLOR = (0x19, 0x1A, 0x1B, 255)

PALETTES = (
    {"id": "stable", "name": "Stable", "body": "#23A8F2"},
    {"id": "insiders", "name": "Insiders", "body": "#24BFA5"},
)

ACCESSORIES = (
    ("cowboy-hat", "Cowboy Hat", "cowboy-hat", 0b011),
    ("top-hat-monocle", "Grand Top Hat & Monocle", "grand-top-hat-monocle", 0b001),
    ("sailor-hat", "Light Sailor Hat", "sailor-hat", 0b011),
    ("dark-sailor-hat", "Dark Sailor Hat", "dark-sailor-hat", 0b011),
    ("baseball-cap", "Baseball Cap", "baseball-cap", 0b011),
    ("party-hat", "Leaning Party Hat", "leaning-party-hat", 0b011),
    ("pink-party-hat", "Pink Party Hat", "pink-party-hat", 0b011),
    ("spinner-hat", "Full-Size Spinner Hat", "full-size-spinner-hat", 0b011),
    ("propeller-hat", "Propeller Hat", "propeller-hat", 0b111),
    ("construction-hard-hat", "Construction Hard Hat", "construction-hard-hat", 0b011),
    ("firefighter-helmet", "Firefighter Helmet", "firefighter-helmet", 0b011),
    ("crown", "Crown", "crown", 0b011),
    ("artist-beret", "Artist Beret", "artist-beret", 0b011),
    ("bamboo-hat", "Bamboo Hat", "bamboo-hat", 0b011),
    ("straw-hat", "Straw Hat", "straw-hat", 0b011),
    ("white-chef-hat", "White Chef Hat", "white-chef-hat", 0b011),
    ("wizard-hat", "Wizard Hat", "wizard-hat", 0b011),
)

# Accessory flags. The eye row is mirrorable unless the monocle opts out.
COVERS_ANTENNAE = 0x01
EYE_MIRRORS = 0x02
ANIMATED_PROPELLER = 0x04

SHEETS = {
    "idle": ("buddy-idle-stable-tracking-96.spritesheet.png", 50),
    "rendering": ("buddy-rendering-stable-tracking-96.spritesheet.png", 50),
    "jump": ("buddy-jump-stable-96.spritesheet.png", 6),
    "clapping": ("buddy-clapping-stable-tracking-96.spritesheet.png", 13),
    "worry": ("buddy-worry-stable-96.spritesheet.png", 2),
    "speechless": ("buddy-speechless-stable-96.spritesheet.png", 5),
    "sleep": ("buddy-sleep-stable-96.spritesheet.png", 8),
}

GAZE = {
    "right": (1, 0), "left": (-1, 0), "up": (0, -1), "down": (0, 1),
    "up_right": (1, -1), "up_left": (-1, -1),
    "down_right": (1, 1), "down_left": (-1, 1),
}

# Extension binary version 1. All offsets are relative to the appearance blob.
APPEARANCE_HEADER = struct.Struct("<4sHHHIIIII")
ACCESSORY_RECORD = struct.Struct("<24s32sHBBII48I")
RIG_RECORD = struct.Struct("<HHHHBBH")
RIG_HEAD = 0x01
RIG_EYE = 0x02
RIG_MIRROR_HEAD = 0x04
RIG_MIRROR_EYE = 0x08


def file_sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_sources() -> dict[str, str]:
    manifest = json.loads((SOURCE / "upstream.json").read_text())
    actual = {
        str(path.relative_to(SOURCE)): file_sha(path)
        for path in sorted(SOURCE.rglob("*"))
        if path.is_file() and path.name != "upstream.json"
    }
    expected = manifest.get("files")
    if expected != actual:
        missing = sorted(set(expected or ()) - set(actual))
        extra = sorted(set(actual) - set(expected or ()))
        changed = sorted(path for path in set(actual) & set(expected or ())
                         if actual[path] != expected[path])
        raise ValueError(
            f"Blobby vendored sources changed; missing={missing}, extra={extra}, changed={changed}")
    return actual


def load_sheets() -> dict[str, list[Image.Image]]:
    result = {}
    for state, (filename, count) in SHEETS.items():
        path = SOURCE / "body" / filename
        with Image.open(path) as image:
            rgba = image.convert("RGBA")
        with Image.open(path.with_name(path.name.replace("stable", "insiders"))) as image:
            insiders = image.convert("RGBA")
        palette = {
            (35, 168, 242, 255): (36, 191, 165, 255),
            (0, 119, 184, 255): (0, 154, 124, 255),
            (0, 78, 124, 255): (
                (0, 100, 81, 255) if state == "worry" else (0, 69, 56, 255)),
            (0, 0, 0, 0): (0, 0, 0, 0),
            (25, 26, 27, 255): (25, 26, 27, 255),
            (33, 35, 36, 255): (33, 35, 36, 255),
        }
        if rgba.size != insiders.size or any(
                palette.get(stable) != other for stable, other in zip(
                    rgba.getdata(), insiders.getdata())):
            raise ValueError(f"Stable/Insiders geometry or palette changed for {state}.")
        frame_width = 120 if state == "sleep" else SOURCE_SIZE
        if rgba.width != frame_width * count or rgba.height != SOURCE_SIZE:
            raise ValueError(f"{filename} has invalid sheet dimensions {rgba.size}.")
        result[state] = [
            rgba.crop((index * frame_width, 0, (index + 1) * frame_width, SOURCE_SIZE))
            for index in range(count)
        ]
    return result


def draw_eyes(image: Image.Image, gaze=(0, 0), openness=1.0) -> Image.Image:
    result = image.copy()
    pixels = result.load()
    height = max(2, int(round(16 * openness)))
    y = 64 + (16 - height)
    for base_x in (40, 64):
        left = base_x + gaze[0] * 4
        top = y + gaze[1] * 4
        for py in range(max(0, top), min(SOURCE_SIZE, top + height)):
            for px in range(max(0, left), min(SOURCE_SIZE, left + 8)):
                pixels[px, py] = EYE_COLOR
    return result


def neutral_frames(sheets) -> list[Image.Image]:
    body = sheets["idle"][0]
    return [draw_eyes(body, openness=level) for level in BLINK_LEVELS]


def display_frame(source: Image.Image) -> np.ndarray:
    frame_width = source.width
    scale_x = scale_y = SCALE
    if frame_width != SOURCE_SIZE:
        if source.width != 120:
            raise ValueError(f"Unsupported wide source frame: {source.size}")
        scale_x = scale_y = 2
    scaled = source.resize((frame_width * scale_x, SOURCE_SIZE * scale_y), Image.Resampling.NEAREST)
    canvas = Image.new("RGB", (DISPLAY_WIDTH, DISPLAY_HEIGHT), (0, 0, 0))
    x = (DISPLAY_WIDTH - scaled.width) // 2
    y = (DISPLAY_HEIGHT - scaled.height) // 2
    canvas.paste(scaled.convert("RGB"), (x, y), scaled.getchannel("A"))
    return rgb565(np.asarray(canvas).copy()).astype(">u2")


def ease(value: float) -> float:
    return .5 - .5 * math.cos(math.pi * value)


def sampled(frames: list[Image.Image], step: int, *, end_neutral: bool) -> Image.Image:
    last = STEPS - 2 if end_neutral else STEPS - 1
    if step == 0:
        return frames[0]
    if end_neutral and step == STEPS - 1:
        return frames[0]
    progress = (step - 1) / max(1, last - 1)
    return frames[min(len(frames) - 1, int(round(progress * (len(frames) - 1))))]


def body_tracks(sheets):
    neutral = neutral_frames(sheets)
    tracks = {}
    for direction, gaze in GAZE.items():
        poses = []
        for step in range(STEPS):
            progress = ease(step / (STEPS - 1))
            current = (round(gaze[0] * progress), round(gaze[1] * progress))
            poses.append([
                draw_eyes(sheets["idle"][0], gaze=current, openness=level)
                for level in BLINK_LEVELS
            ])
        poses[0] = list(neutral)
        tracks[direction] = poses

    for track, state, end_neutral in (
        ("surprise", "jump", True),
        ("complete", "clapping", True),
        ("attention", "worry", False),
        ("attention_alternate", "speechless", False),
    ):
        poses = []
        for step in range(STEPS):
            source = sampled(sheets[state], step, end_neutral=end_neutral)
            if state == "clapping":
                poses.append([draw_eyes(source, openness=level) for level in BLINK_LEVELS])
            else:
                poses.append([source.copy() for _ in BLINK_LEVELS])
        poses[0] = list(neutral)
        if end_neutral:
            poses[-1] = list(neutral)
        tracks[track] = poses

    working = []
    for step in range(STEPS):
        source = sheets["rendering"][20 if step >= 12 else 0]
        working.append([draw_eyes(source, gaze=(0, 1), openness=level)
                        for level in BLINK_LEVELS])
    working[0] = list(neutral)
    tracks["working"] = working
    return tracks


def source_rig(state: str, source_index: int):
    if state == "jump":
        anchors = ((48, 40), (48, 56), (48, 40), (48, 40), (48, 64), (48, 40))
        eye = ((56, 56), (56, 64), (56, 48), (56, 40), (56, 64), (56, 56))
        flags = RIG_HEAD | RIG_EYE
        return 2, anchors[source_index], eye[source_index], flags
    if state == "rendering":
        bob = source_index >= 20
        return 0, (48, 44 if bob else 40), (56, 60 if bob else 56), RIG_HEAD | RIG_EYE
    if state == "worry":
        flags = RIG_HEAD | (RIG_MIRROR_HEAD if source_index == 1 else 0)
        return 0, (48, 40), (0, 0), flags
    if state == "speechless":
        return 0, (48, 40), (0, 0), RIG_HEAD
    return 0, (48, 40), (56, 56), RIG_HEAD | RIG_EYE


def rig_records(sheets):
    records = []
    state_by_track = {
        "surprise": ("jump", True), "working": ("rendering", False),
        "complete": ("clapping", True), "attention": ("worry", False),
        "attention_alternate": ("speechless", False),
    }
    for track in TRACKS:
        for step in range(STEPS):
            if track in state_by_track:
                state, end_neutral = state_by_track[track]
                if step == 0 or (end_neutral and step == STEPS - 1):
                    pose, head, eye, flags = source_rig("idle", 0)
                else:
                    last = STEPS - 2 if end_neutral else STEPS - 1
                    progress = (step - 1) / max(1, last - 1)
                    frames = sheets[state]
                    index = min(len(frames) - 1, int(round(progress * (len(frames) - 1))))
                    if state == "rendering":
                        index = 20 if step >= 12 else 0
                    pose, head, eye, flags = source_rig(state, index)
            else:
                pose, head, eye, flags = source_rig("idle", 0)
            head_x = DRAW_X + head[0] * SCALE
            head_y = DRAW_Y + head[1] * SCALE
            eye_x = DRAW_X + eye[0] * SCALE if flags & RIG_EYE else 0
            eye_y = DRAW_Y + eye[1] * SCALE if flags & RIG_EYE else 0
            records.append(RIG_RECORD.pack(head_x, head_y, eye_x, eye_y, pose, flags, 0))
    return b"".join(records)


def accessory_thumbnail(body: Image.Image, atlas: Image.Image, covers: bool) -> bytes:
    canvas = Image.new("RGBA", (SOURCE_SIZE, SOURCE_SIZE), (0, 0, 0, 0))
    canvas.alpha_composite(atlas.crop((0, 0, 96, 96)))
    canvas.alpha_composite(body)
    if covers:
        Image.Image.paste(canvas, (0, 0, 0, 0), (16, 0, 80, 40))
        canvas.alpha_composite(atlas.crop((0, 0, 96, 96)))
    canvas.alpha_composite(atlas.crop((0, 96, 96, 192)))
    canvas.alpha_composite(atlas.crop((0, 192, 96, 288)), (56, 56))
    rgb = np.asarray(canvas.convert("RGB"))
    rows = bytearray()
    for row in rgb:
        rows.append(0)
        rows.extend(row.tobytes())

    def chunk(kind, body):
        return (struct.pack(">I", len(body)) + kind + body
                + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF))

    compressed = zopfli.zlib.compress(bytes(rows), numiterations=1)
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(
                ">IIBBBBB", SOURCE_SIZE, SOURCE_SIZE, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", compressed)
            + chunk(b"IEND", b""))


def build_appearance(sheets):
    store = BlockStore(ROOT / "build/blobby-compression")
    body = draw_eyes(sheets["idle"][0])
    records = []
    thumbnails = []
    for accessory_id, name, atlas_name, flags in ACCESSORIES:
        atlas_path = SOURCE / "accessories" / f"{atlas_name}.png"
        with Image.open(atlas_path) as image:
            atlas = image.convert("RGBA")
        if atlas.size != (384, 288) or atlas.getchannel("A").getextrema() != (0, 255):
            raise ValueError(f"{atlas_path.name} must be a 384x288 binary-alpha accessory atlas.")
        blocks = []
        for row in range(3):
            for column in range(4):
                cell = np.asarray(atlas.crop(
                    (column * 96, row * 96, (column + 1) * 96, (row + 1) * 96))).copy()
                color = rgb565(cell[:, :, :3]).astype(">u2").tobytes()
                alpha = np.where(cell[:, :, 3] >= 128, 0xffff, 0).astype(">u2").tobytes()
                color_block = store.add(color, 96)
                alpha_block = store.add(alpha, 96)
                blocks.append((
                    color_block["offset"], color_block["size"],
                    alpha_block["offset"], alpha_block["size"],
                ))
        thumbnail = accessory_thumbnail(body, atlas, bool(flags & 1))
        records.append((accessory_id, name, flags, blocks, thumbnail, atlas_path))
        thumbnails.append(thumbnail)

    rig = rig_records(sheets)
    table_bytes = len(ACCESSORIES) * ACCESSORY_RECORD.size
    rig_offset = APPEARANCE_HEADER.size + table_bytes
    payload_offset = rig_offset + len(rig)
    thumbnail_offsets = []
    at = payload_offset
    for thumbnail in thumbnails:
        thumbnail_offsets.append(at)
        at += len(thumbnail)
        at += -at % 4
    block_base = at
    table = bytearray()
    summary = []
    for index, (accessory_id, name, flags, blocks, thumbnail, atlas_path) in enumerate(records):
        absolute = []
        for color_offset, color_size, alpha_offset, alpha_size in blocks:
            absolute.extend((
                block_base + color_offset, color_size,
                block_base + alpha_offset, alpha_size,
            ))
        accessory_flags = (COVERS_ANTENNAE if flags & 1 else 0)
        accessory_flags |= (EYE_MIRRORS if accessory_id != "top-hat-monocle" else 0)
        accessory_flags |= (ANIMATED_PROPELLER if flags & 4 else 0)
        identifier = accessory_id.encode("ascii")
        display = name.encode("ascii")
        if len(identifier) >= 24 or len(display) >= 32:
            raise ValueError(f"Accessory metadata is too long: {accessory_id}")
        table += ACCESSORY_RECORD.pack(
            identifier, display, 96, accessory_flags, 0,
            thumbnail_offsets[index], len(thumbnail), *absolute)
        summary.append({
            "id": accessory_id,
            "name": name,
            "atlas": atlas_path.name,
            "flags": accessory_flags,
        })

    if len(table) != table_bytes:
        raise ValueError("Blobby accessory table length changed.")
    header = APPEARANCE_HEADER.pack(
        b"BLEX", 1, len(ACCESSORIES), len(PALETTES), len(TRACKS) * STEPS,
        APPEARANCE_HEADER.size, len(table), rig_offset, len(rig))
    blob = bytearray(header)
    blob += table
    blob += rig
    for thumbnail in thumbnails:
        blob += thumbnail
        blob += b"\0" * (-len(blob) % 4)
    blob += store.data
    metadata = {
        "formatVersion": 1,
        "palettes": list(PALETTES),
        "accessories": summary,
        "rigRecords": len(TRACKS) * STEPS,
        "rigBytes": len(rig),
        "bytes": len(blob),
        "sha256": sha256(blob),
    }
    return bytes(blob), metadata


def build_assets():
    source_hashes = verify_sources()
    sheets = load_sheets()
    tracks = body_tracks(sheets)
    store = BlockStore(ROOT / "build/blobby-compression")
    blocks = []
    frame_hashes = {}
    for track in TRACKS:
        for step in range(STEPS):
            for blink, source in enumerate(tracks[track][step]):
                pixels = display_frame(source)
                raw = pixels.tobytes()
                blocks.append(store.add(raw, DISPLAY_WIDTH))
                frame_hashes[f"{track}-{step:02d}-blink-{blink}"] = sha256(raw)
    appearance, appearance_metadata = build_appearance(sheets)
    data = bytes(store.data)
    metadata = {
        "formatVersion": 1,
        "layout": "full-frame",
        "encoding": "zlib-rgb565-word-up-be",
        "width": DISPLAY_WIDTH,
        "height": DISPLAY_HEIGHT,
        "steps": STEPS,
        "blinkLevels": BLINK_LEVELS,
        "directions": list(TRACKS),
        "frameBlocks": len(blocks),
        "blocks": [[block["offset"], block["size"]] for block in blocks],
        "dataBytes": len(data),
        "dataSha256": sha256(data),
        "uniqueBlocks": len(store.blocks),
        "sourceCommit": json.loads((SOURCE / "upstream.json").read_text())["commit"],
        "sourceSha256": source_hashes,
        "frameSha256": frame_hashes,
        "appearance": {
            "path": "appearance.bin",
            "bytes": len(appearance),
            "sha256": sha256(appearance),
        },
    }
    return data, metadata, appearance, appearance_metadata


def export():
    data, metadata, appearance, appearance_metadata = build_assets()
    write_if_changed(CHARACTER / "frames.bin", data)
    write_if_changed(CHARACTER / "frames.json", json.dumps(metadata, indent=2) + "\n")
    write_if_changed(CHARACTER / "appearance.bin", appearance)
    write_if_changed(CHARACTER / "appearance.json",
                     json.dumps(appearance_metadata, indent=2) + "\n")
    print(
        f"Blobby frames: {len(data):,} bytes, {metadata['uniqueBlocks']} unique blocks; "
        f"appearance: {len(appearance):,} bytes, "
        f"{len(appearance_metadata['accessories'])} accessories")


if __name__ == "__main__":
    export()
