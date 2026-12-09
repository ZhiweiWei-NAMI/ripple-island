"""Hand-authored pose curves, applied to real Blender pose bones in grounded game coordinates."""
import math as m
import bpy

def rad(a):return m.radians(a)
CLIPS={'idle': (8, True), 'walk': (8,True), 'tell': (6,False), 'attack':(8,False),
       'hit': (5,False), 'recover': (6,False), 'break': (6,False)}
BOSS={'red-fox','gold-fox','sea-lantern'}
DIRS=[('S',0),('SE',45),('E',90),('NE',135),('N',180),('NW',225),('W',270),('SW',315)]


def locked_leg(b,pre,foot,a,k,p,target_y,target_z,hip_y=0,hip_z=0):
    """Analytic 2-joint sagittal IK plus inverse ankle curl; no ground drift in planted states."""
    y1,z1=a[1]+hip_y,a[2]+hip_z
    dy,dz=target_y-y1,target_z-z1
    L1=m.hypot(k[1]-a[1],k[2]-a[2]);L2=m.hypot(p[1]-k[1],p[2]-k[2])
    d=m.hypot(dy,dz); reach=max(abs(L1-L2)+.002,min(L1+L2-.002,d))
    if d<1e-9:return
    dy,dz=dy*reach/d,dz*reach/d
    ang0=m.atan2(dz,dy)
    ref1=m.atan2(k[2]-a[2],k[1]-a[1]);ref2=m.atan2(p[2]-k[2],p[1]-k[1])
    norm=lambda x:m.atan2(m.sin(x),m.cos(x))
    bias=1 if norm(ref1-m.atan2(p[2]-a[2],p[1]-a[1]))>0 else -1
    turn=m.acos(max(-1,min(1,(L1*L1+reach*reach-L2*L2)/(2*L1*reach))))
    alpha=ang0+bias*turn
    beta=m.atan2(dz-L1*m.sin(alpha),dy-L1*m.cos(alpha))
    dr1=norm(alpha-ref1);dr2=norm(beta-ref2)
    b[pre+'.upper'].location=(0,hip_y,hip_z)
    b[pre+'.upper'].rotation_euler.x=dr1;b[pre+'.lower'].rotation_euler.x=norm(dr2-dr1)
    b[pre+'.'+foot].rotation_euler.x=-dr2

