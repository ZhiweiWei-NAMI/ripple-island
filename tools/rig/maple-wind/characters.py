"""Original model designs derived from the approved Ripple Island shape boards, not cutouts."""
from geometry import *
from mathutils import Vector

def material_set(title,s):
    return {k:pmat(title+' | '+k,v) for k,v in s.items()}
def facial(o,x,y,z,sz,bone,mats,slant=15):
    for i in (-1,1):
        o.ico('Cut face • orbital mask '+str(i),(i*x,y,z),(sz[0]*1.27,sz[1]*.9,sz[2]*1.42),mats['face'],bone,rot=(0,i*slant,0))
        o.ico('Eye • honey-white almond '+str(i),(i*x,y-.015,z),(sz[0],sz[1],sz[2]),mats['eye'],bone,rot=(0,i*slant,0))

def fox(gold=False):
    key='gold-fox' if gold else 'red-fox'
    o=Craft(key,'Gold Maple Spirit' if gold else 'Red Maple Spirit'); o.family='fox'
    o.gold=gold
    s=.78 if gold else 1.06
    def P(x,y,z):return (x*s,y*s,z*s)
    def mat(**kw):return material_set(key,kw)
    D=mat(body='#cf9642' if gold else '#aa4229',head='#e4af57' if gold else '#cc592d',
          side='#b47836' if gold else '#853027',shade='#724629' if gold else '#662c23',
          bright='#f1c981' if gold else '#dd7641',face='#f7e3b8',ruff='#f1d9b1',
          core='#f9ecbd',nose='#412829',eye='#fff0b7',mark='#80512d' if gold else '#643323',
          ear='#dc9f72' if gold else '#dc956c',cream='#fbdfae',crest='#c69d37' if gold else '#d99137',
          veins='#e9b653',green='#68734c',leaf='#9ea05a' if gold else '#d06235',
          sun='#f1c252' if gold else '#f1a54b',darkleaf='#6e7549' if gold else '#a1452b')
    o.bone('body',P(0,.03,.70),'root');o.bone('chest',P(0,-.41,.88));o.bone('neck',P(0,-.56,1.08),'chest')
    o.bone('head',P(0,-.74,1.29),'neck')
    o.bone('jaw',P(0,-.91,1.14),'head')
    for q in [-1,1]:
        j='L' if q==1 else 'R'
        o.bone('ear.'+j,P(q*.27,-.67,1.56),'head')
        o.bone('cheek.'+j,P(q*.29,-.80,1.29),'head')
    o.anchor('anchor.head','head',P(0,-.77,1.77));o.anchor('anchor.hit','chest',P(0,-.62,1.04))
    o.anchor('anchor.attack','head',P(0,-1.26,1.20));o.anchor('anchor.weak','chest',P(0,-.78,.82))
    o.ico('Faceted haunch',(0,.26*s,.715*s),P(.42,.57,.39),D['body'],'body',sub=2,rot=(-14,0,0))
    o.ico('Deep coloured underbelly',P(0,.04,.60),P(.36,.57,.26),D['side'],'body',sub=2)
    o.ico('Broad shoulders',P(0,-.38,.83),P(.43,.39,.39),D['head'],'chest',sub=2,rot=(12,0,0))
    o.ico('Paper throat',P(0,-.56,.95),P(.36,.31,.42),D['ruff'],'neck',sub=2,rot=(-20,0,0))
    for q in [-1,1]:
        jitter=.03 if q==1 else 0
        for i in range(3):
            b=P(q*(.09+.105*i),-.76+.085*i,1.10+jitter+.035*i)
            e=P(q*(.15+.14*i),-.805+.11*i,.63+.10*i)
            o.leaf('Ruff fold '+str((q,i)),b,e,(.126-.014*i)*s,[D['face'],D['ruff'],D['cream']],'neck',face=(q*.40,-1,.15))
    vs=[(0,-1.075,1.20),(-.32,-.94,1.31),(-.46,-.68,1.39),(-.39,-.59,1.53),(-.24,-.61,1.65),(0,-.68,1.67),
        (.24,-.61,1.65),(.39,-.59,1.53),(.46,-.68,1.39),(.32,-.94,1.31)]
    o.fold('Angular red fox mask' if not gold else 'Soft-corner gold fox mask',[P(*p) for p in vs],
           P(0,-.162,.032),P(0,.25,-.071),[D['head'],D['bright'],D['body']],'head')
    o.ico('Back skull',P(0,-.67,1.43),P(.353,.306,.251),D['head'],'head',sub=2)
    for q in [-1,1]:
        j='L' if q==1 else 'R'
        tip=1.985 if not gold else 1.94
        # Each ear is thick and readable from behind; dimensions are slightly asymmetric.
        o.fold('Creased pointed ear '+j,[P(q*.16,-.715,1.54),P(q*.23,-.62,tip+q*.025),
                 P(q*.36,-.57,tip-.13),P(q*.462,-.608,1.54),P(q*.33,-.717,1.50)],
               P(q*.015,-.098,.041),P(0,.16,-.035),[D['body'],D['shade'],D['head']],'ear.'+j)
        o.fold('Paper inner ear '+j,[P(q*.213,-.767,1.58),P(q*.251,-.72,tip-.106),
                 P(q*.332,-.693,tip-.182),P(q*.397,-.686,1.565)],P(0,-.023,.019),
               P(0,.011,0),[D['ear'],D['bright']],'ear.'+j)
        o.fold('Cream cheek flange '+j,[P(q*.012,-1.142,1.191),P(q*.206,-1.025,1.302),P(q*.449,-.79,1.380),
                 P(q*.517,-.71,1.318),P(q*.464,-.76,1.269),P(q*.298,-.935,1.146),P(q*.101,-1.085,1.132)],
               P(q*.013,-.013,-.011),P(0,.051,-.035),[D['face'],D['ruff'],D['core']],'cheek.'+j)
        # Glowing eye cutouts follow the faceted face; visibly not billboard dots.
        o.fold('Obsidian eye seam '+j,[P(q*.125,-1.052,1.397),P(q*.265,-.974,1.432),
                                     P(q*.319,-.927,1.449),P(q*.266,-.98,1.374),P(q*.190,-1.026,1.365)],
               P(q*.004,-.022,.004),P(0,.007,0),[D['shade'],D['mark']],'head')
        o.fold('Thin amber eye '+j,[P(q*.131,-1.096,1.401),P(q*.254,-1.029,1.442),
                                  P(q*.303,-.98,1.446),P(q*.249,-1.041,1.386),P(q*.183,-1.077,1.382)],
               P(0,-.008,.003),P(0,.008,0),[D['eye'],D['core']],'head')
        o.leaf('Painted brow '+j,P(q*.085,-1.028,1.478),P(q*.318,-.884,1.522),.028*s,
               [D['shade'],D['body']],'head',face=(q*.43,-1,.60))
    o.ico('Ivory lower muzzle',P(0,-.986,1.145),P(.211,.138,.075),D['cream'],'jaw',sub=2)
    o.tube('Soot nose',[P(0,-1.166,1.22),P(0,-1.206,1.195),P(0,-1.153,1.15)],
           [.074*s,.058*s,.023*s],[D['nose']],'head',sides=6)
    o.leaf('Little maple crest',P(0,-.956,1.496),P(0,-.938,1.699),.111*s,[D['sun'],D['crest'],D['veins']],
           'head',face=(0,-1,.28),notch=True)
    o.legs={}
    for front in [True,False]:
        for q in [-1,1]:
            j=('fore' if front else 'hind')+('.L' if q==1 else '.R')
            x=(.29 if front else .31)*q
            a=P(x,-.39 if front else .39,.74 if front else .69)
            k=P(x,-.28 if front else .22,.40 if front else .39)
            e=P(x,-.49 if front else .46,.16)
            o.bone(j+'.upper',a,'root');o.bone(j+'.lower',k,j+'.upper');o.bone(j+'.paw',e,j+'.lower')
            o.anchor('anchor.sole.'+j,j+'.paw',P(x,e[1]/s-.042,.025))
            o.legs[j]=(a,k,e)
            # Anatomical centres for the four legs, with global rest coordinates for hard-paper facets.
            o.tube('Tapered upper '+j,[P(x,a[1]/s,a[2]/s+.12),a,k],
                   [(s*.15,s*.17),(s*.159,s*.18),(s*.096,s*.107)],[D['body'],D['side'],D['head']],j+'.upper',sides=6)
            o.tube('Angled shank '+j,[k,e],[(s*.096,s*.108),(s*.076,s*.075)],[D['side'],D['shade']],j+'.lower',sides=6)
            o.ico('Paw '+j,P(x,e[1]/s-.055,.090),P(.113,.151,.103),D['ruff'] if (front and q==1) or gold else D['shade'],j+'.paw',sub=2,cap=.025)
            for ox in [-.057,0,.057]:
                o.ico('Folded toe '+j+str(ox),P(x+ox,e[1]/s-.161,.064),P(.025,.022,.045),
                      D['cream'] if (front and q==1) or gold else D['side'],j+'.paw',sub=1,cap=.025)
    # Separate, actually different tail geometry: gold ends in a round curled crescent; red ends in a pointed leaf fan.
    tailpts=[P(0,.51,.73),P(0,.76,.94),P(.035,1.03,1.12),P(.114,1.16,1.42),
             P(.20,1.14,1.71),P(.27,.99,1.94),P(.33,.84,2.010)] if gold else [
             P(0,.45,.73),P(.03,.72,.83),P(.09,1.02,1.00),P(.154,1.21,1.25),
             P(.239,1.25,1.53),P(.360,1.08,1.82),P(.487,.94,1.995)]
    o.bone('tail.base',tailpts[1],'body'); o.bone('tail.mid',tailpts[3],'tail.base');o.bone('tail.tip',tailpts[5],'tail.mid')
    o.anchor('anchor.tail.tip','tail.tip',tailpts[-1])
    widths=[.106,.144,.27,.31,.258,.155,.101] if gold else [.12,.195,.32,.38,.37,.227,.013]
    o.tube('Single weighted tail / sculpted paper bands',tailpts,[(v*s,v*s*.75) for v in widths],
           [D['body'],D['bright'],D['ruff'],D['shade']],'tail.base',sides=9,
           weights=[{'body':.4,'tail.base':.6},{'tail.base':1},{'tail.base':.65,'tail.mid':.35},
                    {'tail.mid':1},{'tail.mid':.66,'tail.tip':.34},{'tail.tip':1},{'tail.tip':1}],
           stripe=[3,0,0,1,1,2])
    if gold:
        o.ico('Rounded gold tail cap',tailpts[-1],P(.106,.094,.102),D['cream'],'tail.tip',sub=2,rot=(-28,14,0))
    else:
        for i,(x,y,z) in enumerate([(.694,.872,2.085),(.488,.989,2.133),(.380,1.120,2.019)]):
            o.leaf('Tail pointed leaf '+str(i),P(.285,1.18,1.63),P(x,y,z),(.22-.035*i)*s,
                   [D['cream'],D['bright'],D['ruff']],'tail.tip',face=(.62,-.38,.11))
    for q in [-1,1]:
        bs=P(q*.316,.02,1.01)
        for k in range(3):
            o.leaf('Layered shoulder foliage '+str((q,k)),bs,P(q*(.56-.027*k),.19+.15*k,1.16-.06*k),(.106-.009*k)*s,
                   [D['leaf'],D['darkleaf'],D['sun']],'chest',face=(0,-.54,.81),notch=(k==0 and not gold))
    o.scale=s
    return o

