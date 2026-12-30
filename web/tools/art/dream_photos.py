"""Bake the supplied dream reference photographs into small, game-ready cards and lunar texture."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ref = Path('../docs/art_reference')
out = Path('src/areas/dream/art')

moon = np.array(Image.open(ref/'0A.Moon.Man.jpeg').convert('RGB'), dtype=float)
# Replace the photographed eyes and teeth with adjacent stone so only the rigged face shows.
for cx,cy,rx,ry,dx,dy in [(205,153,30,25,6,-49),(323,155,30,25,-6,-49),(263,234,69,29,9,54)]:
    yy,xx = np.mgrid[cy-ry:cy+ry,cx-rx:cx+rx]
    feather = np.clip((1-((xx-cx)/rx)**2-((yy-cy)/ry)**2)*3,0,1)[...,None]
    moon[yy,xx] = moon[yy,xx]*(1-feather)+moon[yy+dy,xx+dx]*feather
j, i = np.mgrid[0:512,0:1024]
a, b = (j+.5)*np.pi/512, (i+.5)*np.pi*2/1024 + np.pi
x, y, z = np.sin(a)*np.sin(b), np.cos(a), np.sin(a)*np.cos(b)
c = np.zeros((*x.shape,3))
weight = np.zeros(x.shape)
# Front, back, both profiles, north pole and south pole.
for cx,cy,u,v,n in [(262,201,x,y,z),(672,201,-x,y,-z),(1077,201,-z,y,x),
                     (264,567,z,y,-x),(672,565,x,-z,y),(1080,565,x,z,-y)]:
    m = np.maximum(0,n)**7
    r = np.clip(np.sqrt(u*u+v*v),.001,1)
    sample = moon[(cy-v/r*np.minimum(r,.89)*157).astype(int),(cx+u/r*np.minimum(r,.89)*153).astype(int)]
    c += m[...,None]*np.clip(sample,36,205)
    weight += m
Image.fromarray((c/weight[...,None]).astype('uint8')).save(out/'moon-atlas.png')

strike = np.array(Image.open(ref/'0A.Meteorite.Strike.jpeg').convert('RGB'), dtype=float)
def cloud(name, crop, kind):
    l,t,r,b = crop
    a = strike[t:b,l:r].copy()
    y,x = np.mgrid[t:b,l:r]
    warm = np.clip((a[:,:,0]-a[:,:,2]-12)/63,0,1)
    bright = np.clip((a[:,:,0]-38)/105,0,1)
    edge = np.minimum.reduce([x-l,r-1-x,y-t,b-1-y])
    alpha = warm*bright*np.clip(edge/16,0,1)
    if kind == 'ring':
        alpha *= np.clip(np.abs(x-671)/62,0,1)
    if kind == 'stem':
        alpha *= np.clip((91-np.abs(x-672))/24,0,1)
    rgba=np.dstack((a,alpha*255)).astype('uint8')
    Image.fromarray(rgba).save(out/(name+'.webp'), quality=88, method=6)

cloud('cap',(488,78,862,264),'cap')
cloud('ring',(347,158,994,325),'ring')
cloud('stem',(565,230,780,463),'stem')
cloud('base',(445,380,888,478),'base')