def pose(o, clip, i, n):
    b=o.rig.pose.bones
    for p in b:
        p.location=(0,0,0);p.rotation_euler=(0,0,0);p.scale=(1,1,1)
    def r(bn,x=0,y=0,z=0):
        if bn in b:b[bn].rotation_euler=(rad(x),rad(y),rad(z))
    def loc(bn,x=0,y=0,z=0):
        if bn in b:b[bn].location=(x,y,z)
    ph=i/n*2*m.pi
    e=i/max(1,n-1)
    rec=.5-.5*m.cos(m.pi*e)
    t=m.sin(ph);c=m.cos(ph)
    s=getattr(o,'scale',1)
    f=clip
    if o.family=='fox':
        h=.013*t
        lean=0;shift=0;spine=2*t;head=4*m.sin(ph+.65);sweep=0
        tail=5*c;ear=4*t;jaw=0;backspin=0
        if f=='walk':h=.028*m.sin(2*ph);lean=-2.5;spine=m.sin(2*ph)*3;tail=12*t;head=3*c;ear=6*c
        if f=='tell':
            h=-.225*rec;shift=.105*rec;lean= -12*rec
            tail=18*rec;head=-12*rec;ear=14*rec
            if o.gold:tail=-22*rec;lean=13*rec;sweep=-12*rec
            else:sweep=21*rec;spine=-8*rec
        if f=='attack':
            ext=[-.15,-.05,.24,.30,.20,.09,0,0][i]
            shift=-s*ext
            h=[-.17,.035,.14,.085,-.06,-.06,0,.0][i]
            lean=[-9,11,18,17,9,-3,0,0][i]
            sweep=([-12,-24,-40,-33,-22,-11,0,0] if o.gold else [26,30,5,-27,-28,-13,1,0])[i]
            tail=[19,24,22,3,-32,-17,9,3][i] * (-1 if o.gold else 1)
            ear=[12,14,17,17,4,-8,4,0][i]; jaw=[0,-5,-15,-15,-9,-2,0,0][i]
        if f=='hit':
            h=[0,-.12,-.08,-.03,0][i];shift=s*[0,.11,.08,.04,0][i];lean=[0,-21,-15,-7,0][i]
            head=[0,27,17,9,0][i];tail=[0,-30,-12,8,0][i];ear=[0,21,15,6,0][i]
        if f=='break':
            h=-.284*rec;lean=-18*rec;shift=.14*s*rec;tail=-24*rec;ear=26*rec;spine=-15*rec;head=21*rec
            backspin=12*rec
        if f=='recover':
            h=-.19*(1-rec);lean=-13*(1-rec);shift=.11*s*(1-rec);spine=-10*(1-rec);tail=14*m.sin(m.pi*e)*(1-e);ear=-11*(1-rec)
        loc('body',y=shift,z=s*h);r('body',x=lean*.42,y=backspin)
        r('chest',x=lean*.56,z=sweep*.68);r('neck',x=spine,z=sweep*.15);r('head',x=-spine*.60,z=head+sweep*.16)
        r('jaw',x=jaw);r('ear.L',x=ear,z=ear*.36);r('ear.R',x=ear*.72+2.5*m.sin(ph+2.1),z=-ear*.44)
        r('cheek.L',z=-sweep*.08);r('cheek.R',z=sweep*.08)
        r('tail.base',x=tail*.39,z=-sweep*.43+tail*.78)
        r('tail.mid',x=tail*.52,z=tail*.61)
        r('tail.tip',x=tail*.76,z=tail*.57)
        for j,(a,k,p) in o.legs.items():
            front=j.startswith('fore')
            sign=1 if j.endswith('.L') else -1
            y1,z1=a[1]+shift,a[2]+s*(h+(lean/160 if front else -lean/190))
            y2,z2=p[1],p[2]
            if f=='walk':
                side=sign if front else -sign
                y2+=s*.205*t*side
                z2+=s*.13*max(0,c*side)**1.4
            if f=='attack':
                y2+=s*((-.39 if front else .06)*[0,.22,.7,1,.8,.46,.15,0][i])
                z2+=s*((.20 if front else .11)*[0,.6,1,.42,.05,0,.05,0][i])
            if f=='break':
                y2+=s*(.14 if front else .06)*rec
            locked_leg(b,j,'paw',a,k,p,y2,z2,y1-a[1],z1-a[2])
        return

    # Archetype-specific kinetic envelopes. All footprints are runtime collision positions, not effect geometry.
    h=.02*t; pitch=2*t; yaw=2*c; shift=0; aim=3*t
    if clip=='walk':h=.023*m.sin(2*ph);pitch=3*m.sin(2*ph);yaw=4*t
    if clip=='tell':h=-rec*.13;pitch=rec*-20;yaw=rec*10;aim=rec*22;shift=.09*rec
    if clip=='attack':
        h=[-.08,.06,.15,.10,-.04,-.05,0,0][i]
        pitch=[-18,-12,12,21,14,7,2,0][i]
        shift=[.05,.06,-.1,-.27,-.21,-.12,-.045,0][i]
        yaw=[14,19,24,-22,-32,-19,-7,0][i];aim=[28,40,25,-27,-33,-16,-6,0][i]
    if clip=='hit':h=[0,-.11,-.07,-.04,0][i];pitch=[0,-24,-14,-7,0][i];yaw=[0,14,14,8,0][i];aim=[0,-32,-17,-9,0][i]
    if clip=='recover':h=-.13*(1-rec);pitch=-9*(1-rec);yaw=16*(1-rec);aim=-18*(1-rec)
    if clip=='break':h=-.235*rec;pitch=29*rec;yaw=10*rec;aim=35*rec;shift=.03*rec
    if o.family=='tanuki':
        if clip=='tell':pitch=-26*rec;aim=24*rec;h=-.17*rec;shift=.045*rec
        if clip=='attack':
            pitch=[-22,-20,-6,11,34,23,9,2][i]
            yaw=[-10,-29,-61,-96,64,43,15,0][i]
            aim=[22,28,22,-29,-39,-21,-12,0][i]
            shift=[.05,.08,.015,-.15,-.24,-.14,-.06,0][i]
    elif o.family=='lantern':
        if clip=='tell':pitch=-10*rec;aim=17*rec;h=-.105*rec;shift=.045*rec
        if clip=='attack':
            pitch=[-10,-20,-18,9,23,12,4,0][i]
            yaw=[9,8,6,6,-5,-7,-6,0][i]
            aim=[6,13,16,-39,-30,-19,-6,0][i]
            shift=[.05,.07,.015,-.08,-.161,-.11,-.052,0][i]
    elif o.family=='guard':
        if clip=='tell':pitch=-9*rec;aim=53*rec;h=-.12*rec;shift=.05*rec
        if clip=='attack':
            pitch=[-12,-16,-10,13,17,12,6,0][i]
            yaw=[20,29,24,-28,-31,-17,-7,0][i]
            aim=[51,47,31,-28,-40,-19,-5,0][i]
    elif o.family=='lighthouse':
        if clip=='tell':pitch=-19*rec;aim=35*rec;h=-.071*rec;shift=.036*rec
        if clip=='attack':
            pitch=[-16,-14,19,25,17,9,4,0][i]
            yaw=[10,14,15,-16,-17,-12,-7,0][i]
            aim=[35,45,38,-28,-31,-12,-4,0][i]
            shift=[.04,.04,-.02,-.12,-.13,-.12,-.08,0][i]
        if clip=='break':h=-.13*rec;pitch=-18*rec;yaw=0;aim=-9*rec;shift=.01*rec
    if o.family=='kite':
        # Backed by .32 world-unit minimum distance at rest. Clamp aggressive envelopes.
        loc('body',y=shift*.75,z=.058*t + max(-.07,h*.48))
        r('body',x=pitch*.42,y=aim*.36,z=yaw*.49)
        r('nose',x=aim*.43);r('rim.L',x=aim*.59,y=-aim*.25);r('rim.R',x=-aim*.57,y=aim*.33)
        r('tail.base',x=8*t+aim*.41,z=20*c+yaw*.60);r('tail.mid',x=20*m.sin(ph-1)+pitch*.56,z=14*m.cos(ph-.7))
        r('tail.tip',x=23*m.sin(ph-1.6)+pitch*.40,z=18*m.cos(ph-1.0))
    else:
        loc('body',y=shift,z=h*.67)
        r('body',x=pitch*.64,y=yaw*.24,z=yaw*.7)
        r('head',x=pitch*.54,y=4*t,z=aim*.5)
        r('jaw',x=aim*.43);r('cap',x=7*c+pitch*.7);r('handle',x=7*t+pitch*.38,z=yaw*.6)
        r('tail.base',x=8*t+pitch*.36,z=yaw+10*c);r('tail.mid',x=9*m.sin(ph-.8)+pitch*.32,z=12*m.cos(ph-.7));r('tail.tip',x=10*m.sin(ph-1.3),z=13*m.cos(ph-1))
        r('shield',x=aim*.70,y=aim*.43,z=yaw*.92)
        r('door',x=(52*rec if f=='break' else 8*max(0,t)),z=-yaw/3)
        r('pennant.base',y=8*t,z=11*c+yaw);r('pennant.tip',y=12*m.sin(ph-.8),z=17*m.cos(ph-.8))
        for j,sign in [('L',1),('R',-1)]:
            phase=ph if sign>0 else ph+m.pi
            step=m.sin(phase)
            for kind,jj,foot in [('fore',1,'paw'),('hind',-1,'paw'),('leg',1,'foot')]:
                name=kind+'.'+j
                if name+'.upper' not in b:continue
                a,k,p=(o.bones[name+'.'+part][0] for part in ('upper','lower',foot))
                y,z=p[1],p[2]
                hh=-.044+h*.33
                attack_y=0
                if f=='walk':
                    y+=.113*step*jj;z+=.085*max(0,m.cos(phase)*jj)
                    hh-=.017*m.cos(2*ph)
                if f=='attack':
                    y-=.085*max(0,pitch)/21 if (sign==1) else 0
                    hh-=.01
                locked_leg(b,name,foot,a,k,p,y,z,shift*.34,hh)
            r('shoulder.'+j,x=-aim*.56+8*step,y=sign*(-11+aim*.42),z=yaw*.35)
            r('wrist.'+j,x=aim*.73-9*step,y=sign*aim*.24)
            r('arm.high.'+j,x=aim*.65+9*step,y=sign*aim*.71,z=sign*aim*.26)
            r('arm.low.'+j,x=aim*.58-13*step,y=sign*aim*.48,z=sign*aim*.29)
            r('lamp.high.'+j,x=-aim*.59+9*step,y=sign*-aim*.80,z=-sign*aim*.17)
            r('lamp.low.'+j,x=-aim*.55-15*step,y=sign*-aim*.53,z=-sign*aim*.27)
            r('ear.'+j,x=aim*.47+6*step,z=sign*(aim*.37+10*step))

def animate(o):
    rig=o.rig;rig.animation_data_create()
    acts={}
    for k,(n,loop) in CLIPS.items():
        if k=='break' and o.key not in BOSS:continue
        action=bpy.data.actions.new(o.key+' • '+k)
        action.use_fake_user=True;rig.animation_data.action=action
        action['game_clip']=k;action['fps']=10;action['loop']=loop;action['frames']=n
        for i in range(n+(1 if loop else 0)):
            pose(o,k,i % n,n)
            for b in rig.pose.bones:
                if b.name.startswith('anchor.'):continue
                for prop in ('location','rotation_euler','scale'):
                    b.keyframe_insert(data_path=prop,frame=i+1,group=b.name)
        acts[k]=action
    rig.animation_data.action=acts['idle']
    return acts
