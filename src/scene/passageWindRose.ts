import * as T from 'three';
/** A pair of quiet cardinal readings beneath an actual 3-D skyline. They
 * label true bearings, never stand in for the tower or the coast geometry. */
export function cardinalPaper(){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=64;
 const c=canvas.getContext('2d')!;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 c.font='700 39px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
 const labels=['北 N','东 E','南 S','西 W'];
 labels.forEach((s,i)=>{const x=i*128+64;c.lineWidth=7;c.strokeStyle='#fff1d1';c.strokeText(s,x,37);
   c.fillStyle='#254b51';c.fillText(s,x,37);
   c.fillStyle='#d9d7ba';c.beginPath();c.moveTo(x-3,9);c.lineTo(x,2);c.lineTo(x+3,9);c.fill();});
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 const xy:number[]=[],uv:number[]=[],az:number[]=[];
 for(let k=0;k<4;k++)for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
   xy.push(x,y,0);uv.push((k+(x+1)/2)/4,(y+1)/2);az.push(k*Math.PI/2);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xy,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('az',new T.Float32BufferAttribute(az,1));return {geo,tex};
}
export const tellVertex=`attribute float az;uniform float yaw,horizon;uniform vec2 pixels;uniform vec3 mainEye;
 varying vec2 st;varying float side;
 void main(){st=uv;float d=atan(sin(az-yaw),cos(az-yaw)),x=d/1.71;side=abs(x);
 vec2 halfPx=vec2(25.,12.)*clamp(pixels.y/390.,1.,1.22);
 gl_Position=vec4(x+position.x*halfPx.x*2./pixels.x,1.-2.*(horizon+.110)+position.y*halfPx.y*2./pixels.y,-.998,1.);
 if(distance(cameraPosition,mainEye)>.015)gl_Position=vec4(3.,3.,3.,1.);}`;
export const tellFragment=`uniform sampler2D glyph;uniform float amount;varying vec2 st;varying float side;
 void main(){vec4 col=texture2D(glyph,st);float a=col.a*amount*.91*(1.-smoothstep(.88,.99,side));if(a<.012)discard;gl_FragColor=vec4(col.rgb,a);
 #include <colorspace_fragment>
 }`;
