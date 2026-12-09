"""Author four proposed islands, lighthouse and an ocean graph in the M2 coordinate contract.
Pure design-data generator; does not modify M2 code or publish changes.
"""
import json, math, hashlib, argparse
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument('--root',type=Path,default=Path('.'))
parser.add_argument('--base',type=Path,default=Path('../ripple-m2-world-work/src/world/morning-moss.m2.json'))
arg=parser.parse_args()
OUT=arg.root/'src/world/plans';OUT.mkdir(parents=True,exist_ok=True)
raw=arg.base.read_bytes();base=json.loads(raw);y=base['world']['yScale']
D=math.hypot
V2='visual-production-spec-v2.1-zh.md'
M2='morning-moss.m2.json'
PALETTES={'moon-shell':('#D7A257','#F5D090','#53B2BC'),'purple-bell-outside':('#866598','#AB8FA8','#6D8490'),
 'purple-bell-interior':('#624D7D','#9C849C','#DBC187'),'red-maple':('#B85E45','#E28B53','#609E96'),
 'wind-lantern':('#C38D44','#E2BB78','#51A7AD'),'lighthouse':('#9A8A51','#D8BD7B','#73B6AB')}
def disk(name,xy,r,room=True,classification='landmark'):
 return dict(name=name,anchor=xy,walkPad={'shape':'disk','radius':r},countsToward24=room,classification=classification)
def box(name,xy,b):
 return dict(name=name,anchor=xy,walkPad={'shape':'rect','bounds':b},countsToward24=True,classification='encounter')
def mark(name,region,xy,kind='landmark',**more):
 return dict(name=name,region=region,xy=xy,kind=kind,**more)
def gp(a,b):return D(a[0]-b[0],(a[1]-b[1])/y)
def containment(p,r):
 w=r['walkPad']
 if w['shape']=='disk':return gp(p,r['anchor'])<=w['radius']
 x0,y0,x1,y1=w['bounds'];return x0<=p[0]<=x1 and y0<=p[1]<=y1
def mouth(points,r):
 for a,b in zip(points,points[1:]):
  if not containment(b,r):
   aa=0.;bb=1.
   for i in range(48):
    t=(aa+bb)/2;p=[a[i]+t*(b[i]-a[i]) for i in range(2)]
    if containment(p,r):aa=t
    else:bb=t
   t=(aa+bb)/2
   return [round(a[i]+t*(b[i]-a[i]),3) for i in range(2)]
 raise ValueError((points,r))
def edge(r,a,b,w,mids=(),typ='loop',gate=None,name=None):
 pts=[r[a]['anchor'],*[list(x) for x in mids],r[b]['anchor']]
 return dict(id=a+'--'+b,a=a,b=b,name=name or r[a]['name']+' ⇄ '+r[b]['name'],width=w,bidirectional=True,
  gate=gate,type=typ,points=pts,mouthA=mouth(pts,r[a]),mouthB=mouth(list(reversed(pts)),r[b]))
def battle(id,regions,pins,rect_id,gate_y,width,radius,aoe,reset,actors,theme,safe='arena-safe'):
 x0,y0,x1,y1=regions[rect_id]['walkPad']['bounds']
 return dict(id=id,zone=regions[rect_id]['walkPad']['bounds'],region=rect_id,bodyRadius=radius,groundEffectRadiusMax=aoe,
  onlyGate={'side':'west','center':[x0,gate_y],'segment':[[x0,round(gate_y-width*y/2,3)],[x0,round(gate_y+width*y/2,3)]],'nominalWidth':width},
  bodyCenterBounds=[x0+radius,round(y0+radius*y,3),x1-radius,round(y1-radius*y,3)],
  wallSegments=[[[x0,y0],[x1,y0]],[[x1,y0],[x1,y1]],[[x1,y1],[x0,y1]],
                  [[x0,y1],[x0,round(gate_y+width*y/2,3)]],[[x0,round(gate_y-width*y/2,3)],[x0,y0]]],
  vestibuleSide='west',safePin=safe,designActors=actors,theme=theme,clearFlags=[id+'-cleared',id+'-seal-paid'],
  threatRules={'policy':'enter only by walking across threshold; follow player only within own arena; defeated flag per island',
  'exit':'both directions always open and not locked by combat; cancel encounter epoch before checking damage; disable projectiles/AOE/telegraphs; cannot follow through threshold',
  'unearnedReset':reset,'persist':'after victory never respawn or award again; saving while active resumes at safePin',
  'clip':'geometry against arena rect (including particles/rings); body and ground landing targets clamp with radius; damage requires active matching epoch and player footprint in zone',
  'normalTransit':'does not route through this region; sea departure and map pivots elsewhere'})
def loops(main,alt,required):
 return dict(loopClockwise=main,loopCounterclockwise=main[::-1],alternateLoop=alt,requiredNonCombatRegions=required,
             canWalkWithZeroAttacks=True,bossAndSecretsNonTransit=True)