def raccoon():
    o=Craft('leaf-tanuki','Leaf Spiral Tanuki');o.family='tanuki'
    D=material_set(o.key,dict(russet='#a86536', clay='#bc7e48', wheat='#d4a16a', cream='#f4dbab', gold='#e7a54d',
        mask='#39272a', umber='#684230', paw='#55413b', vein='#b3743e', orange='#bb592e', inside='#b64f42',black='#35242c'))
    o.bone('body',(0,.04,.57),'root');o.bone('head',(0,-.38,.75));o.bone('jaw',(0,-.63,.56),'head')
    o.bone('tail.base',(.02,.48,.61));o.bone('tail.mid',(.17,.77,.88),'tail.base');o.bone('tail.tip',(.23,.66,1.31),'tail.mid')
    o.anchor('anchor.attack','head',(0,-.78,.54));o.anchor('anchor.tail.tip','tail.tip',(.26,.52,1.50))
    o.ico('Round earthen belly',(0,.09,.58),(.45,.57,.367),D['russet'],'body',sub=2)
    o.ico('Chest bib',(0,-.27,.47),(.30,.27,.265),D['wheat'],'body',sub=2)
    o.ico('Flattened origami head',(0,-.51,.65),(.448,.363,.318),D['clay'],'head',sub=2,rot=(15,0,0))
    for sign,j in [(-1,'R'),(1,'L')]:
        o.bone('ear.'+j,(sign*.23,-.36,.81),'head')
        o.fold('Cream-backed ear '+j,[(sign*.167,-.46,.81),(sign*.276,-.38,1.156),
            (sign*.374,-.339,1.070),(sign*.398,-.385,.84)],(sign*.006,-.067,.01),(0,.087,-.017),[D['cream'],D['russet'],D['clay']],'ear.'+j)
        o.fold('Inner shadow '+j,[(sign*.215,-.508,.85),(sign*.281,-.446,1.078),(sign*.356,-.46,.87)],(0,-.018,.0),(0,.026,0),[D['paw'],D['inside']],'ear.'+j)
        # Continuous cream mask surround, raised paper dark mask inset, happy-arc eye cutout.
        for name,mul,z,y,mat in [('Cream cheek',1,.62,-.793,D['cream']),('Dark raccoon mask',.80,.638,-.826,D['mask'])]:
            x=sign*.175
            a=[(x+dx*mul*sign,y+dy,z+dz*mul) for dx,dy,dz in
             [(-.17,-.002,-.041),(-.10,-.023,.067),(.018,-.016,.116),(.194,.095,.041),(.248,.216,-.059),(.073,-.002,-.095)]]
            o.fold(name+' '+j,a,(0,-.029,0),(0,.005,.011),[mat,mat],'head')
        o.tube('Cream eye smile '+j,[(sign*.14,-.873,.629),(sign*.187,-.881,.667),(sign*.226,-.858,.668),(sign*.265,-.834,.639)],
               [.013,.016,.015,.012],[D['cream']],'head',sides=6)
        o.ico('Lower cheek '+j,(sign*.181,-.772,.557),(.136,.093,.068),D['wheat'],'jaw',sub=2)
    o.ico('Rounded soot nose',(0,-.894,.566),(.065,.039,.044),D['black'],'head',sub=2)
    o.tube('Spiral leaf striped tail',[(.06,.43,.61),(.13,.63,.77),(.18,.79,.99),(.22,.74,1.23),(.24,.64,1.40),(.27,.52,1.49)],
        [.103,.21,.28,.283,.22,.045],[D['umber'],D['orange'],D['clay'],D['wheat']],'tail.base',sides=9,
        weights=[{'body':.5,'tail.base':.5},{'tail.base':1},{'tail.mid':1},{'tail.mid':.5,'tail.tip':.5},{'tail.tip':1},{'tail.tip':1}],stripe=[0,2,0,2,1])
    o.leaf('Maple badge on curled tail',(.26,.455,1.173),(.362,.524,1.545),.151,[D['gold'],D['orange'],D['wheat']],'tail.tip',face=(.35,-1,.4),notch=True)
    for f in [True,False]:
        for q,jj in [(-1,'R'),(1,'L')]:
            j=('fore' if f else 'hind')+'.'+jj
            y=(-.35 if f else .36);a=(q*.26,y,.439);k=(q*.275,y+(.065 if f else -.04),.224);p=(q*.28,y-.05,.103)
            o.bone(j+'.upper',a,'root');o.bone(j+'.lower',k,j+'.upper');o.bone(j+'.paw',p,j+'.lower')
            o.anchor('anchor.sole.'+j,j+'.paw',(p[0],p[1]-.03,.027))
            o.tube('Leg cuff '+j,[a,k],[.116,.078],[D['russet'],D['clay']],j+'.upper',sides=6)
            o.tube('Short elbow '+j,[k,p],[.079,.067],[D['umber']],j+'.lower',sides=6)
            o.ico('Tanuki foot '+j,(p[0],p[1]-.04,.093),(.091,.138,.077),D['paw'],j+'.paw',sub=2,cap=.021)
    return o

