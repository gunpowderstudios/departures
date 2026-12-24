# 1-round-dots.py <in> <out> [dot size]: round, bigger dots and redrawn characters for our Doto
import sys,math
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables._g_l_y_f import Glyph,GlyphComponent
src,dst=sys.argv[1:3];SIZE=float(sys.argv[3]) if len(sys.argv)>3 else 61
f=TTFont(src);G=f['glyf'];H=f['hmtx'];c=f.getBestCmap();DOT='roundDot'
def dots(g):
    o=[];s=0
    for e in g.endPtsOfContours:
        p=g.coordinates[s:e+1];s=e+1;xs=[a for a,_ in p];ys=[b for _,b in p]
        if max(xs)-min(xs)!=52 or max(ys)-min(ys)!=52:return None
        o.append((min(xs)+26,min(ys)+26))
    return o
cells={n:dots(G[n]) for n in f.getGlyphOrder() if G[n].numberOfContours>0}
pen=TTGlyphPen(None);r=SIZE/2;k=r/math.cos(math.pi/8)
on=[(r*math.cos(-i*math.pi/4),r*math.sin(-i*math.pi/4)) for i in range(8)];of=[(k*math.cos(-(i+.5)*math.pi/4),k*math.sin(-(i+.5)*math.pi/4)) for i in range(8)]
q=lambda p:(round(p[0]),round(p[1]))
pen.moveTo(q(on[0]))
for i in range(8):pen.qCurveTo(q(of[i]),q(on[(i+1)%8]))
pen.closePath();f.setGlyphOrder(f.getGlyphOrder()+[DOT]);G[DOT]=pen.glyph();G[DOT].recalcBounds(G);H[DOT]=(0,G[DOT].xMin)
def put(n,ds,adv):
    g=Glyph();g.numberOfContours=-1;g.components=[]
    for x,y in ds:
        m=GlyphComponent();m.glyphName=DOT;m.x=x;m.y=y;m.flags=0x4;g.components.append(m)
    G[n]=g;g.recalcBounds(G);H[n]=(adv,g.xMin)
for n,ds in cells.items():
    if ds:put(n,ds,H[n][0])
# rows run from the top (y=624) down; 5 columns
NEW={'0':'.###.|#...#|#...#|#...#|#...#|#...#|.###.','1':'..#..|.##..|..#..|..#..|..#..|..#..|.###.',
'B':'####.|#...#|#...#|####.|#...#|#...#|####.','D':'####.|#...#|#...#|#...#|#...#|#...#|####.',
'V':'#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
'.':'.....|.....|.....|.....|.....|.##..|.##..',',':'.....|.....|.....|.....|.....|..#..|..#..|.#...',
';':'.....|..#..|..#..|.....|.....|..#..|..#..|.#...'}
for ch,rows in NEW.items():put(c[ord(ch)],[(65+j*100,650-i*100) for i,row in enumerate(rows.split('|')) for j,x in enumerate(row) if x=='#'],630)
# narrow characters: drop the empty column on each side
for ch in 'Iil.,;':
    n=c[ord(ch)];ds=[(k.x-100,k.y) for k in G[n].components];put(n,ds,430)
f['maxp'].recalc(f);f['hhea'].advanceWidthMax=max(w for w,_ in H.metrics.values());f.save(dst)
print(dst,'not on grid:',[n for n,d in cells.items() if not d])
