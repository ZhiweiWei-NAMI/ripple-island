"""Source-aligned, single-camera arena pose study. Observed pixels are coarse
manual labels (640x360). Hidden toes/hands below are animation hypotheses."""
import math

# Ground registration centre on arena plate. It follows opaque actor only,
# rejecting F09/F10's backward ghost. Not an observed 3-D pelvis.
GROUND=[
 (153,231),(153,231),(152,231),(150,232),(147,231),(147,231),(149,229),(149,231),(150,230),
 (398,274),(421,270),(474,277),(502,279),(536,282),(541,280),(537,276),(523,271),(514,270),
 (489,267),(466,264),(448,260),(431,259),(411,256),(376,258),(359,264),(343,264),
 (352,265),(361,271),(348,275),(345,270)
]
# Yaw/front, chest pitch, crouch pelvis, local X screen-right displacement,
# head yaw relative, cape-deploy. Mapped with per-frame anatomy rather than sinusoidal limb swing.
BODY=[
 (68,13,.110,-.10,4,.16),(67,13,.111,-.09,4,.16),(67,14,.117,-.09,4,.14),(68,12,.112,-.10,4,.145),
 (66,11,.111,-.10,5,.13),(68,13,.115,-.095,4,.13),(72,18,.136,-.085,5,.15),(74,21,.141,-.075,4,.17),(78,31,.171,-.023,3,.32),
 (91,74,.236,-.028,11,.94),(95,71,.242,.018,8,1.),(98,64,.226,.052,4,1.),(102,62,.228,.069,5,.99),
 (115,36,.185,.078,8,.93),(139,23,.089,.072,13,.84),(161,12,.061,.061,11,.60),
 (179,4,.025,.009,2,.22),(187,6,.038,-.036,8,.28),(242,28,.164,-.045,14,.69),
 (264,49,.189,-.062,5,.97),(270,54,.195,-.052,3,1.),(270,55,.192,-.057,3,1.00),
 (267,55,.201,-.071,3,.98),(269,47,.174,-.071,3,.95),(263,35,.154,-.062,5,.85),
 (234,35,.182,-.060,13,.64),(141,33,.219,-.030,30,.48),(165,17,.177,-.028,22,.38),
 (155,30,.216,.028,24,.46),(135,24,.179,.049,26,.40)
]
# Feet centre offsets (dry ground) from GROUND; sides are handed consistently.
# Coordinates are authored if a source shoe is not separable from shadow/trail.
# columns R x/y, L x/y, R toe lift, L toe lift (world)
FOOT=[
 (-16,4,14,-5,0,0),(-16,4,14,-5,0,0),(-16,4,14,-5,0,0),(-16,4,14,-5,0,0),
 (-14,4,14,-5,0,0),(-14,4,15,-5,0,0),(-15,5,14,-3,0,0),(-15,5,15,-5,0,0),(-15,4,12,-4,0,.015),
 (-27,1,9,-5,.069,0),(-28,2,7,-6,.073,.014),(-24,5,0,-4,.065,0),(-24,5,1,-2,.056,0),
 (-22,3,4,-4,.051,0),(-16,2,5,-6,.028,0),(10,0,-10,-7,0,.018),
 (15,6,-14,3,0,0),(13,5,-15,3,0,0),(13,4,-12,-5,.022,0),
 (21,-1,-9,-4,.033,0),(23,0,-14,-2,.057,0),(23,0,-15,-2,.066,0),
 (25,0,-13,-1,.061,0),(22,2,-15,-2,.058,0),(23,3,-13,-3,.052,0),(15,4,-11,-6,.041,0),
 (13,5,-10,-6,0,0),(14,6,-11,-6,0,0),(17,6,-13,-3,.024,0),(17,6,-17,0,0,0)
]
# Right-hand and left wrist offsets in source *projected X* from ground, desired z body fractions,
# blade angle in image x-right,y-down coordinates. Values guide an original mesh; not truth under flash.
HAND=[
 (-22,.73,18,.88,39),(-22,.73,18,.88,39),(-22,.73,18,.88,43),(-21,.73,18,.89,38),
 (-20,.74,18,.89,39),(-21,.74,19,.89,41),(-20,.71,15,.87,41),(-19,.71,15,.85,38),(-17,.67,14,.81,30),
 (10,.54,-12,.70,10),(10,.52,-13,.64,15),(13,.54,-9,.64,27),(13,.54,-8,.65,31),
 (12,.58,-9,.71,32),(12,.68,-12,.84,16),(12,.73,-11,.91,12),
 (24,.82,-22,.82,7),(21,.81,-21,.84,7),(12,.74,-17,.78,-17),
 (5,.54,-24,.63,-150),(0,.54,-24,.62,-151),(-2,.51,-26,.62,-150),(-4,.51,-27,.62,-146),
 (-7,.55,-28,.64,-138),(-8,.59,-26,.65,-135),(-11,.65,-22,.65,-127),
 (-11,.77,-12,.89,155),(13,1.01,9,.80,-82),(17,.95,-4,.79,-14),(13,.82,-4,.69,56)
]

