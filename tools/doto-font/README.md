# Doto font scripts

These build the dot-matrix font's two files, `doto-400.ttf` (lowercase drawn as capitals) and `doto-400-mixed.ttf` (real lowercase). The website doesn't use this folder.

To change a character:

1. Install fontTools once: `pip install fonttools`.
2. Edit the character's dot pattern in `2-widths-and-shapes.py`, or in `1-round-dots.py` for 0, 1, B, D, V, full stop and comma.
3. Run `sh tools/doto-font/build.sh`. Add a folder name to write the fonts there instead, without touching the live ones.
4. Check it with `python3 tools/doto-font/show.py doto-400-mixed.ttf 'MW5'`, which prints characters as dots.

| Script | What it does |
|---|---|
| `1-round-dots.py` | Makes the dots round and larger, and redraws a few characters |
| `2-widths-and-shapes.py` | Gives letters their own widths and redraws the rest |
| `3-capitals.py` | Makes the capitals-only copy |

The starting font is our earlier version of Doto, which `build.sh` takes from git history (commit `66a99aa`), so it needs a full clone. Doto's licence is in `doto-OFL.txt`.