def surface(id,island,s,w,h,r,e,p,cont,notes):
 coord=dict(base['world']);coord.update(width=w,height=h)
 pal=PALETTES[id]
 return {'schema':'ripple.world-layout.v1','status':'design-candidate-not-runtime','id':id,'island':island,'surface':s,
         'world':coord,'palette':{'shadow':pal[0],'paper':pal[1],'water':pal[2]},'regions':r,'corridors':e,'pins':p,
         'acceptance':cont,'contentRules':notes}
def write(name,d):
 p=OUT/(name+'.json');p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n');return p
# 1. Moon Shell, a coastal ring with an always-dry interior braiding past the flooded puzzle.
r={'market':disk('沙洲集市',[275,980],155),'tide-maze':disk('涨落潮谜阵',[900,895],171),
 'echo-cave':disk('回音贝洞',[806,340],132),'shell-terrace':disk('巨贝拱廊｜折纸梯平台',[430,505],92,False,'walk-braid'),
 'duel':box('拍浪浅滩',[1480,520],[1270,340,1700,711]),
 'secret':disk('贝背折纸梯小密室',[780,130],72,False,'optional-secret')}
e=[edge(r,'market','tide-maze',142,[(514,1045),(711,997)],name='潮上堤'),edge(r,'tide-maze','echo-cave',130,[(1029,727),(1037,516),(908,400)],name='干岩高径'),
   edge(r,'echo-cave','market',132,[(623,247),(455,250),(258,324),(128,548),(118,753)],name='湾西海岸长径'),
   edge(r,'echo-cave','shell-terrace',100,[(697,460),(554,530)],name='巨贝背坡'),
   edge(r,'shell-terrace','market',100,[(468,647),(422,797)],name='集市内坡'),
   edge(r,'echo-cave','secret',68,[(854,268),(823,197)],'secret-spur','optional-shell-fold','从贝壳背后走上折纸梯'),
   edge(r,'tide-maze','duel',112,[(1113,897),(1185,798),(1188,555),(1230,555),(1270,555),(1480,555)],'arena-spur',name='看台向东到场门')]
p={'dock':mark('沙洲码头岸锚','market',[183,1002],'dock'),'frog':mark('发呆青蛙','market',[319,923],'npc'),
 'rope-stall':mark('沙洲摊位','market',[358,970],'trade'),
 'shell-arch':mark('巨贝拱门','shell-terrace',[428,485]),'folded-back-stairs':mark('贝背折纸梯','echo-cave',[843,287],'optional-puzzle'),
 'far-bronze-bell':mark('远端铜铃','echo-cave',[746,323],'clue'),'fish-rod':mark('半埋钓竿','tide-maze',[850,929],'clue'),
 'moon-shell-node':mark('月贝母采集','tide-maze',[936,933],'finite-resource'),'wet-pocket':mark('退潮浅滩','tide-maze',[953,857],'optional-puzzle'),
 'secret-box':mark('贝背可选宝箱','secret',[780,117],'finite-reward'),
 'arena-safe':mark('拍浪斗场外退路','tide-maze',[1188,555],'vestibule-recovery'),'arena-mouth':mark('拍浪浅滩入口','duel',[1270,555],'boss-entry'),
 'boss':mark('潮壳王·拍浪蟹','duel',[1504,555],'boss'),'seal':mark('月贝钥印与潮盾结算点','duel',[1460,535],'earned-reward')}
moon=surface('moon-shell','moon-shell','land',1780,1300,r,e,p,
  loops(['market','tide-maze','echo-cave','market'],['market','tide-maze','echo-cave','shell-terrace','market'],['market','tide-maze','echo-cave','shell-terrace']),
  ['有标线的干岩高径不随潮封闭；退潮浅滩与孤礁是选做，不准把浮在水面的路片当可走地板。',
   '短雨是画面层；踩中潮湿效果或潮泡伤害不能泄漏到干路。月贝母采空回访仍空；开宝箱独立存档。',
   '回音贝洞入口由巨贝拱门固定辨认，遮挡层可拆；以连续同平面洞廊规划，不设选关按钮。'])
moon['encounter']=battle('crabking',r,p,'duel',555,112,35,100,'retain earned items only',['crabking'],'拍浪时只在场域内裁切；潮后留侧避难带。')
moon['encounter']['safeTerrain']={'retreatRect':[1165,534,1211,574],'arenaLane':['外弧湿带可绕','中央反弹区','南角干礁安全区'] }
moon['encounter']['frozenCanonName']='潮壳王·拍浪蟹'
moon['population']={'ambientEnemies':['clam','shear'],'assetSet':'moon-bell','fieldCombat':'可绕过；低潮谜阵和洞口交汇留干路宽 ≥ 100 u'}
# 2A. Purple Bell surface: stair and dungeon mouth are the two canonical rooms.
r={'stairs':disk('古钟石阶',[280,845],142),'entrance':disk('地牢入口',[1035,325],158),
 'low-sign':disk('石阶脚风檐路台',[947,848],121,False,'walk-braid'),'terrace':disk('古钟西看台',[427,410],110,False,'walk-braid')}
