#!/usr/bin/env python3
"""Validate Blobby's committed exports with the standard library."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

CHARACTER = Path(__file__).resolve().parents[1]
SOURCE = CHARACTER / "source"


def digest(path: Path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate(root):
    upstream = json.loads((SOURCE / "upstream.json").read_text())
    expected = upstream.get("files", {})
    actual = {
        str(path.relative_to(SOURCE)): digest(path)
        for path in sorted(SOURCE.rglob("*"))
        if path.is_file() and path.name != "upstream.json"
    }
    if actual != expected:
        raise ValueError("Blobby vendored source files do not match source/upstream.json.")

    frames = CHARACTER / "frames.bin"
    metadata = json.loads((CHARACTER / "frames.json").read_text())
    if (metadata.get("frameBlocks") != 13 * 24 * 5
            or metadata.get("dataBytes") != frames.stat().st_size
            or metadata.get("dataSha256") != digest(frames)):
        raise ValueError("Blobby frame payload and metadata do not match.")

    appearance = CHARACTER / "appearance.bin"
    appearance_metadata = json.loads((CHARACTER / "appearance.json").read_text())
    if (appearance_metadata.get("bytes") != appearance.stat().st_size
            or appearance_metadata.get("sha256") != digest(appearance)
            or len(appearance_metadata.get("accessories", ())) != 17):
        raise ValueError("Blobby appearance payload and metadata do not match.")
