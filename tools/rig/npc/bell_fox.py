"""Additional original cast models for build_npc.py. Evaluated in its Blender namespace."""
def bell():
 C='body.core';H='head.look';S='shell.swing';J='jaw.yawn'
 B(C,(0,.035,.46),(0,.035,.80),'root.GROUND')
 B(H,(0,-.22,.91),(0,-.272,1.35),C);B(S,(0,.222,.83),(0,.222,1.58),C)
 B(J,(0,-.44,.97),(0,-.61,1.02),H)
 bells=[(-.52,-.301,.94),(-.66,-.128,1.126),(.448,-.382,1.089)]
 for i,p in enumerate(bells):B('ringer.'+str(i),p,(p[0],p[1],p[2]-.31),S)
 coord={}
 for s,d in [(-1,'L'),(1,'R')]:
  sh=(s*.33,-.11,1.03);el=(s*.545,-.331,.80 if s<0 else 1.14);wr=(s*.491,-.473,1.02 if s<0 else 1.46)
  hi=(s*.25,.08,.55);kn=(s*.32,-.092,.27);ft=(s*.34,-.31,.126)
  B('arm.upper.'+d,sh,el,C);B('arm.lower.'+d,el,wr,'arm.upper.'+d)
  B('hand.'+d,wr,(wr[0],wr[1]-.16,wr[2]+.065),'arm.lower.'+d)
  B('leg.upper.'+d,hi,kn,C);B('leg.lower.'+d,kn,ft,'leg.upper.'+d)
  B('foot.'+d,ft,(ft[0],ft[1]-.13,ft[2]),'leg.lower.'+d)
  B('anchor.sole.'+d,(ft[0],ft[1]-.10,.02),(ft[0],ft[1]-.1,.08),'foot.'+d,False)
  B('gear.cloak.'+d,(s*.392,.032,1.135),(s*.485,.05,.480),C)
  B('lid.'+d,(s*.155,-.55,1.270),(s*.16,-.61,1.27),H)
  B('mount.hand.'+d,wr,(wr[0],wr[1]-.15,wr[2]),'hand.'+d,False)
  coord[d]=sh,el,wr,hi,kn,ft
 finish()
 for n,h in [('violet','94779c'),('hood','746080'),('hood lining','534158'),('face','b392b6'),('plum','713d58'),('wine','592f44'),('shadow gold','946741'),('foot shell','866783'),('deep mouth','492634')]:mat(n,h)
 ov('Round shell-driven torso',(0,.044,.61),(.477,.425,.47),'plum',C)
 ov('Layered dark back of scallop shell',(0,.30,1.127),(.690,.465,.650),'hood',S,rot=(8,0,0),u=20,v=16)
 ov('Shell back highlight dome',(0,.40,1.291),(.586,.44,.541),'violet',S,rot=(12,-9,0),u=16,v=13)
 ov('Velvet opening',(0,-.265,1.12),(.537,.266,.482),'hood lining',S)
 pts=[]
 for i in range(43):
  a=5+i*170/42
  x=(.63+.035*cos(7*a))*cos(a);z=1.018+(.625+.025*cos(7*a))*sin(a)
  ys=-.298+.053*cos(2*a)-.069*sin(a)
  pts.append((x,ys,z))
 tube('Scalloped raised cream shell border',pts,[(.066,.056)]*len(pts),'paper',S,u=9)
 tube('Shadow crease under scallop edge',[(x,y+.04,z-.09) for x,y,z in pts],.026,'hood lining',S,u=8)
 tube('Ivory shell crest strip',[(-.50,.165,1.485),(-.336,.227,1.627),(-.06,.29,1.756),(.208,.328,1.732),(.38,.348,1.64)],[.026,.046,.049,.043,.016],'paper',S,u=7)
 ov('Wide friendly lavender face',(0,-.417,1.184),(.378,.294,.365),'face',H,u=20)
 ov('Singing open mouth',(0,-.693,1.094),(.151,.027,.098),'deep mouth',H)
 ov('Singing lower contour',(0,-.662,1.044),(.172,.082,.070),'face',J)
 ov('Singing tongue',(0,-.717,1.064),(.073,.012,.035),'rose',J)
 for s,d in [(-1,'L'),(1,'R')]:
  for i in [0,1]:
   ov('Speckle '+d+str(i),(s*(.219+.047*i),-.664+.037*i,1.16-.03*i),(.011,.014,.009),'hood',H)
  tube('Curved delighted eyes '+d,[(s*.084,-.687,1.293),(s*.127,-.686,1.321),(s*.181,-.664,1.323),(s*.225,-.634,1.297)],.018,'darks','lid.'+d,u=8)
  foil('Heavy mulberry cloak '+d,[(s*.092,-.254,1.037),(s*.287,-.249,1.08),(s*.506,-.145,.962),(s*.625,.048,.47),(s*.576,-.161,.331),(s*.337,-.345,.41),(s*.137,-.369,.62)],.065,'plum','gear.cloak.'+d)
  tube('Pale faceted cloak border '+d,[(s*.591,.044,.486),(s*.566,-.16,.326),(s*.417,-.264,.354),(s*.32,-.35,.402)],(.034,.041),'paper','gear.cloak.'+d)
  tube('Pleat raised in outer cloak '+d,[(s*.441,-.147,.921),(s*.447,-.20,.648),(s*.524,-.196,.47)],[.038,.025,.015],'wine','gear.cloak.'+d)
  sh,el,wr,hi,kn,ft=coord[d]
  tube('Arm root '+d,[sh,V(sh).lerp(V(el),.53),el],[.139,.134,.115],'violet','arm.upper.'+d)
  ov('Round arm joint '+d,el,(.126,.126,.143),'face','arm.lower.'+d)
  tube('Swinging arm '+d,[el,V(el).lerp(V(wr),.56),wr],[.122,.111,.093],'face','arm.lower.'+d)
  ov('Soft round hand '+d,wr,(.125,.108,.167),'face','hand.'+d,rot=(-11,0,s*18))
  tube('Leg '+d,[hi,kn,ft],[.166,.164,.113],'violet','leg.lower.'+d)
  ov('Wide lavender feet '+d,(ft[0],ft[1]-.075,.117),(.171,.213,.115),'foot shell','foot.'+d,rot=(0,s*8,0))
  for j in [-1,0,1]:
   ov('Cream toe '+d+str(j),(ft[0]+j*.083,ft[1]-.242,.096),(.038,.053,.042),'paper','foot.'+d,u=12)
 tube('Cream crossed bib scarf',[(-.40,-.353,.993),(-.255,-.565,.875),(-.012,-.60,.841),(.242,-.531,.919),(.421,-.336,1.046)],[(.064,.083),(.075,.081),(.105,.078),(.066,.081),(.048,.071)],'paper',C)
 foil('Cream scarf tab',[(.13,-.552,.931),(.243,-.536,.867),(.255,-.48,.509),(.109,-.537,.513),(.106,-.569,.761)],.055,'paper',C)
 for i,(x,y,z) in enumerate(bells):
  b='ringer.'+str(i)
  tube('Baked copper bell handle '+str(i),[(x,y,z),(x,y,z-.089)],.036,'shadow gold',b,gear=True)
  ov('Bell shaping cone '+str(i),(x,y,z-.166),(.109,.099,.104),'brass',b,u=12,v=9,rot=(10,0,0),gear=True)
  ov('Rolled bell lip '+str(i),(x,y,z-.232),(.128,.11,.029),'brass',b,u=16,v=8,gear=True)
  ov('Bell cup shadow '+str(i),(x,y-.004,z-.253),(.088,.079,.025),'shadow gold',b,gear=True)
  ov('Bell tongue '+str(i),(x,y-.011,z-.273),(.036,.034,.032),'brass',b,gear=True)
 x,y,z=.491,-.473,1.46
 tube('Tuning fork stem',[(x,y,z-.119),(x+.055,y-.038,z+.138),(x+.096,y-.039,z+.263)],[.046,.041,.039],'brass','hand.R',u=9,gear=True)
 for s in [-1,1]:
  tube('Tuning fork tine '+str(s),[(x+.096,y-.039,z+.263),(x+.096+s*.109,y-.047,z+.319),(x+.116+s*.111,y-.052,z+.465),(x+.13+s*.111,y-.059,z+.638)],[.052,.039,.043,.039],'brass','hand.R',u=9,gear=True)
 def pose(story,t):
  beat=sin(360*t); tune=sin(360*t+60)
  off(C,z=.012*beat+.028*(max(0,beat) if story else 0))
  rot(C,y=2.7*beat+(5*tune if story else 0));rot(H,y=3.5*tune,x=-4*beat-(8*tune if story else 0));rot(S,z=3*beat,y=6*tune)
  roth=sin(360*t*2.45+25)+.45*sin(720*t+.7)
  if story:
   rot('arm.upper.R',y=-12+13*roth,z=-18*roth);rot('arm.lower.R',x=18*tune,y=20*roth)
   rot('hand.R',x=12*tune,z=17*roth);rot('arm.lower.L',x=18*max(0,tune),y=-15*roth)
   off(J,z=-.066*(.5+.5*sin(720*t)));rot(J,x=12*tune)
  else:
   rot('arm.upper.R',y=-5*beat);rot('arm.lower.R',x=6*tune);rot('hand.R',z=8*tune)
   off(J,z=-.017*max(0,tune))
  for i in range(3):
   rot('ringer.'+str(i),x=(18 if story else 5)*sin(720*t-i*86),y=(22 if story else 6)*sin(900*t-i*73))
 return pose,[(25,'LIFT TUNING FORK'),(31,'OFFBEAT • BELLS SWING'),(37,'SECOND WRONG BEAT'),(44,'SETTLE')]

