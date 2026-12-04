# Devin

An original pocket terminal with a lavender shell, a plum screen, and a peach
signal light. It swivels and blinks, lowers its eyes while working, tilts when
it needs you, and bounces with a check mark when it finishes. It doesn't use
Cognition's logo or assets.

The procedural artwork is in `tools/export_frames.py`. It paints all 13 tracks
and five blink levels, then exports the standard full-frame RGB565 pack data.

```bash
python3 -m pip install -r requirements-art.txt
python3 characters/devin/tools/export_frames.py
python3 tools/character_pack.py build
```