def lantern_sprite():
    o=Craft('lantern-spirit','Lantern Sprite');o.family='lantern'
    D=material_set(o.key,dict(clay='#c74c36',red='#b73a2c',bright='#e6744c',dark='#702f38',
        hem='#edae54',cap='#543c47',sole='#65505e',flag='#b14438',lit='#ffdd8c',
        leaf='#f9ebc4'))
    hi=pmat('Lantern sprite / floating fire','#ffe8a2',.28)
    o.bone('body',(0,0,.88),'root');o.bone('cap',(0,0,1.44));o.bone('handle',(0,0,1.56),'cap')
    o.bone('pennant.base',(.18,.18,1.53),'cap');o.bone('pennant.tip',(.44,.20,1.47),'pennant.base')
    o.anchor('anchor.head','handle',(0,0,1.79));o.anchor('anchor.attack','body',(0,-.49,.92))
    # The shell is thick even on the rear side. Subtle stacked seam lines follow body rotation.
    elev=[.50,.56,.68,.81,1.0,1.17,1.31,1.4,1.44]
    scales=[.18,.32,.404,.453,.481,.46,.366,.278,.213]
    o.tube('Eight-facet lantern shade',[(0,0,z) for z in elev],[(r,r*.82) for r in scales],
        [D['clay'],D['bright'],D['red'],D['dark']],'body',sides=10)
    for i,(z,r) in enumerate(zip(elev[1:-1],scales[1:-1])):
        o.cyl('Stacked paper crease '+str(i),(0,0,z),r+.001,.012,10,[D['hem'] if i in (0,5) else D['red']],'body')
    o.cyl('Ring at neck',(0,0,1.44),.226,.12,10,[D['cap'],D['dark']],'cap',top=.19)
    o.cyl('Foot collar',(0,0,.49),.218,.108,8,[D['cap'],D['dark']],'body',top=.24)
    o.tube('Folded black loop',[(0,-.105,1.48),(0,-.159,1.627),(0,-.103,1.752),
             (0,.021,1.788),(0,.158,1.737),(0,.165,1.608),(0,.09,1.49)],
           [.040,.050,.045,.041,.051,.046,.041],[D['cap'],D['dark']],'handle',sides=6)
    for i,(x,z) in enumerate([(1,0),(0,1),(-1,0),(0,-1)]):
        s=.12
        o.leaf('Fire applique petal '+str(i),(x*.042,-.401,.97+z*.042),(x*.197,-.393,.97+z*.176),.059,
               [hi,D['leaf'],D['lit']],'body',face=(0,-1,0))
    o.ico('Fire heart',(0,-.409,.97),(.032,.024,.034),hi,'body',sub=2)
    for y in [.22,.266]:
        o.fold('Fluttering tied paper '+str(y),[(.128,y,1.54),(.33,y+.014,1.54),(.53,y+.032,1.45),
                  (.39,y+.05,1.395),(.25,y+.02,1.477)],(0,-.024,.012),(0,.013,-.006),
               [D['bright'],D['flag']],'pennant.tip')
    for q,j in [(-1,'R'),(1,'L')]:
        x=q*.182
        o.bone('leg.'+j+'.upper',(x,0,.48),'root')
        o.bone('leg.'+j+'.lower',(x,.058,.28),'leg.'+j+'.upper')
        o.bone('leg.'+j+'.foot',(x,-.017,.146),'leg.'+j+'.lower')
        o.anchor('anchor.sole.'+j,'leg.'+j+'.foot',(x,-.056,.024))
        o.tube('Shade leg '+j,[(x,0,.49),(x,.058,.28)],[(.092,.110),(.08,.083)],[D['cap'],D['dark']],'leg.'+j+'.upper',sides=6)
        o.tube('Shade shin '+j,[(x,.058,.28),(x,-.017,.146)],[.088,.069],[D['cap']],'leg.'+j+'.lower',sides=6)
        o.ico('Lobed stone boot '+j,(x,-.051,.115),(.129,.198,.122),D['sole'],'leg.'+j+'.foot',sub=2,cap=.023)
    return o