e=[edge(r,'stairs','low-sign',142,[(470,960),(705,954)],name='海风脚道'),edge(r,'low-sign','entrance',142,[(1164,720),(1225,552)],name='外环登阶'),
   edge(r,'entrance','terrace',124,[(827,217),(646,233)],name='紫石上回廊'),edge(r,'terrace','stairs',128,[(294,531),(231,675)],name='铃塔西阶'),
   edge(r,'stairs','entrance',120,[(513,687),(753,554),(925,447)],name='中脊双向折阶')]
p={'dock':mark('古钟石码头岸锚','stairs',[207,875],'dock'),'wind-sign':mark('石阶路牌','low-sign',[944,836]),
 'dungeon-seam':mark('实际徒步进门的门槛','entrance',[1065,317],'walk-portal',facingXY=[0,-1]),
 'bell-rail':mark('古钟看台','terrace',[425,389])}
out=surface('purple-bell-outside','purple-bell','outside',1440,1100,r,e,p,
 loops(['stairs','low-sign','entrance','terrace','stairs'],['stairs','entrance','terrace','stairs'],['stairs','low-sign','entrance','terrace']),
 ['古钟石阶与地牢入口是两间正式区域；西看台和脚道均为地标，不增加房间。',
  '所有楼梯为连续可走坡道。外面有风，门槛内安静；进门时保留进入方向。'])
out['porchToInterior']={'pin':'dungeon-seam','toSurface':'purple-bell-interior','toPin':'outside-seam','bidirectional':True,'input':'walk across physical door; no room card or wait for combat'}
# 2B. Purple Bell dungeon: preserving four canonical chambers. Walk loop forks at echo wing and forge.
r={'vestibule':disk('序厅',[278,860],135),'echo-wing':disk('回音左翼',[407,365],147),'middle-forge':disk('中段锻钟室',[961,565],170),
 'resonance':disk('共振柱连廊',[870,926],102,False,'walk-braid'),'bell-hall':box('大音钟殿',[1475,452],[1270,266,1670,665]),
 'secret':disk('暖白折纸假墙后密室',[757,157],75,False,'optional-secret')}
e=[edge(r,'vestibule','resonance',138,[(504,961),(701,968)],name='静音拱道'),edge(r,'resonance','middle-forge',114,[(977,806)],name='后程拉梯侧的长坡'),
   edge(r,'middle-forge','echo-wing',136,[(803,461),(634,365)],name='主回音廊'),edge(r,'echo-wing','vestibule',132,[(257,482),(196,647)],name='列钟西廊'),
   edge(r,'vestibule','middle-forge',96,[(492,735),(660,680),(815,596)],name='共振柱无门禁副廊'),
   edge(r,'echo-wing','secret',70,[(569,222),(690,180)],'secret-spur','optional-paper-wall','裂纹暖白折纸假墙'),
   edge(r,'middle-forge','bell-hall',112,[(1089,557),(1159,473),(1210,465),(1270,465),(1475,465)],'arena-spur',name='钟殿侧袋')]
p={'outside-seam':mark('序厅外门槛','vestibule',[259,909],'walk-portal',facingXY=[0,1]),
 'big-chime':mark('大号低音钟','echo-wing',[372,329],'puzzle-large'),
 'mid-chime':mark('中号中音钟','echo-wing',[406,325],'puzzle-middle'),
 'small-chime':mark('小号高音钟','echo-wing',[439,325],'puzzle-small'),
 'npc':mark('音痴钟壳兽','echo-wing',[483,391],'npc'),'secret-wall':mark('写实裂纹与暖白假墙','echo-wing',[484,297],'optional-puzzle'),
 'ore':mark('紫音晶采集点','middle-forge',[943,627],'finite-resource'),
 'pillar-group':mark('可见共振柱','resonance',[868,899],'environment'),
 'drop-ladder':mark('后程捷径梯','middle-forge',[1020,614],'optional-shortcut'),
 'optional-box':mark('暖白折纸暗盒','secret',[762,149],'finite-reward'),
 'arena-safe':mark('钟殿门外退让侧袋','middle-forge',[1159,473],'vestibule-recovery'),
 'arena-mouth':mark('钟殿门槛','bell-hall',[1270,465],'boss-entry'),
 'boss':mark('紫钟守卫·大音钟','bell-hall',[1512,445],'boss'),'seal':mark('紫钟钥印与破壳重击结算点','bell-hall',[1428,446],'earned-reward')}
