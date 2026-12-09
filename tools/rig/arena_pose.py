"""Original 10 Hz stylized motion study of the battle reference's protagonist.

Foot positions are hand-located estimates on a 640x360 plate. They capture
screen-space staging, not a 3D solve or proof of exact matching. F09–10's
secondary silhouette, all monsters, afterimages and effects are separate.
"""
import math

# frame position includes visual lookup uncertainty: no subpixel precision.
_FEET=[
 (153,231),(153,231),(152,231),(150,232),(147,231),(147,231),(149,228),(149,231),(150,230),
 (396,274),(430,277),(481,285),(507,285),(540,285),(542,284),(538,284),
 (522,269),(515,270),(486,270),(467,266),(450,263),(432,260),(412,260),(372,263),
 (363,266),(345,267),(351,268),(360,271),(347,277),(345,270)
]
# yaw (screen right=90), chest tilt toward front, twist, running effort, blade sweep, hood twist.
_CONTROLS=[
 (103,9,-5,.06,-7,-2),(103,9,-5,.06,-7,-2),(102,10,-5,.07,-7,-2),
 (100,9,-5,.06,-7,-2),(100,8,-6,.06,-7,-2),(100,9,-6,.07,-6,-2),
 (96,11,-5,.08,-8,-2),(96,13,-4,.08,-10,-2),(93,21,-4,.26,-5,0),
 (95,46,-8,.91,9,0),(95,52,-9,1.0,11,-3),(93,49,-8,.98,11,-3),
 (91,48,-6,1.0,9,-4),(87,44,-5,.88,8,-4),(73,33,-4,.68,2,-4),
 (49,22,-6,.46,-6,-9),(20,8,-8,.08,-13,-16),(320,7,-6,.08,-11,-11),
 (282,23,2,.42,-8,-4),(280,43,4,.89,7,-3),(279,47,4,.99,9,-3),
 (277,48,3,1.0,11,-1),(275,47,4,1.0,10,-1),(275,44,5,.92,9,-1),
 (286,37,8,.77,9,0),(297,27,12,.57,16,-5),(311,18,28,.38,54,-20),
 (338,12,51,.25,96,-40),(18,7,65,.15,140,-54),(52,17,24,.24,78,-18)
]

def phase(i):
    if i<=7:return 'ready'
    if i==8:return 'coil'
    if i<=15:return 'dodge-out'
    if i<=18:return 'plant-and-pivot'
    if i<=25:return 'return-dash'
    return 'sweep'
    
def note(i):
    if i in (9,10):return 'selected front solid pose among source overlap; rear silhouette remains reference-only'
    if i in (13,14,15):return 'edge angle/foot partly difficult in reference'
    if i>=26:return 'partial occlusion by impact flash/arc; approximate staging'
    return 'manual visual ground contact estimate'

arena_pose_table=[
    {'f':i,'foot':list(_FEET[i]),'yaw':yaw,'pitch':pitch,'twist':twist,'effort':effort,
     'blade':blade,'head':head,'lift':(.004 if i in (13,21) else 0),'wind':.22+.7*effort,
     'phase':phase(i),'note':note(i)}
    for i,(yaw,pitch,twist,effort,blade,head) in enumerate(_CONTROLS)
]

def apply_arena(row, reset, rot):
    reset()
    f, y, p, s, effort, cut, look = (row[k] for k in ('f','yaw','pitch','twist','effort','blade','head'))
    dash_angle=math.sin((f-9 if f<=15 else f-19)*1.65+.78)
    dash_amplitude=effort*(.76+.24*math.cos(f*.39))
    stride='dodge-out'==row['phase'] or 'return-dash'==row['phase']
    rr=0 if not stride else dash_angle*29*dash_amplitude
    rot('hips.YAW',yaw=y)
    rot('spine',pitch=p*.47,yaw=s*.6,roll=-3*effort)
    rot('chest',pitch=p*.53,yaw=s*.4,roll=-(7*effort+3))
    rot('head.LOOK',pitch=-p*.37,yaw=look,roll=2*effort)
    rot('thigh.L',pitch=-15+rr-roll_grip(row),roll=-3-3*effort)
    rot('shin.L',pitch=max(12,24-rr*.51+10*effort))
    rot('foot.L',pitch=-15+rr*.21)
    rot('thigh.R',pitch=11-rr-roll_grip(row)*.46,roll=3+5*effort)
    rot('shin.R',pitch=max(9,25+rr*.56+10*effort))
    rot('foot.R',pitch=-11-rr*.17)
    rot('upper_arm.L',pitch=8-rr*.43,yaw=-4,roll=-12-effort*5)
    rot('forearm.L',pitch=-18-effort*15,roll=4+effort*10)
    shoulder_yaw=-14 + cut*.78
    rot('upper_arm.R',pitch=-44+rr*.21-cut*.12,yaw=shoulder_yaw,roll=11+effort*4+cut*.23)
    rot('forearm.R',pitch=-34-effort*10+cut*.14,yaw=cut*.14,roll=9)
    rot('hand.R',yaw=-9+cut*.10,pitch=14-effort*5,roll=-4)
    rot('cape.shoulder',pitch=3+8*effort,yaw=-s*.20,roll=effort*2)
    rot('cape.drape',pitch=7+30*effort,yaw=-s*.50,roll=-rr*.28)
    rot('cape.hem',pitch=3-4*effort,yaw=-s*.17,roll=-rr*.32)
    rot('cape.tip.L',pitch=8+effort*14,roll=-7-rr*.26)
    rot('cape.tip.R',pitch=6+effort*16,roll=5+rr*.15)
    rot('cape.lapel.R',yaw=-(12+effort*15),pitch=13+effort*14,roll=9+cut*.13)
    rot('cape.lapel.L',yaw=15+effort*8,pitch=8+effort*9,roll=-5)

def roll_grip(row):
    return row['effort']*16 + (6 if row['phase']=='coil' else 0)
