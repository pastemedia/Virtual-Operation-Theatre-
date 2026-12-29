"""Write a closed kidney-shaped test surface. Units are arbitrary."""
from math import sin,cos,pi,exp
from pathlib import Path
import sys

def generate(target):
    n, bands = 48,24
    points=[(0,0,-7)]
    for j in range(1,bands):
        phi=pi*j/bands
        for i in range(n):
            t=2*pi*i/n
            x,y=sin(phi)*cos(t),sin(phi)*sin(t)
            waist=max(0,y)*exp(-x*x*9)
            points.append((29*x,17*(y-.54*waist+.19*x*x),-7*cos(phi)))
    points.append((0,0,7))
    with target.open('w',encoding='ascii') as out:
        print('# Synthetic renal shape. No patient data.',file=out)
        for x,y,z in points:
            print(f'v {x:.6f} {y:.6f} {z:.6f}',file=out)
        for i in range(n):
            a,b=2+i,2+(i+1)%n
            print('f',1,b,a,file=out)
            for j in range(bands-2):
                print('f',a,b,a+n,file=out)
                print('f',a+n,b,b+n,file=out)
                a,b=a+n,b+n
            print('f',a,b,len(points),file=out)

if __name__=='__main__':
    generate(Path(sys.argv[1]))