def phase(i):
 if i<=7:return 'ready'
 if i==8:return 'coil'
 if i<=14:return 'dodge-out'
 if i<=18:return 'plant-and-pivot'
 if i<=25:return 'return-dash'
 return 'sweep'
def note(i):
 if i in (9,10):return 'forward opaque stance only; ghost makes rear extremities inconclusive'
 if i in (11,12,13):return 'trailing limbs partly under cyan wake'
 if i in (14,15):return 'confirmed away; trailing limbs/shoulder obscured'
 if i>=26:return 'white impact/teal arc occludes wrists and sword in part; blade path authored, not recovered'
 return 'visible silhouette and manually marked floor estimate'
# First registered pass, signed residual on same native plate; no new scale
# is inferred at these samples. The solve applies only bounded joint offsets.
HEAD_TWEAK=[
 (-7,0),(-10,0),(-10,0),(-8,0),(-5,0),(-6,1),(-13,2),(-14,-1),
 (-16,-2),(-18,1),(-5,5),(6,1),(3,-2),(-9,-3),(-10,-2),(-9,-2),
 (1,-1),(2,-1),(-2,-2),(6,-4),(6,-3),(-6,-4),(-7,-3),(-4,-3),(3,-3),(9,-2),
 (-6,2),(-5,0),(-4,-2),(-7,-3)
]
arena_pose_table=[
 {'f':i,'foot':list(GROUND[i]),'yaw':yaw,'pitch':pitch,'pelvisDrop':drop,'leanX':x,'head':look,'wind':wind,
  'feet':FOOT[i],'wrist':HAND[i],'headTweakPlatePx':HEAD_TWEAK[i],'phase':phase(i),'note':note(i),'twist': 0 if i<26 else (22,-15,-26,33)[i-26]}
 for i,(yaw,pitch,drop,x,look,wind) in enumerate(BODY)
]

def apply_arena(row, reset, rot):
 reset()
 f,yaw,p,coal,tw=row['f'],row['yaw'],row['pitch'],row['wind'],row['twist']
 s=-1 if 19<=f<=25 else 1
 rot('hips.YAW',yaw=yaw)
 rot('spine',pitch=p*.54,yaw=tw*.36,roll=s*(-4*coal))
 rot('chest',pitch=p*.46,yaw=tw*.64,roll=s*(-7*coal-1))
 rot('head.LOOK',pitch=-p*.31,yaw=row['head'],roll=s*2*coal)
 # Upper cape follows chest. Lower seams peel independently horizontally.
 rot('cape.shoulder',pitch=3-22*coal,yaw=-tw*.14,roll=s*coal*5)
 rot('cape.drape',pitch=6+7*coal,yaw=-tw*.40,roll=-s*coal*7)
 rot('cape.hem',pitch=-1+8*coal,yaw=-tw*.22,roll=-s*coal*6)
 rot('cape.tip.L',pitch=5+coal*8,roll=-s*coal*11)
 rot('cape.tip.R',pitch=5+coal*8,roll=s*coal*9)
 rot('cape.lapel.R',yaw=-14-coal*12,pitch=9+coal*7,roll=4)
 rot('cape.lapel.L',yaw=15+coal*8,pitch=10+coal*5,roll=-5)
