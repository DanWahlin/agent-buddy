# Blobby

Blobby is the VS Code chat pet, bundled as a single Agent Buddy character with
Stable and Insiders palettes and the 17 upstream accessories.

The source art is vendored from `microsoft/vscode` under the MIT License. The
exact upstream commit and every source SHA-256 are pinned in
`source/upstream.json`; the copied license is in `source/license/LICENSE.txt`.
Agent Buddy does not reproduce VS Code achievements or unlock gates: all
accessories are available to select in either palette.

## Regenerating

```bash
python3 -m pip install -r requirements-art.txt
python3 characters/blobby/tools/export_frames.py
python3 tools/character_pack.py build
```

The exporter converts the upstream 8x8-logical-pixel art with nearest-neighbor
sampling, generates the 13 Agent Buddy tracks and five blink levels, and builds
the optional appearance extension. `frames.bin`, `frames.json`,
`appearance.bin`, and `appearance.json` are committed so normal daemon/setup
installs need only the standard-library pack builder.

The Stable art is canonical. Insiders is a deterministic palette remap shared
with the firmware and desktop renderers. Accessories use upstream atlases and
rig anchors, including antenna occlusion. The propeller stays in its horizontal
rest pose outside of VS Code's falling state, which Agent Buddy does not model.