def kite():
    o=Craft('paper-kite','Ground-skimming Paper Kite');o.family='kite'
    D=material_set(o.key,dict(cream='#f2d797',whiten='#f8ecc6',mustard='#dca34d',teal='#538279',
        hemlock='#9a734a',lightwood='#e2bb75',line='#412c32',coral='#b85b48',red='#a04438',pink='#d68767'))
    o.bone('body',(0,0,.93),'root');o.bone('nose',(0,0,1.21));o.bone('rim.L',(.25,0,.91));o.bone('rim.R',(-.25,0,.97))
    o.bone('tail.base',(.525,.035,.95));o.bone('tail.mid',(.72,.106,.70),'tail.base');o.bone('tail.tip',(.915,.22,.51),'tail.mid')
    o.anchor('anchor.attack','nose',(0,-.16,1.08));o.anchor('anchor.body','body',(0,-.13,.93))
    o.anchor('anchor.tail.tip','tail.tip',(1.14,.23,.43))
    # Bent composite board. The four actual faces are independently weighted into hinged paper ribs.
    top=(.185,.01,1.432);bot=(-.164,-.002,.543);le=(-.631,.074,1.018);ri=(.611,.037,.901);mid=(.021,-.143,.971)
    vs=[top,le,bot,ri,mid]
    w=[{'nose':.68,'body':.32},{'rim.R':1},{'body':1},{'rim.L':1},{'body':1}]
    # Add in-panel inset triangle strips as individually dyed regions, not a baked print.
    f=[];ma=[]
    def cut(p,q,lam):return tuple(p[i]+(q[i]-p[i])*lam for i in range(3))
    def W(p,q,lam):return {k:(1-lam)*p.get(k,0)+lam*q.get(k,0) for k in p.keys()|q.keys()}
    for i in range(4):
        j=(i+1)%4; k=len(vs)
        eta=.30 if i%2==0 else .28
        vs.extend([cut(vs[i],mid,eta),cut(vs[j],mid,eta)])
        w.extend([W(w[i],w[4],eta),W(w[j],w[4],eta)])
        f.extend([(i,j,k+1,k),(k,k+1,4)]);ma.extend([2+(i%2),i%2])
    # Reverse behind the braces is distinct, with natural seams.
    f.extend([(0,2,1),(0,3,2)]);ma.extend([4,2])
    o.mesh('Four colored origami facets (soft-bound hems)',vs,f,[D['cream'],D['whiten'],D['mustard'],D['teal'],D['hemlock']],
           'body',ma,w)
    for side,end,k in [('Left',le,'rim.R'),('Right',ri,'rim.L'),('Nose',top,'nose'),('Lower',bot,'body')]:
        point=Vector(end)+Vector((0,-.031,0))
        o.tube('Balsa brace '+side,[(.021,-.168,.971),point],[.042,.023],[D['lightwood'],D['hemlock']],'body',sides=5,
               weights=[{'body':1},{k:1}])
    o.ico('Red center knot',(.03,-.182,.97),(.082,.037,.071),D['coral'],'body',sub=1)
    for sign in [-1,1]:
        o.ico('Inlaid paper eye '+str(sign),(.026+sign*.145,-.135,.99+sign*.041),(.036,.022,.051),
              D['line'],'body',sub=2,rot=(0,sign*18,0))
    o.ico('Scarlet tail knot',(.60,.023,.910),(.087,.051,.081),D['red'],'tail.base',sub=1)
    for d in [0,.073]:
        pos=[(.59,.03,.91+d),(.65,.065,.782+d),(.73,.105,.65+d),(.87,.17,.51+d),(1.08,.20,.449+d),(1.16,.25,.531+d)]
        verts=[]
        for i,(x,y,z) in enumerate(pos):
            ww=[.044,.061,.072,.073,.068,.030][i]
            verts.extend([(x,y-ww,z+ww*.49),(x+.021,y+ww,z-ww*.51)])
        faces=[(i,i+1,i+3,i+2) for i in range(0,10,2)]
        weights=[{'tail.base':1},{'tail.base':1},{'tail.base':.34,'tail.mid':.66},{'tail.mid':.56,'tail.tip':.44},{'tail.tip':1},{'tail.tip':1}]
        ob=o.mesh('Long two-sided paper ribbon '+str(d),verts,faces,[D['red'],D['coral'],D['pink']],'tail.base',
                  [0,1,2,1,0],[k for k in weights for _ in (0,1)])
        mod=ob.modifiers.new('Folded paper thickness','SOLIDIFY');mod.thickness=.011
    o.rig=None
    return o