bell=surface('purple-bell-interior','purple-bell','dungeon',1740,1150,r,e,p,
 loops(['vestibule','resonance','middle-forge','echo-wing','vestibule'],['vestibule','middle-forge','echo-wing','vestibule'],['vestibule','resonance','middle-forge','echo-wing']),
 ['大、中、小三个钟用实体尺寸说明低中高，真假墙用暖白折纸与裂纹提示。后程捷径缩短回头路，不是任何基础闭环唯一边。',
  '若隐藏墙/捷径依赖技能先后，绑定到最终剧情契约；这版不假定需要首先清钟殿。'])
bell['porchToExterior']={'pin':'outside-seam','toSurface':'purple-bell-outside','toPin':'dungeon-seam','bidirectional':True}
bell['encounter']=battle('greatbell',r,p,'bell-hall',465,112,38,92,'restore bell readiness without refunding costs',['greatbell'],'共振柱只影响钟殿内，钟壳体积内缩；门外可回序厅。')
bell['encounter']['safeTerrain']={'retreatRect':[1139,456,1179,490],'arenaLane':['中柱边缘','左右干净地面','背后弱点可绕']}
bell['encounter']['frozenCanonName']='紫钟守卫·大音钟'
bell['population']={'ambientEnemies':['bellbeast','bat'],'assetSet':'moon-bell','fieldCombat':'西廊或副廊常开，贴地回音蝠不能飞过墙或夹层'}
# 3. Red Maple: loop crosses one optional sugary feature, with an open bypass.
r={'bridge':disk('枫桥入口',[294,1010],160),'maze':disk('落叶迷廊',[410,395],167),
 'spring':disk('蒸汽枫泉',[1080,900],176),'pavilion':disk('悬空红叶亭',[878,464],97,False,'walk-braid'),
 'arena':box('红叶擂台',[1528,559],[1324,381,1755,771]),'secret':disk('纸藤背后小储室',[804,170],70,False,'optional-secret')}
e=[edge(r,'bridge','maze',136,[(185,841),(192,649),(268,465)],name='枫桥到西侧树间坡道'),
   edge(r,'maze','spring',130,[(584,529),(660,685),(851,759)],name='落叶至暖泉谷径'),
   edge(r,'spring','bridge',140,[(923,1115),(710,1178),(490,1161)],name='下湾干石返回径'),
   edge(r,'maze','pavilion',98,[(536,294),(703,317)],name='悬亭上道'),
   edge(r,'pavilion','spring',100,[(1046,576),(1089,751)],name='暖泉背面石阶坡道'),
   edge(r,'pavilion','secret',70,[(951,351),(898,260)],'secret-spur','optional-dry-vine','沿纸藤显出储物岔路'),
   edge(r,'spring','arena',110,[(1210,892),(1248,764),(1248,581),(1285,581),(1324,581),(1528,581)],'arena-spur',name='暖泉外侧退路')]
p={'dock':mark('枫桥海边码头岸锚','bridge',[229,1045],'dock'),
 'sugar-bridge':mark('紫钟蜂糖双状态桥面','bridge',[334,976],'optional-puzzle'),
 'fox':mark('偷糖小狐狸','maze',[451,346],'npc'),
 'bench':mark('纸灯盆','maze',[384,372],'optional-puzzle'),
 'maple-resin':mark('赤枫琥珀采集点','spring',[1036,920],'finite-resource'),
 'workshop':mark('枫糖工坊','spring',[1100,864],'trade'),
 'mist':mark('蒸汽暖泉','spring',[1090,935],'environment'),
 'pavilion-sign':mark('悬空红叶亭','pavilion',[875,464]),
 'vine':mark('干纸藤提示','pavilion',[913,425],'optional-puzzle'),
 'optional-box':mark('纸藤后的可选宝箱','secret',[810,152],'finite-reward'),
 'arena-safe':mark('红叶擂台外无伤退路','spring',[1248,581],'vestibule-recovery'),
 'arena-mouth':mark('双灵擂台门槛','arena',[1324,581],'boss-entry'),
 'fox-red':mark('枫叶双灵红狐','arena',[1475,527],'boss'),'fox-gold':mark('枫叶双灵金狐','arena',[1582,562],'boss'),
 'seal':mark('赤枫钥印与余烬回响结算点','arena',[1573,631],'earned-reward')}
maple=surface('red-maple','red-maple','land',1850,1380,r,e,p,
 loops(['bridge','maze','spring','bridge'],['bridge','maze','pavilion','spring','bridge'],['bridge','maze','spring','pavilion']),
 ['桥面涂糖前后仍可通行，滑倒是偷糖小狐狸支线；路过主地标不依赖蜂糖交换进度。',
  '枫糖工坊、红叶亭、纸灯盆、纸藤形成小谜题串；不截断主路。',
  '双灵为一场但两角色独立标记；红狐叶形大尾、金狐圆尾，两模式都不能追出门槛。'])
