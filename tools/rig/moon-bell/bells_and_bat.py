"""Imported by build_rigs.py through the shared modelling namespace."""

def bell_radius(z, profiles):
    for (h1,r), (h2,s) in zip(profiles,profiles[1:]):
        if z<=h2:
            f=(z-h1)/(h2-h1)
            return (r[0]+(s[0]-r[0])*f,r[1]+(s[1]-r[1])*f)
    return profiles[-1][1]

def surface_mark(s,n,b,profiles,params,r,mat):
    ps=[]
    for a,z in params:
        rx,ry=bell_radius(z,profiles)
        ps.append(((rx+.013)*math.sin(a),-(ry+.013)*math.cos(a)+.13,z))
    return s.stroke(n,ps,r,b,mat)

def make_bell(big):
    key='greatbell' if big else 'bellbeast'
    title='紫钟守卫·大音钟' if big else '钟壳兽'
    s=Studio(key,title,3.95 if big else 2.82,1.21 if big else .69,
       ['Wood torii-style suspension frame','heavy stone bell with pressed arches','fine amber split brightens at weakness'] if big
       else ['Stone turtle with layered five-point shell','original ochre bell-cap', 'face tucks under shell on hit'])
    s.add_bone('shell.hinge',(0,.14,.67 if big else .53),'body',.3)
    s.add_bone('head',(0,-.292,.421 if big else .335),'body',.20)
    s.add_bone('core.weak',(0,-.48,.46),'head',.17)
    s.add_bone('mount.wave',(0,-.79,.447),'head',.09,role='anchor')
    s.add_bone('anchor.weak',(0,-.64,.542),'core.weak',.07,role='anchor')
    stone=mats('Purple folded stone',['705B78','7D6684','755F7F','88718E','64516E'])
    shadow=mats('Bell | dark card side',['44374F','50435C','55475F','483B52','5B4865'])
    edge=swatch('Warm purple bevel','967F99',.11)
    edge2=swatch('Pale emboss | edge','A291A5',.09)
    gold=mats('Bell top | paper bronze',['BE904E','D7A85F','C69955','E5BA74'])
    goldlight=swatch('Crack | fine golden seam','EDBD53',.14,emission=.23)
    corelight=swatch('Heart | warm rupture','FFAB4B',.08,emission=1.0)
    brow=swatch('Eye shade','514259',.18)
    eyes=swatch('Deep egg cream eyes','FFF0BC',.08,emission=.25)
    s.ell('Stone neck body',(0,.074,.474 if big else .367),(.537 if big else .508,.44,.382 if big else .295),'body',shadow,az=14,lat=9,fan=True)
    s.ell('Moving plum head',(0,-.305,.435 if big else .337),(.294 if big else .256,.374,.249 if big else .183),'head',stone,az=15,lat=9,fan=True)
    # Two feet support the bell, four steady the smaller turtle.
    legs=[('L',-1),('R',1)]
    for sd,sg in legs:
        phases=([0] if big else [0,1])
        for k in phases:
            l=f'leg.{sd}.{k}';f=f'foot.{sd}.{k}'
            y=-.182 if big else -.204+k*.501
            x=(.425 if big else .387)*sg
            zz=.532 if big else .243
            s.add_bone(l,(x*.77,y+.13,zz),'body',.14)
            s.add_bone(f,(x*1.46 if big else x*1.246,y,.158 if big else .118),l,.14)
            bx=x*(1.62 if big else 1.29);by=y-(.21 if big else .07)
            s.add_bone(f'anchor.sole.{sd}.{k}',(bx,by,.023),f,.05,role='anchor')
            s.skewer('Carved weighted stone leg '+l,(x*.77,y+.13,zz),(bx*.94,by,.119),.181 if big else .123,.19 if big else .152,l,shadow,6)
            s.mesh_ring('Folded stone paw '+l,[(bx,by-.019,.045),(bx,by-.019,.150 if big else .136),(bx*.91,by+.055,.245 if big else .170)],
                [(.236 if big else .184,.234 if big else .162),(.242 if big else .180,.22 if big else .15),(.194 if big else .157,.17 if big else .129)],7,f,stone,True)
            for j in range(3):
                o=(j-1)*(.12 if big else .088)
                s.ell('Cut paper toe edge '+l+'.'+str(j),(bx+o,by-(.193 if big else .124),.09),(.058 if big else .043,.072,.049),f,[edge,stone[2]],az=7,lat=5)
    for side in (-1,1):
        eye(s,'Eye socket '+str(side),(side*.12,-.618,.461 if big else .358),(.074,.049,.086),'head',brow,side*-18)
        eye(s,'Cream eyes '+str(side),(side*.115,-.657,.474 if big else .361),(.061,.026,.039 if big else .052),'head',eyes,-side*(27 if big else 6))
    if big:
        profiles=[(.668,(.870,.609)),(.711,(.922,.629)),(.779,(.926,.619)),(.847,(.837,.573)),(1.232,(.686,.473)),(1.581,(.553,.378)),(1.645,(.499,.345)),(1.783,(.398,.274)),(1.821,(.296,.209))]
        centers=[(0,.13,h) for h,_ in profiles]
        r=[rxry for _,rxry in profiles]
        s.mesh_ring('Great bell | multi-layer faceted dome',centers,r,16,'shell.hinge',stone+[edge],True)
        s.mesh_ring('Reinforced dark sound lip',[(0,.13,.641),(0,.13,.661),(0,.13,.712)],[(.87,.598),(.917,.632),(.927,.640)],16,'shell.hinge',shadow+[edge],False)
        s.mesh_ring('Slim purple upper collar',[(0,.13,1.735),(0,.13,1.797),(0,.13,1.84)],[(.403,.282),(.379,.254),(.272,.196)],16,'shell.hinge',[stone[0],edge,stone[1]],False)
        for k in range(-3,4):
            for j in (0,1):
                a=k*.26
                z=.802+j*.056
                ps=[(a+.126*math.cos(t*pi/10),z+(.07+j*.008)*math.sin(t*pi/10)) for t in range(11)]
                surface_mark(s,f'Raised periodic crescent band {k},{j}','shell.hinge',profiles,ps,.0095,edge2 if j==1 else edge)
        split=[(-.14,1.657),(-.236,1.435),(-.343,1.351),(-.307,1.249),(-.409,1.172),(-.463,.981),(-.474,.854),(-.55,.76)]
        surface_mark(s,'Gold displaced split | root','shell.hinge',profiles,split,.013,goldlight)
        surface_mark(s,'Gold displaced split | forehead branch','shell.hinge',profiles,[(-.343,1.35),(-.137,1.373),(-.024,1.42),(.052,1.528)],.010,goldlight)
        surface_mark(s,'Gold displaced split | left micro-line','shell.hinge',profiles,[(-.406,1.172),(-.549,1.218),(-.669,1.286)],.008,goldlight)
        s.ell('Weak core faceted amber paper behind wall',(0,-.45,.455),(.166,.196,.151),'core.weak',corelight,az=10,lat=6,fan=True)
        wood=mats('Frame | mulberry wood paper',['765060','684355','8D606E','4F3649'])
        rope=swatch('Twisted cord gold mulberry','E2BA75',.23)
        pennant=swatch('Ritual tags warm paper','F7E5D2',.16)
        def frame_beam(n,p,q,w):
            # tapered square-section folded beams with ornamental edge.
            s.skewer(n,p,q,w,w*.85,'frame',wood,4)
        s.add_bone('frame',(0,.43,.47),'body',.33)
        s.add_bone('chime.bracket',(0,.29,1.89),'frame',.16)
        for side in (-1,1):
            k='L' if side<0 else 'R';x=side
            frame_beam('Outer bracket leg '+k,(x*1.224,.428,.48),(x*1.005,.39,2.054),.177)
            frame_beam('Bracket beam chamfer '+k,(x*.77,.4,2.04),(x*1.30,.4,2.075),.16)
            frame_beam('Bracket low angular pad '+k,(x*1.29,.48,.476),(x*1.087,.308,.497),.201)
            b='tassel.'+k;s.add_bone(b,(x*.69,.345,2.043),'frame',.17)
            s.stroke('Short rope drape '+k,[(x*.72,.34,2.04),(x*.68,.281,1.829),(x*.92,.258,1.724),(x*1.025,.25,1.791)],.037,b,rope)
            for j in range(4):
                pp=(x*(.867+j*.007),.26-j*.014,1.70-j*.113)
                s.ell('Tie knot '+k+str(j),(pp[0],pp[1]+.025,pp[2]+.013),.032,b,rope,az=8,lat=5)
                pts=[(pp[0],pp[1]-.006,pp[2]+.08),(pp[0]+.086,pp[1],pp[2]),(pp[0],pp[1]-.013,pp[2]-.11),(pp[0]-.074,pp[1],pp[2])]
                s.mesh('Folded warm diamond '+k+str(j),pts+[(pp[0],pp[1]-.037,pp[2])],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],b,[pennant,edge],[0,0,0,j%2])
        frame_beam('Wood cross frame',(-1.134,.409,2.082),(1.134,.409,2.082),.13)
        s.stroke('Stone upper handle',[(-.183,.28,1.82),(-.176,.25,2.105),(-.101,.218,2.189),(.087,.217,2.184),(.176,.253,2.11),(.152,.282,1.824)],.076,'chime.bracket',shadow[0],7)
    else:
        # Wide polygon shell and separate decorative gold impact target.
        p=[(.466,(.64,.443)),(.535,(.715,.51)),(.63,(.636,.448)),(.833,(.512,.375)),(1.02,(.369,.267)),(1.097,(.224,.195))]
        s.mesh_ring('Stone beast | polygon folded shell',[(0,.11,h) for h,_ in p],[r for _,r in p],12,'shell.hinge',stone,True)
        s.mesh_ring('Stone shell lower folded card',[(0,.11,.439),(0,.11,.495),(0,.11,.543)],[(.635,.442),(.707,.499),(.733,.527)],12,'shell.hinge',shadow,True)
        s.ell('Ochre head-port finial',(0,.064,1.109),(.230,.198,.096),'shell.hinge',gold,az=9,lat=6,fan=True)
        s.mesh('Warm triangular forehead marker',[(-.071,-.129,1.133),(.083,-.11,1.139),(.035,-.404,.811),(-.033,-.299,1.089),(-.006,-.19,1.152)],[(0,1,4),(4,1,3),(3,1,2),(0,4,3)],'shell.hinge',[gold[1],gold[3],gold[0]],[0,1,2,1])
    s.setup()
    def po(h=0,sway=0,pitch=0,head=0,march=0,focus=0,retreat=0,step=.0,weak=0):
        p={'body':P(ry=sway*.29,rx=pitch*.28,d=(0,retreat,h)),
           'shell.hinge':P(ry=sway,rx=pitch-weak*15,rz=march*.9,d=(0,.04*weak,.092*weak)),
           'head':P(rx=focus,ry=sway*.14,d=(0,head,-(.072 if big else .055)*retreat),sc=(1,1,1)),
           'core.weak':P(d=(0,-weak*.268,weak*.045))}
        if big:
            p.update({'frame':P(ry=sway*.15,rx=pitch*.11),'chime.bracket':P(ry=sway*.41,rx=pitch*.38),
            'tassel.L':P(rx=pitch*1.2,ry=sway*1.7,rz=focus*.26),'tassel.R':P(rx=-pitch,ry=sway*1.6,rz=-focus*.23)})
        for sd,sign in legs:
            for k in ([0] if big else [0,1]):
                g=(1 if k==0 else -1)*sign*march
                p[f'leg.{sd}.{k}']=P(rx=g*13,ry=sign*sway*.27+step*7)
                p[f'foot.{sd}.{k}']=P(rx=-g*7,ry=-sign*sway*.16,d=(0,-g*.036,max(0,g)*.041-h*.8))
        return p
    poses={
      'idle':[(1,po()),(4,po(.011,2,0,focus=-2)),(7,po(0,-1,-1,focus=3)),(10,po())],
      'move':[(1,po(march=-.67)),(3,po(.04,-5,-2,march=-1,focus=2)),(5,po(.011,1,1,march=.08)),(7,po(.039,5,1,march=1)),(9,po(march=-.67))],
      'telegraph':[(1,po()),(3,po(-.019,-5,-5,head=.075,focus=-4)),(7,po(.055,7,-12,head=-.05,focus=-11)),(10,po(.07,4,-15,head=-.11,focus=-15))],
      'attack':[(1,po(.07,4,-15,head=-.11,focus=-15)),(3,po(-.025,-10,18,head=-.097,focus=4,retreat=-.11)),(5,po(-.026,6,-7,head=-.05,focus=3,retreat=-.023)),(7,po(.010,-4,3,head=.02)),(10,po())],
      'hit':[(1,po()),(2,po(-.029,11,-8,head=.239,retreat=.067)),(4,po(.019,-6,3,head=.094)),(7,po())],
      'recover':[(1,po(-.022,-4,3,head=.083,focus=-3)),(4,po(.007,4,-6,head=-.059)),(8,po())]}
    if big:
        poses.update({'weak':[(1,po()),(3,po(-.05,-4,-3,head=-.079,weak=.6)),(6,po(-.036,-6,-3,head=-.08,focus=3,weak=1)),(9,po(-.019,-5,-2,head=-.08,weak=.98)),(12,po())],
                      'defeat':[(1,po()),(4,po(-.081,-16,-9,head=.058,retreat=.045,weak=.59)),(7,po(-.074,8,5,head=.141,retreat=.101,weak=.74)),(12,po(-.084,10,8,head=.14,retreat=.1,weak=.61))]})
    for n,ks in poses.items():s.key_action(n,ks,[k for k,_ in ks],int((ks[-1][0]-(1 if n in ('idle','move') else 0))*100))
    return s

