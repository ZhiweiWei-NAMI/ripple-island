// One ordinary sky, sea haze and paper cloud banks, on the same WebGL canvas.
// No texture of the map or fake island artwork: the silhouettes are separate,
// genuine 3-D coast batches seen cylindrically from the skiff's world position.
export const skyVertex=`varying vec2 uvSky;uniform vec3 mainEye;
void main(){uvSky=uv;gl_Position=vec4(position.xy,0.,1.);if(distance(cameraPosition,mainEye)>.015)gl_Position=vec4(3.,3.,3.,1.);}`;
export const skyFragment=`varying vec2 uvSky;uniform float amount,yaw,time,horizon;
float bump(float x,float w){return max(0.,1.-x*x/(w*w));}
void main(){
 float y=1.-uvSky.y;float az=(uvSky.x-.5)*3.42+yaw;
 float horizonY=horizon+.003*sin(az*3.)+.002*sin(az*8.+.6);
 float band=1.-smoothstep(horizonY+.043,horizonY+.15,y);
 if(band*amount<=.001)discard;
 vec3 top=vec3(.365,.645,.710),haze=vec3(.818,.881,.776);
 vec3 col=mix(top,haze,smoothstep(-.10,horizonY+.01,y));
 // Soft-bottomed, folded cumulus. Angular coordinates turn with this sky.
 for(int i=0;i<6;i++){
  float fi=float(i),at=-3.02+fi*1.14+.11*sin(fi*8.);
  float dx=atan(sin(az-at-time*.0015),cos(az-at-time*.0015));
  float cy=horizonY-.047-.038*(.5+.5*sin(fi*7.31));
  float rise=.010*bump(dx,.38)+.026*bump(dx-.04,.146)+.019*bump(dx+.115,.105)+.018*bump(dx-.156,.104);
  float lit=smoothstep(cy-rise-.002,cy-rise+.002,y)*(1.-smoothstep(cy-.007,cy+.009,y))*smoothstep(.003,.012,rise);
  col=mix(col,vec3(.908,.903,.783),lit*.75);
 }
 float sea=smoothstep(horizonY-.002,horizonY+.006,y);
 float waves=.5+.5*sin(az*32.+y*210.+.4*sin(az*13.)-time*.26);
 vec3 farSea=mix(vec3(.175,.425,.469),vec3(.522,.719,.657),exp(-max(0.,y-horizonY)*19.));
 farSea+=vec3(.035,.039,.033)*smoothstep(.91,1.,waves)*smoothstep(.012,.044,y-horizonY);
 col=mix(col,farSea,sea);
 gl_FragColor=vec4(col,amount*band);
 #include <colorspace_fragment>
}`;
export const coastVertex=`attribute float pane;
uniform vec3 mainEye;uniform vec2 towerXZ;uniform float towerBase;uniform vec2 observer;uniform float yaw,centre,horizon,aspect,thumb,lit;uniform vec2 pixels;
varying vec3 tint;varying float topY,actualDistance,bearingOffset,glass;
void main(){
 vec2 d=position.xz-observer;float D=max(2.,length(d));
 float a=atan(d.x,-d.y),delta=atan(sin(a-centre),cos(a-centre)),c=atan(sin(centre-yaw),cos(centre-yaw));
 if(pane>.5){
  vec2 foot=towerXZ-observer;float fa=atan(foot.x,-foot.y),fd=atan(sin(fa-centre),cos(fa-centre));
  delta=fd+atan(sin(delta-fd),cos(delta-fd))*1.70;
 }
 float arc=c+delta;float X=arc/1.71;
 // A low perspective from the real sea: headlands overlap according to
 // physical depth. The telephoto shoulder reads a distant lantern room
 // without pulling the near polygonal coast or the helm into a little globe.
 float lens=clamp(pixels.x*.64,425.,865.);
 float dY=mix(D,sqrt(35.*D),smoothstep(28.,81.,D));
 float y=horizon+(2.92-position.y)*lens/(max(18.,dY)*pixels.y);
 // Near headlands sink gently into spray rather than extruding under the boat.
 topY=y;actualDistance=D;bearingOffset=arc;glass=pane;
 float key=.75+.34*max(0.,dot(normalize(normal),normalize(vec3(-.55,1.,.41))));
 tint=mix(color*key,vec3(.337,.510,.517),smoothstep(20.,125.,D)*.30);
 if(pane<-.5)tint=mix(color,vec3(.259,.520,.528),.47);
 if(pane>.5){float height=(position.y-towerBase)/1.21;
   if((height>1.375&&height<1.465)||(height>2.245&&height<2.495))tint=mix(tint,vec3(.82,.74,.55),.62);
 }
 if(pane>1.5)tint=mix(vec3(.193,.351,.374),vec3(.99,.75,.32),lit);
 // This is the distant optical field, with its own consistent depth; the
 // near gameplay field below the haze never writes this part of the buffer.
 gl_Position=vec4(X,1.-2.*y,-.993+min(1.,D/195.)*.018,1.);if(distance(cameraPosition,mainEye)>.015)gl_Position=vec4(3.,3.,3.,1.);
}`;
export const coastFragment=`varying vec3 tint;varying float topY,actualDistance,bearingOffset,glass;uniform float amount,horizon,opacity;
void main(){
 float alpha=amount*opacity*(1.-smoothstep(horizon+.074,horizon+.121,topY))*(1.-smoothstep(1.64,1.72,abs(bearingOffset)));
 if(glass<-.5)alpha*=.54;if(alpha<.025)discard;gl_FragColor=vec4(tint,alpha);
 #include <colorspace_fragment>
}`;