maple['encounter']=battle('maple-twins',r,p,'arena',581,110,31,102,'reset both actors as one encounter until clear; no second key seal',['red-fox','gold-fox'],'同一遭遇运动域；共享代次，两套预警不叠到门外。')
maple['encounter']['safeTerrain']={'retreatRect':[1225,560,1271,602],'arenaLane':['南北允许脱身','中场两狐交错','禁止合计攻击区盖满唯一门口']}
maple['encounter']['frozenCanonName']='双招守卫·枫叶双灵'
maple['population']={'ambientEnemies':['leaf-tanuki','lantern-spirit'],'assetSet':'maple-wind','fieldCombat':'叶亭回路绕开谷底杂兵；红叶亭不是悬空跳跃门槛'}
# 4. Wind Lantern: split lower village steps and a high ramp meeting at the workshop.
r={'village':disk('风车村',[297,1006],156),'headwind':disk('逆风走廊',[478,443],153),
 'workshop':disk('寄居蟹工坊终站',[1080,940],172),'runway':disk('峭壁跑道与起飞台',[992,350],110,False,'walk-braid'),
 'arena':box('巡海灯台',[1517,557],[1327,376,1738,749]),'secret':disk('千灯梯小储室',[513,168],68,False,'optional-secret')}
e=[edge(r,'village','headwind',130,[(199,809),(222,614),(376,470)],name='风车村登千灯梯'),edge(r,'headwind','workshop',128,[(608,587),(721,711),(869,782)],name='下风坡到寄居蟹工坊'),
   edge(r,'workshop','village',140,[(917,1138),(740,1175),(478,1167)],name='风车村下海岸石径'),
   edge(r,'headwind','runway',112,[(637,330),(798,278)],name='逆风走廊上坡'),
   edge(r,'runway','workshop',105,[(1065,489),(1035,687),(1110,786)],name='跑道背面的双向台阶'),
   edge(r,'headwind','secret',72,[(489,319),(525,242)],'secret-spur','optional-lantern-array','千灯梯背风凹处'),
   edge(r,'workshop','arena',112,[(1250,993),(1303,900),(1254,783),(1235,561),(1279,561),(1327,561),(1517,561)],'arena-spur',name='工坊北上侧袋')]
p={'dock':mark('风车村码头岸锚','village',[244,1071],'dock'),'windmills':mark('风车辨识地标','village',[317,974]),
 'lantern-array':mark('可回看纸灯阵','headwind',[450,408],'optional-puzzle'),
 'night-crab':mark('摸鱼守夜蟹','headwind',[466,468],'npc'),
 'wind-sand':mark('风灯砂采集点','headwind',[525,482],'finite-resource'),
 'crab-apprentice':mark('寄居蟹学徒','workshop',[1087,915],'npc'),
 'lamp':mark('工坊主风灯','workshop',[1137,911],'trade'),
 'cliff-launch':mark('峭壁候风起飞口','runway',[1021,324],'glide-launch',facingXY=[-1,-.15]),
 'cliff-landing':mark('跑道回岛踏步','runway',[947,350],'glide-landing'),
 'optional-box':mark('千灯梯可选储物','secret',[514,150],'finite-reward'),
 'arena-safe':mark('巡海灯台外回工坊退路','workshop',[1235,561],'vestibule-recovery'),
 'arena-mouth':mark('巡海灯台门槛','arena',[1327,561],'boss-entry'),
 'boss':mark('风灯守卫·巡海灯灵','arena',[1533,556],'boss'),'seal':mark('风灯钥印与滑翔布结算点','arena',[1485,595],'earned-reward')}
wind=surface('wind-lantern','wind-lantern','land',1830,1375,r,e,p,
 loops(['village','headwind','workshop','village'],['village','headwind','runway','workshop','village'],['village','headwind','workshop','runway']),
 ['逆风、旗草与上升气流只提示方向，陡崖不是走路捷径；主路不会因风速、跑道权限或未学滑翔而关闭。',
  '施工先把三处正式非首领地标和两条回路打通；起飞台是同坐标系的上坡，轴线不剪进巡海灯台。',
  '风灯守卫在场内留左右绕行面，低悬纸鸢不能越水或切入码头。'])
wind['encounter']=battle('sea-lantern',r,p,'arena',561,112,40,102,'return to wind-workshop safe lane',['sea-lantern'],'灯灵短倾向与指向特效需在门内裁切。')
wind['encounter']['safeTerrain']={'retreatRect':[1212,540,1258,582],'arenaLane':['脚座绕左或绕右','风线穿场','门外看台始终安全']}
wind['encounter']['frozenCanonName']='风灯守卫·巡海灯灵'
wind['population']={'ambientEnemies':['paper-kite','wind-guard'],'assetSet':'maple-wind','fieldCombat':'上下运行道分开，起飞台无需击杀才可步行抵达'}
# 5. Lighthouse finale: no encounter, two formal rooms with multiple actual strolls.
r={'square':disk('灯塔广场',[508,761],160),'deck':disk('顶层观风台',[977,334],140),
 'rail':disk('观风木台低层栏杆',[315,442],96,False,'walk-braid'),'ramp':disk('灯塔外侧坡道',[1075,741],98,False,'walk-braid'),
 'postcard-nook':disk('漂流瓶与明信片小景',[622,161],67,False,'optional-secret')}
