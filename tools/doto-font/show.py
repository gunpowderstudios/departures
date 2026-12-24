# show.py <font> <characters>: print characters as dots, e.g. show.py doto-400-mixed.ttf 'MW5'
import sys
from fontTools.ttLib import TTFont
def dots(f,ch):
    n=f.getBestCmap()[ord(ch)];g=f['glyf'][n]
    if g.isComposite():
        return n,f['hmtx'][n],[(k.x,k.y) for k in g.components],{k.glyphName for k in g.components}
    out=[];s=0
    for e in g.endPtsOfContours:
        p=g.coordinates[s:e+1];s=e+1;out.append((min(a for a,_ in p),min(b for _,b in p)))
    return n,f['hmtx'][n],out,None
def show(f,chs):
    for ch in chs:
        n,m,d,c=dots(f,ch);xs=min(x for x,_ in d);x1=max(x for x,_ in d);y0=min(y for _,y in d);y1=max(y for _,y in d)
        print(ch,n,'adv,lsb',m,'x',xs,x1,'y',y0,y1,c or '')
        for y in range(y1,y0-1,-100):print('   ',''.join('#' if any(abs(a-x)<20 and abs(b-y)<20 for a,b in d) else '.' for x in range(xs,x1+1,100)),y)
if __name__=='__main__':show(TTFont(sys.argv[1]),sys.argv[2])
