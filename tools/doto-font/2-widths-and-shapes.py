# 2-widths-and-shapes.py <in> <out>: letters take only the width they need; digits stay equal so times line up
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph,GlyphComponent
src,dst=sys.argv[1:3];f=TTFont(src);G=f['glyf'];H=f['hmtx'];c=f.getBestCmap();DOT='roundDot'
def put(n,ds,adv):
    g=Glyph();g.numberOfContours=-1;g.components=[]
    for x,y in ds:
        m=GlyphComponent();m.glyphName=DOT;m.x=x;m.y=y;m.flags=0x4;g.components.append(m)
    G[n]=g;g.recalcBounds(G);H[n]=(adv,g.xMin)
# Character shapes: 7 rows from the top down, split by |, # is a dot. Edit these to change a character. (0, 1, B, D, V and . , are in 1-round-dots.py.)
NEW={'M':'#....#|##..##|#.##.#|#.##.#|#....#|#....#|#....#','W':'#....#|#....#|#....#|#.##.#|#.##.#|##..##|#....#','A':'.###.|#...#|#...#|#...#|#####|#...#|#...#','v':'.....|.....|#...#|#...#|#...#|.#.#.|..#..',
'5':'#####|#....|####.|....#|....#|....#|####.','6':'.###.|#....|#....|####.|#...#|#...#|.###.','9':'.###.|#...#|#...#|.####|....#|....#|.###.',
'&':'.##..|#....|#....|.#..#|#.#.#|#..#.|.##.#','c':'....|....|.###|#...|#...|#...|.###',
'f':'..##|.#..|.#..|####|.#..|.#..|.#..','t':'.#..|.#..|####|.#..|.#..|.#..|..##','k':'#...|#...|#..#|#.#.|##..|#.#.|#..#',
'r':'....|....|#.##|##..|#...|#...|#...','s':'....|....|.###|#...|.##.|...#|###.','j':'..#|...|.##|..#|..#|..#|..#|..#|##.','-':'...|...|...|###',':':'.|.|#|.|.|#|.',';':'..|..|.#|..|..|.#|.#|#.'}
for ch,rows in NEW.items():put(c[ord(ch)],[(65+j*100,650-i*100) for i,row in enumerate(rows.split('|')) for j,x in enumerate(row) if x=='#'],630)
digits={c[ord(x)] for x in '0123456789'}
for n in f.getGlyphOrder():
    g=G[n]
    if not g.isComposite() or n in digits or H[n][0]==0:continue
    ds=[(k.x,k.y) for k in g.components];a=min(x for x,_ in ds);w=max(x for x,_ in ds)-a;extra=30 if n==c[58] else 0
    put(n,[(x-a+65+extra,y) for x,y in ds],w+230+2*extra)
one=c[ord('1')];put(one,[(k.x-50,k.y) for k in G[one].components],530)  # half the spare space either side of the 1
f['hhea'].advanceWidthMax=max(w for w,_ in H.metrics.values());f['maxp'].recalc(f);f.save(dst)
print({x:H[c[ord(x)]][0] for x in 'AFILMWabfijlmrst:.,-10 '})