def wind_guard():
    o=Craft('wind-guard','Wind Guard');o.family='guard'
    D=material_set(o.key,dict(paper='#e5d8b8',cream='#fae6ba',tan='#bfaa89',cape='#42908e',
        deep='#256163', teal='#367c83', sky='#6ab3b0',nose='#211d29', eye='#ffefb7',
        boot='#654449', hard='#77615f',sand='#ce9653',edge='#e6bb75'))
    o.bone('body',(0,0,.72),'root');o.bone('head',(0,-.03,1.26))
    o.bone('tail.base',(0,.27,1.02));o.bone('tail.mid',(.10,.43,.98),'tail.base');o.bone('tail.tip',(.28,.59,.83),'tail.mid')
    for q,j in [(-1,'R'),(1,'L')]:
        x=q*.23;y=.009
        o.bone('leg.'+j+'.upper',(x,y,.61),'root');o.bone('leg.'+j+'.lower',(x,y+.04,.40),'leg.'+j+'.upper')
        o.bone('leg.'+j+'.foot',(x,y-.03,.155),'leg.'+j+'.lower')
        o.anchor('anchor.sole.'+j,'leg.'+j+'.foot',(x,-.077,.024))
        o.tube('Pleated thigh '+j,[(x,y,.67),(x,y+.04,.4)],[(.169,.147),(.138,.131)],[D['paper'],D['tan']],'leg.'+j+'.upper',sides=6)
        o.tube('Pleated greave '+j,[(x,y+.04,.4),(x,y-.03,.155)],[.129,.106],[D['tan'],D['paper']],'leg.'+j+'.lower',sides=6)
        o.ico('Rounded paper boot '+j,(x,-.087,.118),(.143,.191,.128),D['boot'],'leg.'+j+'.foot',sub=2,cap=.024)
        x=q*.355
        o.bone('shoulder.'+j,(x,-.016,1.006));o.bone('wrist.'+j,(x*1.13,-.231,.782),'shoulder.'+j)
        o.tube('Thick shoulder '+j,[(x*.78,-.014,1.06),(x*1.19,-.064,.921),(x*1.13,-.231,.782)],
               [.129,.148,.082],[D['tan'],D['paper'],D['cream']],'shoulder.'+j,sides=6)
        o.ico('Wrist '+j,(x*1.13,-.240,.782),(.104,.087,.105),D['hard'],'wrist.'+j,sub=1)
    o.bone('shield',(.438,-.337,.82),'wrist.L')
    o.anchor('anchor.attack','shield',(.45,-.52,.84));o.anchor('anchor.head','head',(0,-.09,1.84))
    o.tube('Paper tunic body',[(0,0,.62),(0,0,.86),(0,0,1.035),(0,-.008,1.14)],[(.347,.215),(.344,.27),(.393,.243),(.243,.217)],
           [D['paper'],D['tan'],D['cream']],'body',sides=7)
    o.tube('Loop of Teal scarf',[(0,0,1.04),(0,0,1.15),(0,0,1.236)],[(.276,.214),(.25,.233),(.213,.194)],
        [D['sky'],D['cape'],D['teal']],'body',sides=8)
    o.leaf('Long teal scarf 01',(.018,.145,1.134),(.37,.668,.569),.149,[D['cape'],D['teal'],D['sky']],'tail.mid',face=(0,-.21,1))
    o.leaf('Long teal scarf 02',(-.06,.16,1.082),(-.31,.706,.683),.12,[D['teal'],D['deep'],D['cape']],'tail.tip',face=(0,-.21,1))
    for q,j in [(-1,'R'),(1,'L')]:
        o.fold('Asymmetric armor paper skirt '+j,[(0,-.228,.816),(q*.38,-.175,.833),(q*.375,-.203,.510),
                  (q*.19,-.252,.577)],(.0,-.062,.015),(0,.082,0),[D['cream'],D['paper'],D['tan']],'body')
    head=[(-.37,-.182,1.35),(-.31,-.247,1.54),(-.17,-.201,1.67),(.095,-.183,1.70),
          (.321,-.196,1.536),(.399,-.174,1.34),(.236,-.262,1.195),(-.197,-.285,1.193)]
    o.fold('Folded helmet front geometry',head,(0,-.12,.021),(0,.385,.0),[D['paper'],D['cream'],D['tan']],'head')
    o.ico('Bulb helmet back',(0,.049,1.416),(.373,.333,.286),D['paper'],'head',sub=2)
    slit=[(-.232,-.320,1.48),(-.037,-.354,1.45),(.128,-.352,1.45),(.252,-.300,1.511),
          (.169,-.352,1.362),(-.044,-.370,1.313),(-.181,-.352,1.36)]
    o.fold('Angular eye slit',slit,(0,-.019,0),(0,.02,-.008),[D['nose'],D['nose']],'head')
    for sign in (-1,1):
        o.ico('Fire slit eye '+str(sign),(sign*.102,-.377,1.399),(.047,.019,.034),D['eye'],'head',sub=2,rot=(0,sign*-27,0))
    o.leaf('Breeze pennant helmet',(-.01,.03,1.65),(-.285,.189,1.897),.127,[D['paper'],D['cream'],D['tan']],
           'head',face=(0,-1,.20))
    # Shield: tilted true 3D hexagon with inlaid broad stripes clipped to each panel's perimeter.
    x,z=.46,.85
    def pl(px,pz,d=0):return (x+px,-.455+.27*px+.047*pz+d,z+pz)
    poly=[(-.31,.25),(-.045,.46),(.28,.30),(.326,-.16),(.074,-.454),(-.301,-.29)]
    o.fold('Beveled birch shield edge',[pl(*p) for p in poly],(0,-.012,0),(0,.10,0),[D['edge'],D['cream'],D['sand']],'shield')
    inpoly=[(a*.86,b*.87) for a,b in poly]
    def clipped(poly,axis):
        out=[]
        for i,p in enumerate(poly):
            q=poly[(i+1)%len(poly)];a,b=axis(p),axis(q)
            if a>=0:out.append(p)
            if (a<0) != (b<0):
                e=a/(a-b);out.append(tuple(u+(v-u)*e for u,v in zip(p,q)))
        return out
    for i,(lo,hi) in enumerate(zip([-.86,-.34,-.12,.12,.35],[-.34,-.12,.12,.35,.90])):
        stripe=clipped(clipped(inpoly,lambda p:p[1]-.63*p[0]-lo),lambda p:hi-(p[1]-.63*p[0]))
        if len(stripe)<3:continue
        o.fold('Shield teal diagonal inlay '+str(i),[pl(*p,-.032) for p in stripe],
               (0,-.006,0),(0,.008,0),[D[['sky','teal','cape','deep','teal'][i]]],'shield')
    return o