e=[edge(r,'square','rail',131,[(344,697),(262,590)],name='港畔长椅路'),edge(r,'rail','deck',118,[(499,379),(684,325),(825,345)],name='木台外环小径'),
   edge(r,'deck','ramp',114,[(1191,443),(1205,616)],name='背侧观风回坡'),edge(r,'ramp','square',136,[(897,876),(703,877)],name='灯塔海岸内环'),
   edge(r,'square','deck',117,[(630,620),(808,526)],name='灯塔正向上坡'),
   edge(r,'deck','postcard-nook',72,[(850,235),(751,178)],'secret-spur',name='观风台背侧留信路')]
p={'dock':mark('回声灯塔港岸锚','square',[463,830],'dock'),
 'lighthouse':mark('回声灯塔由暗到亮','square',[532,703],'finale'),
 'red-boats':mark('五艘砖红帆小船停泊','square',[453,807],'finale'),
 'neighbors':mark('既有邻居集合位','square',[558,790],'finale'),
 'bench':mark('长椅与纸飞机','rail',[327,464],'finale'),
 'fireworks':mark('纸灯烟火远景','deck',[1061,341],'finale'),
 'cliff-launch':mark('灯塔顶起飞口','deck',[1026,306],'glide-launch',facingXY=[1,.15]),
 'cliff-landing':mark('风向台回岛踏步','deck',[933,354],'glide-landing'),
 'postcard':mark('暖纸白明信片','postcard-nook',[612,155],'optional-finale'),
 'letter-bottle':mark('漂流瓶','postcard-nook',[649,172],'optional-finale')}
core=surface('lighthouse','lighthouse','land',1500,1050,r,e,p,
 loops(['square','rail','deck','ramp','square'],['square','deck','ramp','square'],['square','rail','deck','ramp']),
 ['无首领、无战斗触发区。点亮前后两条步行路线保留；旗帜只改尾声视觉和选择权。',
  '邻居集合用已有角色，不新增敌人或把 NPC 对话当唯一传送。离岛可以原路坐船，也可在有滑翔资格时从台顶离开。'])