def make_bat():
    s=Studio('bat','回音蝠',3.10,.58,['Paper chrysanthemum ears','bat wings use three weighted fold chains per side','shadow fixed at same contact root'])
    s.add_bone('head',(0,-.13,.665),'body',.19)
    s.add_bone('brow',(0,-.265,.82),'head',.2)
    s.add_bone('mount.echo',(0,-.409,.552),'head',.07,role='anchor')
    mauve=mats('Wing | pink-purple tissue',['8C6285','966B8A','755776','6E4C6C','876184','AF7B95'])
    maj=mats('Bat | plum skin',['67475F','735169','593D56','79556F'])
    ear=mats('Bat ears | shell pink',['BA8598','A4768A','B8879D','965F7B','8E6683'])
    dark=swatch('Deep seam felt','4E344D',.28)
    eyes=swatch('Pale warm eye','FFF0AB',.1,emission=.24)
    s.ell('Floating round folded plum body',(0,0,.601),(.375,.322,.359),'body',maj,az=16,lat=10,fan=True)
    s.ell('Tapered face oval',(0,-.169,.676),(.342,.247,.274),'head',maj,az=17,lat=9,fan=True)
    for sd,sign in [('L',-1),('R',1)]:
        b='ear.'+sd
        s.add_bone(b,(sign*.180,-.047,.865),'head',.24)
        s.ell('Bat ear outer scallop '+sd,(sign*.284,-.035,1.037),(.178,.093,.226),b,maj,az=11,lat=8,fan=True,rot=Quaternion((0,1,0),math.radians(sign*34)))
        v=[(.204,-.101,.942),(.192,-.118,1.089),(.377,-.116,1.218),(.411,-.109,1.027),(.313,-.124,.912),(.300,-.160,1.058)]
        if sign<0:v=[(-x,y,z) for x,y,z in v]
        f=[(0,1,5),(1,2,5),(2,3,5),(3,4,5),(4,0,5)]
        s.mesh('Folded petal inner ear '+sd,v,f,b,ear,[2,1,0,3,4])
        f='claw.feet.'+sd
        s.add_bone(f,(sign*.11,-.13,.321),'body',.16)
        s.ell('Tiny tucked paper feet '+sd,(sign*.118,-.169,.301),(.105,.131,.112),f,ear[1],az=10,lat=7)
        s.stroke('Toe crease '+sd,[(sign*.116,-.291,.292),(sign*.123,-.269,.345),(sign*.139,-.243,.378)],.008,f,dark)
        # pair of faces per wing: each vertex depends on arm/forearm/fingers, not parented cards.
        bn1='wing.base.'+sd;bn2='wing.mid.'+sd;bn3='wing.tip.'+sd
        s.add_bone(bn1,(sign*.235,.066,.635),'body',.155)
        s.add_bone(bn2,(sign*.574,.095,.822),bn1,.16)
        s.add_bone(bn3,(sign*.973,.133,.759),bn2,.15)
        pts=[
           (.196,.08,.685),(.301,.076,.751),(.557,.103,.923),(.782,.13,.912),(.978,.112,.766),
           (1.264,.075,.427),(1.245,.048,.362),(1.030,.041,.480),(.822,.011,.486),
           (.705,-.031,.294),(.520,-.022,.475),(.352,-.021,.389),(.258,-.016,.449),
           (.57,-.029,.748),(.806,-.006,.706),(.589,-.069,.557),(.333,-.060,.588)]
        pts=[(sign*x,y,z) for x,y,z in pts]
        fs=[(0,1,16),(1,2,13),(1,13,16),(13,2,3),(13,3,14),(14,3,4),(14,4,5),(14,5,6),(14,6,7),(14,7,8),(14,8,9),(14,9,15),(13,14,15),(13,15,16),(15,9,10),(15,10,11),(15,11,16),(16,11,12),(16,12,0)]
        fs=[f if sign<0 else f[::-1] for f in fs]
        def infl(i):
            if i in (0,1,11,12,16):return (1,0,0)
            if i in (2,13,10,9,15):return (.26,.74,0) if i in (9,10,15) else (.1,.9,0)
            if i in (3,4,14,8):return (0,.62,.38)
            return (0,0,1)
        weights={n:[(i,infl(i)[j]) for i in range(len(pts)) if infl(i)[j]>0] for j,n in enumerate((bn1,bn2,bn3))}
        o=s.mesh('Weighted folded wing membrane '+sd,pts,fs,bn1,mauve,[3,2,2,1,3,0,1,4,2,1,5,2,0,1,0,2,5,1,2],weights)
        m=o.modifiers.new('Paper has finite cut edge','SOLIDIFY');m.thickness=.017;m.offset=0
        eye(s,'Ivory crescent eye '+sd,(sign*.135,-.393,.707),(.081,.019,.037),'head',eyes,sign*30)
    for i in range(4):
        x=(i-1.45)*.124
        pts=[(x-.095,-.288,.888),(x-.056,-.290,.993),(x+.044,-.260,.977),(x+.12,-.295,.905),
             (x+.076,-.366,.846-abs(x)*.01),(x+.010,-.357,.823),(x+.012,-.357,.928)]
        s.mesh('Angular cap tuft '+str(i),pts,[(0,1,6),(1,2,6),(2,3,6),(3,4,6),(4,5,6),(5,0,6)],'brow',mauve,[0,2,3,1,2,1])
    s.setup()
    def po(h=.0,wave=0, lean=0,tip=0,cock=0, deep=0, fwd=0, hurt=0):
        p={'body':P(rx=lean,ry=2*cock,d=(0,fwd,h)),
           'head':P(ry=cock*9,rz=cock*9,rx=-lean*.65+deep*12,sc=(1,1,1-.18*hurt)),
           'brow':P(rx=-wave*.21+hurt*13)}
        for sd,sg in [('L',-1),('R',1)]:
            p['wing.base.'+sd]=P(ry=-sg*(14*wave+2*cock),rz=sg*deep*25,rx=-deep*13)
            p['wing.mid.'+sd]=P(ry=-sg*(wave*8-tip*12),rz=sg*(deep*18+hurt*13))
            p['wing.tip.'+sd]=P(ry=sg*(tip*20-7*wave),rz=sg*deep*10)
            p['ear.'+sd]=P(rx=deep*9,ry=sg*(tip*14+hurt*12+cock))
            p['claw.feet.'+sd]=P(rx=-wave*9+12*deep,ry=sg*(-7*hurt))
        return p
    poses={
      'idle':[(1,po(wave=-.35,tip=.22)),(3,po(.026,.36,tip=-.48)),(5,po(.049,.6,tip=.19)),(7,po(.018,-.28,tip=.45)),(9,po(wave=-.35,tip=.22))],
      'move':[(1,po(wave=-.5,lean=-4,tip=.24)),(3,po(.06,.98,-7,.45,cock=-.22)),(5,po(.025,.22,-4,-.43)),(7,po(.066,-.71,-6,.62,cock=.23)),(9,po(wave=-.5,lean=-4,tip=.24))],
      'telegraph':[(1,po()),(4,po(.012,.29,5,tip=.41,deep=.18)),(6,po(-.029,.84,8,tip=.5,deep=.52,fwd=.048)),(9,po(-.042,1.36,11,tip=.75,deep=.69,fwd=.08))],
      'attack':[(1,po(-.042,1.36,11,tip=.75,deep=.69,fwd=.08)),(3,po(.069,-1.01,-21,tip=-.78,deep=.10,fwd=-.185)),(5,po(.019,-.6,-11,tip=.52,fwd=-.124)),(7,po(-.04,.69,-2,tip=-.25,fwd=-.07)),(9,po())],
      'hit':[(1,po()),(2,po(-.038,1.26,17,tip=.5,cock=.83,deep=.7,fwd=.055,hurt=.88)),(4,po(.025,-.51,2,tip=.37,cock=-.25,fwd=.02,hurt=.5)),(7,po())],
      'recover':[(1,po(-.052,.81,-4,tip=.44,deep=.4)),(3,po(.017,.63,6,tip=-.5)),(6,po(.018,-.45,tip=.18)),(9,po())]}
    for n,ks in poses.items():s.key_action(n,ks,[k for k,_ in ks],int((ks[-1][0]-(1 if n in ('idle','move') else 0))*100))
    return s