def lighthouse():
    o=Craft('sea-lantern','Sea Lantern Sentinel');o.family='lighthouse'
    D=material_set(o.key,dict(ivory='#e7cba0',bright='#f7e2b7',sand='#c8a476',tan='#b08867',
        gold='#eab163', darkgold='#ba7850', tile='#923f37',red='#be6047',
        roofshade='#754038', stone='#604b63', stonelit='#857086', stonedark='#3b3047',
        rope='#b78652', ropelight='#e1b681', teal='#467977',cream='#ffdead', fire='#ffd17a',
        core='#fff0ad',ruby='#da7546'))
    inner=pmat('Lighthouse / fire in translucent paper','#ffd879',.72)
    weak=pmat('Lighthouse / exposed warm crystal','#fff096',1.28)
    o.bone('body',(0,0,.81),'root');o.bone('head',(0,0,1.91))
    o.bone('door',(0,-.340,1.383));o.bone('pennant.base',(0,0,2.70),'head')
    o.bone('pennant.tip',(.266,.03,2.739),'pennant.base');o.anchor('anchor.head','head',(0,0,2.85))
    o.anchor('anchor.weak','body',(0,-.369,1.169));o.anchor('anchor.attack','body',(0,-.76,1.54))
    # Folded edges curve outward near the base. Back carries warm carved ribs, not a mirrored front.
    o.cyl('Tower lower band',(0,0,.79),.706,.173,8,[D['sand'],D['tan'],D['ivory']], 'body',top=.58,rotation_deg=22.5)
    o.cyl('Tapered paper tower',(0,0,1.324),.665,1.06,8,[D['ivory'],D['bright'],D['sand'],D['bright']], 'body',top=.298,rotation_deg=22.5)
    o.cyl('Thin gold tracing',(0,0,.899),.642,.044,8,[D['gold'],D['darkgold']], 'body',top=.623,rotation_deg=22.5)
    o.cyl('Eave ledge',(0,0,1.89),.414,.101,8,[D['ivory'],D['tan'],D['sand']], 'body',top=.361,rotation_deg=22.5)
    o.cyl('Octagonal warm cabin',(0,0,2.08),.33,.295,8,[D['darkgold'],D['rope']], 'head',top=.339,rotation_deg=22.5)
    o.cyl('Tower fire-lamp roof',(0,0,2.337),.462,.211,8,[D['red'],D['tile'],D['roofshade']], 'head',top=.15,rotation_deg=22.5)
    o.cyl('Tile rim',(0,0,2.25),.476,.061,8,[D['tile'],D['roofshade']], 'head',top=.469,rotation_deg=22.5)
    o.ico('Folded brass spire',(0,0,2.555),(.127,.125,.153),D['gold'],'head',sub=1)
    for k in range(4):
        a=k*m.pi*.5;u=Vector((m.cos(a),m.sin(a),0));v=Vector((-m.sin(a),m.cos(a),0))
        side=lambda x,z:tuple(.315*u+x*v+Vector((0,0,z)))
        for j in [-1,1]:
            o.fold('Window fire pane '+str((k,j)),[side(j*t,q) for t,q in [(.018,1.973),(.109,1.976),(.109,2.187),(.019,2.193)]],
                   tuple(u*.015),tuple(-u*.015),[inner,D['cream']],'head')
    o.fold('Warm inset arched pane',[(-.077,-.523,1.052),(.077,-.523,1.052),(.085,-.454,1.279),
               (.062,-.426,1.422),(-.067,-.426,1.422),(-.090,-.449,1.306)],(0,-.026,0),(0,.108,0),
           [inner,D['gold']],'body')
    o.ico('Warm crystal behind hinged gate',(0,-.565,1.196),(.104,.045,.141),weak,'body',sub=1)
    o.fold('Hinged chest gate / exposes crystal on break',[(-.131,-.58,.966),(.132,-.58,.970),(.133,-.521,1.243),
               (.093,-.473,1.417),(-.092,-.473,1.417),(-.136,-.519,1.24)],(0,-.045,0),(0,.05,0),
           [D['sand'],D['gold'],D['ivory']],'door')
    for dx in [-.066,.066]:
        o.leaf('Refracted chest window '+str(dx),(dx,-.608,1.055),(dx,-.538,1.354),.033,
               [inner,D['cream']],'door',face=(0,-1,.14))
    o.tube('Pennant slender pole',[(0,0,2.46),(0,0,2.714)],[.038,.025],[D['rope']],'head',sides=6)
    pa=[(0,-.018,2.701),(.22,.013,2.767),(.487,.029,2.719),(.652,.059,2.746),
        (.549,.048,2.632),(.466,.035,2.604),(.208,.016,2.665),(0,-.016,2.621)]
    o.fold('Red lighthouse pennant',pa,(0,-.022,.018),(0,.016,-.003),[D['red'],D['tile']],'pennant.tip')
    for sig,j in [(-1,'R'),(1,'L')]:
        x=sig*.323
        a=(x,0,.665); k=(sig*.398,.018,.350); p=(sig*.426,-.071,.165)
        o.bone('leg.'+j+'.upper',a,'root');o.bone('leg.'+j+'.lower',k,'leg.'+j+'.upper')
        o.bone('leg.'+j+'.foot',p,'leg.'+j+'.lower')
        o.anchor('anchor.sole.'+j,'leg.'+j+'.foot',(sig*.425,-.14,.024))
        o.tube('Thick slate leg '+j,[a,k],[(.243,.227),(.194,.175)],[D['stone'],D['stonedark']], 'leg.'+j+'.upper',sides=7)
        o.tube('Chunky shin '+j,[k,p],[(.194,.175),(.206,.189)],[D['stone'],D['stonelit']], 'leg.'+j+'.lower',sides=7)
        o.ico('STONE FOOT / broad floor bearing '+j,(p[0],p[1]-.09,.117),(.249,.284,.155),D['stone'],'leg.'+j+'.foot',sub=2,cap=.024)
        for dx in [-.12,0,.12]:
            o.fold('Three slab toes '+j+str(dx),[(p[0]+dx-.054,-.38,.034),(p[0]+dx+.054,-.38,.034),(p[0]+dx+.041,-.347,.151),
                  (p[0]+dx-.039,-.343,.157)],(0,-.007,0),(0,.08,0),[D['stonelit'],D['stone']], 'leg.'+j+'.foot')
        for h in [True,False]:
            level='high' if h else 'low';z=1.76 if h else 1.33
            st=(sig*(.252 if h else .447),0,z);end=(sig*(1.068 if h else 1.104),-.002,z+.179)
            b='arm.'+level+'.'+j;k='lamp.'+level+'.'+j
            o.bone(b,st,'body');o.bone(k,end,b)
            pts=[st,(st[0]+sig*.29,-.016,z+.053),((st[0]+end[0])*.5,-.023,z+.092),end]
            o.tube('Braided rope arm '+level+' '+j,pts,[.07,.062,.055,.050],[D['rope'],D['ropelight']],b,sides=7)
            o.ico('Knot / '+level+' '+j,end,(.085,.078,.080),D['gold'],b,sub=2)
            xx,yy,zz=end
            o.cyl('Lamp roof '+level+' '+j,(xx,yy,zz-.087),.188,.106,7,[D['red'],D['tile']],k,top=.106)
            o.cyl('Hanging paper lamp '+level+' '+j,(xx,yy,zz-.261),.160,.204,7,[D['cream'],D['ivory']],k,top=.145)
            o.cyl('Ocean sleeve '+level+' '+j,(xx,yy,zz-.317),.162,.058,7,[D['teal'],D['ivory']],k,top=.156)
            o.leaf('Ocean wave swash '+level+' '+j,(xx-.10,yy-.153,zz-.289),(xx+.106,yy-.143,zz-.245),.034,
                   [D['teal'],D['cream']],k,face=(0,-1,0))
            o.leaf('Tassel '+level+' '+j,(xx,yy,zz-.368),(xx+sig*.040,yy+.058,zz-.544),.052,
                   [D['red'],D['tile']],k,face=(0,-1,0))
    return o

OTHER={
    # second item clip orthoscale, third camera target z, fourth action yaw, last graphical hover envelope
    'leaf-tanuki':(raccoon,2.78,.78,45,0),
    'lantern-spirit':(lantern_sprite,2.60,.80,45,0),
    'paper-kite':(kite,2.65,.75,0,.42),
    'wind-guard':(wind_guard,2.77,.87,45,0),
    'sea-lantern':(lighthouse,3.93,1.21,45,0)
}