def fox():
 C='body.core';T='body.chest';H='head.look';J='jaw.yawn'
 B(C,(0,.066,.64),(0,.066,.86),'root.GROUND')
 B(T,(0,.06,.84),(0,-.02,1.13),C);B(H,(0,-.075,1.20),(0,-.09,1.54),T)
 B(J,(0,-.32,1.232),(0,-.52,1.182),H)
 B('gear.jar',(0,-.36,.790),(0,-.36,1.003),T)
 B('gear.scarf',(-.14,.09,1.08),(-.29,.43,.956),T)
 B('gear.satchel',(-.36,.13,.63),(-.43,.13,.42),C)
 coords={}
 for s,d in [(-1,'L'),(1,'R')]:
  sh=(s*.227,-.003,.979);el=(s*.387,-.235,.837);wr=(s*.281,-.455,.781)
  hi=(s*.177,.081,.641);kn=(s*.199,-.012,.339);ft=(s*.216,-.161,.109)
  B('arm.upper.'+d,sh,el,T);B('arm.lower.'+d,el,wr,'arm.upper.'+d)
  B('hand.'+d,wr,(s*.20,-.53,.814),'arm.lower.'+d)
  B('leg.upper.'+d,hi,kn,C);B('leg.lower.'+d,kn,ft,'leg.upper.'+d)
  B('foot.'+d,ft,(s*.216,-.298,.081),'leg.lower.'+d)
  B('anchor.sole.'+d,(s*.217,-.27,.019),(s*.217,-.27,.075),'foot.'+d,False)
  B('lid.'+d,(s*.21,-.439,1.409),(s*.21,-.49,1.399),H)
  B('ear.'+d,(s*.361,.00,1.586),(s*.494,.06,1.943),H)
  B('mount.grip.'+d,wr,(s*.19,-.56,.793),'hand.'+d,False)
  coords[d]=sh,el,wr,hi,kn,ft
 B('mount.jar',(0,-.57,.93),(0,-.57,1.05),'gear.jar',False)
 tail=[(0,.337,.648),(-.198,.594,.632),(-.485,.733,.636),(-.718,.727,.80),(-.949,.633,1.012),(-1.089,.593,1.016)]
 for i in range(5):
  B('tail.'+str(i),tail[i],tail[i+1],C if i==0 else 'tail.'+str(i-1))
 finish()
 for n,h in [('russet','bb6237'),('fox orange','e98d43'),('fox shade','bc672f'),('paw','673f31'),('ear','713f33'),('ear inside','f1b078'),('eye lids','ce7636'),('scarf','864b4d'),('scarf light','a05b58'),('honey','de8c2e'),('honey shade','985121'),('satchel','986545'),('jar paper','fbdd9a')]:mat(n,h)
 ov('Fox body warm fur',(0,.034,.794),(.324,.31,.353),'russet',{C:lambda p:1-soft(p.z,.736,1.09),T:lambda p:soft(p.z,.736,1.09)})
 ov('Ivory low belly ruff',(0,-.222,.807),(.245,.137,.224),'paper',T,rot=(-8,0,0))
 ov('Broad fox head',(0,-.158,1.446),(.49,.347,.288),'fox orange',H,u=18,v=11)
 for s,d in [(-1,'L'),(1,'R')]:
  # Polygon cheeks wrap sideways (not front planes floating in midair)
  foil('Angular orange cheek fur '+d,[(s*.250,-.452,1.358),(s*.424,-.343,1.417),(s*.648,-.223,1.407),(s*.542,-.213,1.331),(s*.447,-.271,1.308),(s*.369,-.352,1.206),(s*.179,-.422,1.224)],.12,'fox orange',H)
  foil('Ivory cheek pattern '+d,[(s*.159,-.491,1.322),(s*.316,-.423,1.359),(s*.502,-.302,1.350),(s*.428,-.322,1.282),(s*.373,-.360,1.263),(s*.326,-.396,1.205),(s*.125,-.465,1.232)],.048,'cream',H)
  # The pointed ears are thick in depth and shaped separately from the hood/face.
  foil('Russet tall ear '+d,[(s*.227,-.086,1.557),(s*.493,-.031,1.992),(s*.552,.058,1.855),(s*.542,.086,1.558),(s*.405,-.025,1.515)],.104,'ear','ear.'+d)
  foil('Warm paper ear inset '+d,[(s*.293,-.108,1.578),(s*.472,-.062,1.897),(s*.491,-.016,1.783),(s*.483,-.016,1.574),(s*.398,-.072,1.56)],.029,'paper','ear.'+d)
  foil('Sawn ear fluff '+d,[(s*.311,-.121,1.601),(s*.437,-.087,1.691),(s*.413,-.084,1.593),(s*.481,-.044,1.632),(s*.454,-.037,1.553)],.025,'ear inside','ear.'+d)
  iris(s*.20,-.452,1.409,.108,'darks',H,1.4)
  ov('Half-lowered fox eyelid '+d,(s*.195,-.473,1.507),(.150,.034,.075),'eye lids','lid.'+d,rot=(0,s*11,0))
  tube('Paper upper eyelid edge '+d,[(s*.076,-.488,1.464),(s*.202,-.495,1.476),(s*.324,-.447,1.482)],.009,'paw','lid.'+d,u=7)
  sh,el,wr,hi,kn,ft=coords[d]
  tube('Upper arm under scarf '+d,[sh,V(sh).lerp(V(el),.52),el],[.119,.121,.105],'russet','arm.upper.'+d)
  tube('Gathering forearm '+d,[el,V(el).lerp(V(wr),.51),wr],[.103,.10,.076],'fox orange','arm.lower.'+d)
  ov('Dark soft hand '+d,wr,(.118,.111,.086),'paw','hand.'+d,rot=(-10,s*12,s*16))
  for i in range(3):
   ov('Clutching finger '+d+str(i),(wr[0]-s*(.036+i*.025),wr[1]-.063-i*.013,wr[2]+(.025-i*.028)),(.044,.036,.030),'paw','hand.'+d,u=12,v=8)
  tube('Thick little fox thigh '+d,[hi,V(hi).lerp(V(kn),.54),kn],[.157,.145,.106],'russet','leg.upper.'+d)
  tube('Paper fox shin '+d,[kn,V(kn).lerp(V(ft),.56),ft],[.102,.090,.078],'paw','leg.lower.'+d)
  ov('Soft fox boot '+d,(ft[0],ft[1]-.066,.074),(.123,.162,.073),'paw','foot.'+d,rot=(0,0,s*8))
  for i in [-1,0,1]:
   tube('Toe seam '+d+str(i),[(ft[0]+i*.047,ft[1]-.209,.080),(ft[0]+i*.045,ft[1]-.191,.114)],.009,'ear','foot.'+d,u=6)
 ov('Rounded cream lower muzzle',(0,-.462,1.246),(.223,.208,.119),'cream',H)
 ov('Open mouth behind lip',(0,-.599,1.208),(.087,.036,.053),'paw',H)
 ov('Cream articulating jaw',(0,-.504,1.181),(.133,.129,.062),'cream',J)
 ov('Small dark pointed nose',(0,-.651,1.274),(.075,.043,.048),'darks',H,u=12,v=8,sm=False)
 tube('Brick scarf with trim',[(-.294,.083,1.116),(-.262,-.242,1.111),(-.076,-.403,1.095),(.167,-.356,1.078),(.28,-.172,1.118),(.24,.062,1.137)],[(.057,.064)]*6,'scarf',T)
 foil('Angular scarf streamers',[(-.169,.087,1.13),(-.265,.236,1.05),(-.467,.364,1.024),(-.461,.386,.886),(-.267,.281,.906),(-.174,.147,1.041)],.033,'scarf light','gear.scarf')
 # Curled plume uses smoothly interpolated bone weights along the tail rings.
 vs=[];faces=[];mi=[];tail_weight=[]
 trail=[V(x) for x in tail];u=14;n=29
 for j in range(n):
  t=j/(n-1);p=min(int(t*5),4);f=t*5-p
  centre=trail[p].lerp(trail[p+1],f)
  d=(trail[p+1]-trail[p]).normalized();a=d.cross(V((0,1,0))).normalized();b=a.cross(d).normalized()
  r=(.128+.17*(math.sin(math.pi*t*.91)**1.04))*(1-.91*soft(t,.75,1))
  for i in range(u):
   c=centre+a*(r*cos(i*360/u))+b*(r*.84*sin(i*360/u))
   vs.append(c)
   ww={};b0=max(0,min(4,int(t*5-.40)));b1=min(4,b0+1);blend=soft(t*5-b0,.38,.90) if b0!=b1 else 0
   ww[b0]=1-blend
   if blend:ww[b1]=blend
   tail_weight.append(ww)
 faces.append(tuple(reversed(range(u))));mi.append(0)
 for j in range(n-1):
  for i in range(u):
   faces.append((j*u+i,j*u+(i+1)%u,(j+1)*u+(i+1)%u,(j+1)*u+i))
   mi.append(1 if j>=20+round(1.7*cos(i*360/u*3)) else 2 if i in (4,5,6) else 0)
 faces.append(tuple(range((n-1)*u,n*u)));mi.append(1)
 mo=bpy.data.meshes.new('Tail • real blend skin');mo.from_pydata(vs,[],faces);mo.update()
 for m in ('fox orange','paper','fox shade'):mo.materials.append(MA[m])
 for f,i in zip(mo.polygons,mi):f.material_index=i;f.use_smooth=True
 o=bpy.data.objects.new('Fox • brush tail, smooth weighted fur',mo);o.parent=R;MESH.objects.link(o)
 tg=[o.vertex_groups.new(name='tail.'+str(i)) for i in range(5)]
 for i,ww in enumerate(tail_weight):
  for k,w in ww.items():tg[k].add([i],w,'REPLACE')
 md=o.modifiers.new('Five-bone tail skin','ARMATURE');md.object=R;md.use_deform_preserve_volume=True
 # No downloaded art: knotted parchment cover, hammered frame, warm honey facets.
 ov('Jar warm rendered glass',(0,-.492,.772),(.267,.171,.228),'amber','gear.jar',u=12,v=18,gear=True)
 ov('Jar thick glass lower edge',(0,-.504,.564),(.216,.133,.045),'jar paper','gear.jar',u=14,v=8,gear=True)
 for i in range(11):
  a=i*137;r=.126*(.5+.5*sin(i*69))
  ov('Honey candy facet '+str(i),(r*cos(a),-.628+.014*cos(a),.653+(i%4)*.071),(.064,.035,.065),'honey' if i%3 else 'gold light','gear.jar',u=7,v=6,sm=False,gear=True)
 ov('Jar paper-stopper',(0,-.502,1.001),(.228,.159,.071),'paper','gear.jar',gear=True)
 band('Brick red jar lid cord',(0,-.502,.961),.209,.140,.018,.017,'scarf','gear.jar',u=32,v=8,gear=True)
 for s in [-1,1]:
  tube('Jar stopper loop '+str(s),[(0,-.668,.964),(s*.073,-.687,1.018),(s*.083,-.685,.954),(.008*s,-.683,.957)],.018,'scarf','gear.jar',u=8,gear=True)
  tube('Jar hanging cord '+str(s),[(0,-.672,.958),(s*.043,-.681,.919),(s*.074,-.662,.868)],.014,'scarf','gear.jar',u=8,gear=True)
 tube('Matte leather carry strap',[(-.28,.273,1.23),(-.372,.03,1.037),(-.429,-.01,.775),(-.442,.011,.535)],[(.042,.055)]*4,'satchel','gear.satchel',u=10,gear=True)
 ov('Warm courier satchel',(-.397,-.035,.544),(.171,.173,.196),'satchel','gear.satchel',gear=True,u=16,v=8)
 ov('Satchel flap',(-.423,-.15,.601),(.176,.079,.098),'jar paper','gear.satchel',rot=(7,-14,-13),gear=True)
 foil('Stamped maple bag shape',[(-.459,-.232,.636),(-.404,-.233,.659),(-.427,-.233,.608),(-.384,-.232,.59),(-.436,-.233,.568),(-.469,-.233,.506),(-.484,-.233,.556),(-.53,-.233,.571),(-.505,-.233,.596),(-.541,-.232,.626),(-.48,-.233,.612)],.013,'scarf','gear.satchel',gear=True)
 def pose(story,t):
  p=sin(360*t);nap=0
  if story:
   run=(soft(t,.02,.18)*(1-soft(t,.44,.57)))
   slip=sin(180*soft(t,.47,.90))**1.3
   phase=sin(1400*t);other=cos(1400*t)
   off(C,x=.52*soft(t,.08,.88)-.26*soft(t,.92,1),z=.021*p+.043*abs(other)*run-.10*slip)
   rot(C,x=10*run-25*slip,y=12*slip);rot(T,x=9*run-16*slip);rot(H,x=3*run-18*slip,z=-10*slip)
   rot('gear.jar',x=-12*run+34*slip,y=-14*slip,z=5*phase*run)
   rot('gear.scarf',y=18*phase*run,z=15*slip)
   rot('gear.satchel',x=14*phase*run-16*slip,y=-12*run)
   off(J,z=-.048*slip)
  else:
   phase=0;other=0;run=0;slip=0
   off(C,z=.012*p);rot(T,y=3*p);rot(H,y=4*p,z=4*sin(360*t+.35));rot('gear.jar',x=-3*p);rot('gear.scarf',z=7*p)
  for q,d in [(-1,'L'),(1,'R')]:
   dstep=phase*q
   if story:
    rot('leg.upper.'+d,x=-27*dstep*run+43*slip,y=12*slip*q)
    rot('leg.lower.'+d,x=-24*max(0,-dstep)*run+15*slip)
    rot('foot.'+d,x=19*dstep*run-22*slip,z=8*slip*q)
    rot('arm.upper.'+d,y=q*19*slip,x=6*phase*run+15*slip)
    rot('arm.lower.'+d,x=-9*phase*run-17*slip,z=q*7*slip)
   rot('ear.'+d,y=(4*p+14*slip)*q,x=5*p-9*slip)
   off('lid.'+d,z=-.054*max(0,1-19*abs(t-.5))+.019*slip)
  for i in range(5):rot('tail.'+str(i),x=8*slip-5*run,y=-6*slip,z=4.5*sin(360*t-i*33)+7*phase*run-4*slip)
 return pose,[(25,'HOLD AMBER JAR'),(30,'SNEAK IN SHORT STEPS'),(36,'SLIP • JAR COUNTERBALANCES'),(41,'CATCH & RECOVER')]