core['encounter']=None
core['population']={'ambientEnemies':[],'npcPlan':'既有邻居按尾声编排，不计新 NPC；集合人数待确认'}
def add_hunt(d,origin,room_title,anchor,radius,mids):
    k='optional-hunt'; r=d['regions']
    r[k]=disk(room_title,anchor,radius,False,'optional-field-combat')
    d['corridors'].append(edge(r,origin,k,78,mids,'field-combat-spur',name='可选挑战入口，不是主路'))
    x0,yy=anchor; enemies=d['population']['ambientEnemies']
    # Field AI, attacks and telegraphs are confined to this optional ground pad.
    d['fieldEncounter']={'region':k,'footprint':{'shape':'disk','radiusGround':radius,'center':anchor},'clearRequiredForTransit':False,
                         'policy':'can flee; begin only after crossing into field pad, damage requires same epoch and footprint in domain; no emit outside',
                         'spawnIds':[],'previewOnly':True}
    for i,n in enumerate(enemies):
        ident='encounter-'+n
        d['pins'][ident]=mark(n,k,[x0+(-1 if i==0 else 1)*radius//2,yy-8],'encounter-field-spawn',actorId=n)
        d['fieldEncounter']['spawnIds'].append(ident)
add_hunt(moon,'echo-cave','外礁干地可选交手点',[1144,259],73,[(974,242)])
add_hunt(bell,'middle-forge','北侧敲钟练习台',[1039,205],76,[(1036,408),(1094,318)])
add_hunt(maple,'maze','逆光枫叶练习角',[270,156],78,[(314,275)])
add_hunt(wind,'runway','吊灯外侧可选交手点',[1405,219],78,[(1168,287)])
SURFACES=[moon,out,bell,maple,wind,core]
for d in SURFACES:write(d['id']+'.design',d)
# Ocean positions are separate from the shore micro-world. Polygon vertices are true collisions in the plan,
# visual coastline can have more detail without modifying these audited blocked cores.
def land(a,center,color,offsets,ref,pin,shore,berth):
 x,z=center
 return dict(name=a,center=center,color=color,landHull=[[x+u,z+v] for u,v in offsets],
    dock=dict(surface=ref,landPin=pin,shorePivot=shore,seaPivot=berth,
              facingXY=[berth[0]-shore[0],berth[1]-shore[1]],alignment='walk pin ↔ shore pivot overlays at same landmark; boat launches through authored gangway, no cross-sea teleport'))
ISLANDS={
 'morning-moss':land('晨苔', [1210,3640],'#7FA764',[(-345,48),(-322,-128),(-210,-253),(-45,-264),(169,-238),(297,-120),(339,32),(241,174),(45,235),(-219,201)],'morning-moss','dock-sail',[1451,3814],[1524,3884]),
 'moon-shell':land('月贝',[1180,1490],'#F2CB7B',[(-338,63),(-219,-97),(-105,-218),(149,-231),(340,-103),(286,22),(111,94),(-12,143),(-151,226),(-284,154)],'moon-shell','dock',[1291,1584],[1290,1661]),
 'purple-bell':land('紫钟',[3110,710],'#A088B6',[(-339,-8),(-275,-147),(-119,-228),(113,-234),(267,-154),(356,-11),(284,138),(91,206),(-157,185),(-326,101)],'purple-bell-outside','dock',[3201,916],[3239,994]),
 'red-maple':land('赤枫',[5100,1530],'#DD895D',[(-373,42),(-288,-120),(-152,-229),(81,-237),(253,-167),(328,-6),(293,112),(124,191),(-57,238),(-234,168)],'red-maple','dock',[4866,1698],[4810,1771]),
 'wind-lantern':land('风灯',[5050,3680],'#EEC385',[(-376,54),(-329,-95),(-161,-197),(102,-215),(282,-135),(365,25),(280,141),(52,214),(-172,209),(-330,139)],'wind-lantern','dock',[4720,3819],[4632,3893]),
 'lighthouse':land('中心灯塔',[3130,2350],'#CBD09B',[(-251,24),(-177,-133),(34,-169),(208,-126),(264,-16),(218,103),(55,164),(-118,130),(-222,95)],'lighthouse','dock',[3185,2514],[3205,2592])
}
def channel(a,b,mids,gate,role,width):
 return {'id':a+'--'+b,'a':a,'b':b,'width':width,'points':[ISLANDS[a]['dock']['seaPivot'],*[list(p) for p in mids],ISLANDS[b]['dock']['seaPivot']],
    'bidirectional':True,'role':role,'availability':{'state':'unresolved-design-choice','ruleClass':gate,'hardGatePredicate':None},
    'geometry': 'recommended nav centerline, closed corridors are not physical blockers until policy locked; use berth/channel enforcement consistently'}
C=[
 channel('morning-moss','moon-shell',[(1127,4045),(720,3973),(610,3525),(608,2695),(680,2110),(852,1835),(1085,1789),(1185,1715)],'ordinary-channel','outer-ring',205),
 channel('moon-shell','purple-bell',[(1610,1625),(1970,1345),(2239,1169),(2698,1050),(3045,1020)],'ordinary-channel','outer-ring',220),
 channel('purple-bell','red-maple',[(3718,869),(4282,995),(4596,1208),(4658,1499),(4648,1675)],'ordinary-channel','outer-ring',220),
 channel('red-maple','wind-lantern',[(4832,2249),(4726,2850),(4585,3384),(4580,3685)],'ordinary-channel','outer-ring',232),
 channel('wind-lantern','morning-moss',[(4247,4197),(3762,4290),(3139,4305),(2554,4325),(1990,4174)],'optional-ring-return','outer-ring',250),
 channel('morning-moss','lighthouse',[(2174,3664),(2562,3215),(2887,2777)],'central-berth-distinct-from-five-seal-reward','spoke-candidate',224),
 channel('red-maple','lighthouse',[(4375,1837),(3892,2095),(3553,2404),(3446,2603)],'central-berth-distinct-from-five-seal-reward','spoke-candidate',200),
 channel('wind-lantern','lighthouse',[(4129,3593),(3728,3096),(3518,2774)],'central-berth-distinct-from-five-seal-reward','spoke-candidate',228)]
OCEAN={
 'schema':'ripple.ocean-plan.v1','status':'design-candidate-not-runtime','id':'connected-sea',
 'world':{'width':6400,'height':4800,'yScale':y,'boatRadius':22,'boatSpeedAssumption':200,'glideSpeedAssumption':230},
 'islands':ISLANDS,'channels':C,'outerClockwise':['morning-moss','moon-shell','purple-bell','red-maple','wind-lantern','morning-moss'],
 'waterPolicy':{'topology':'one continuous world of water; minus blocking land hulls, solid reefs and future configured locked boundaries',
  'navigation':'world-frame steering with boat crossing midpoints; no click-to-level, route menu jump, or load between octants',
  'gateSeparation':{'ordinaryChannelOverlay':'whether a lane has mission gating is unresolved; grey/dotted only on design sheet',
  'physicalDecision':'choose berth-authorization only (sail around but do not berth) OR impassable channel/reef barrier with no alternate gap; not both inconsistently. Until locked do not claim progression enforceable.',
  'fiveSealFinale':'reserved reward/central epilogue condition. It does not automatically lock an ordinary inter-island channel. Whether central landing precedes reward is unresolved.',
  'glideAbility':'V2.1 ties final umbrella sail to Wind Lantern reward; final prerequisites beyond this unknown. No unlock by walking around Wind boss.'},
  'seam':'0.5× pull-back and 0.3–0.4 s crossfade per V2.1 at matching dock/cliff; record input, world-facing direction and save key; pause only visual layer not world navigation',
  'boatGlide':'separate control modes and hull policies; no climbing from boat onto blocked shore outside berth'},
 'reefCandidates':[
  {'id':'moon-offshore-stack','name':'月贝海面孤礁','xy':[1780,1818],'radiusGround':62,'blocking':True},
  {'id':'north-water-marker','name':'北向航标暗礁','xy':[3960,687],'radiusGround':65,'blocking':True},
  {'id':'south-curlew-rocks','name':'南环纸屿群','xy':[3060,3930],'radiusGround':71,'blocking':True}],
 'glide':{'availability':'eligibility split from boat berthing and five-seal-final reward; no unresolved default promotion',
  'candidates':[{'id':'wind-cliff-to-lighthouse-deck','a':'wind-lantern','b':'lighthouse',
    'from':{'surface':'wind-lantern','pin':'cliff-launch','seaPlanXY':[4674,3734]},
    'to':{'surface':'lighthouse','pin':'cliff-landing','seaPlanXY':[3350,2431]},
    'rings':[[4357,3440],[3978,3078],[3659,2737]],'ringRadius':102,
    'backFrom':{'surface':'lighthouse','pin':'cliff-launch','seaPlanXY':[3356,2418]},
    'backTo':{'surface':'wind-lantern','pin':'cliff-landing','seaPlanXY':[4695,3738]},
    'test':'test the full flight line water positions in both directions, arrows align local launch; constrained turn/altitude/energy TBC'}],
   'shapeGuarantee':'design air track can overfly a shore only at connected staged clearance; cannot be verified as gameplay today'},
 'provisionalFanOut':'spokes to center are geometry candidates; quest cannot assume they are open or route order',
 'roomCountRule':'M2 Morning Moss 4 + Moon Shell 4 + Purple Bell (2+4) + Red Maple 4 + Wind Lantern 4 + Lighthouse 2 = 24; loop-only pads, hidden branches, and ocean do not count.'}
write('connected-sea.design',OCEAN)
M={
 'schema':'ripple.archipelago-plan-index.v1','status':'design-candidate-not-runtime',
 'sources':{'v2_1':V2,'mossBase':M2,'mossBaseSha256':hashlib.sha256(raw).hexdigest()},
 'defaults':{k:base['world'][k] for k in ['yScale','walkSpeed','fixedHz','playerRadius']},
 'files':[{ 'id':d['id'],'path':d['id']+'.design.json','roomCount':sum(int(z['countsToward24']) for z in d['regions'].values())} for d in SURFACES],
 'retainedBase':{'id':'morning-moss','roomCount':4,'mode':'reference only, frozen file stays unchanged'},
 'ocean':'connected-sea.design.json','totalFormalRooms':24,'intendedBatches':{
 'moon-shell':'Moon Shell surface, tide optional puzzle, optional fold-stair nook and single crab encounter',
 'purple-bell':'outside and dungeon as one paired seam; two actual walking circuits; check current asset names and gate after encounter changes',
 'red-maple':'valley loop, elevated lane, sugar bridge and dual fox single encounter',
 'wind-lantern':'wind path braid, workshop, lantern encounter; register start/landing pivot only',
 'lighthouse':'two routes, finale, post-card nook, no encounter',
 'ocean':'independently build continuous boat controls and seam, use placeholder locked display until story rule confirmed; wait for scope before core glide production'},
 'canon':{'phase':'M2 layout baseline is authoritative for walking units and encounter-gate logic. V2.1 older left/right art spec does not override current multiple directional rig contract.',
  'items':{'resources':['晨苔露珠','月贝母','紫音晶','赤枫琥珀','风灯砂'],
           'skills':['回风斩','潮盾','破壳重击','余烬回响','滑翔'],
           'tradeChain':['半干的青蛙泳圈','走音的小海螺','紫钟蜂糖罐','踩扁的砖红纸风车','海风午睡眼罩','晴雨草挂坠·真'],
           'spiralCraft':'五片伞布累计、五枚钥印各只结算一次；奖励不等于交通门禁'}},
 'pending':['普通外环航线的开放顺序与回访条件','中心岛可否先泊后点灯；五印只解锁奖励还是也影响中心泊位需产品决定',
            '滑翔气流强度、体力、航程、天气和海面碰撞仍需实测','高低坡层和洞廊遮挡绘制细节','NPC 换物对话、外观、分布最终签字',
            'Boss 数值、怪物寻路覆盖、机关触发、存档迁移以及任意手机真机操作均未开发']}
write('archipelago.design-index',M)
print('Generated',len(SURFACES),'surface contracts, one continuous ocean, one index')
