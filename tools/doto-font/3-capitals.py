# 3-capitals.py <in> <out>: lowercase letters draw as capitals
import sys
from fontTools.ttLib import TTFont
f=TTFont(sys.argv[1]);c=f.getBestCmap()
for t in f['cmap'].tables:
    if not t.isUnicode():continue
    for u in list(t.cmap):
        k=chr(u).upper()
        if len(k)==1 and ord(k)!=u and ord(k) in c:t.cmap[u]=c[ord(k)]
f.save(sys.argv[2])
