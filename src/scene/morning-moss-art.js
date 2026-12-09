/*
 * Ripple Island / Morning Moss M2 — original procedural papercraft world art.
 * No source images, no third-party assets, no collisions, no game state.
 * Contract: createMorningMossArt(frozenMap). Context already in world coordinates.
 * Time in seconds. Source coordinates are World 1600x1200 (never y-rescaled here).
 */
(function(g){
'use strict';
const TAU=2*Math.PI, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const L=(a,b,t)=>a+(b-a)*t;
const len=(x,y)=>Math.hypot(x,y);
const rgb=(a,b,k)=>`rgb(${a.map((v,i)=>Math.round(L(v,b[i],k))).join(',')})`;
function prng(seed){return ()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function p(ctx,points,fill,stroke,line=1){
    if(points.length<2)return;ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke();}
}
function line(ctx,points,color,w=1){
    ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
}
function oval(ctx,x,y,rx,ry,fill,rot=0,stroke=null,w=1){
    if(rx<=0||ry<=0)return;ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,TAU);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function canvas(w,h){
    const c=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(w,h);
    c.width=w;c.height=h;return c;
}
function segmentDist(x,y,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],n=dx*dx+dy*dy;
    const t=n>1e-12?clamp(((x-a[0])*dx+(y-a[1])*dy)/n,0,1):0;
    return len(x-a[0]-t*dx,y-a[1]-t*dy);
}
function makeField(map){
    const entries=Object.values(map.regions),Y=map.world.yScale;
    const sy=a=>[a[0],a[1]/Y];
    const segs=map.corridors.flatMap(v=>v.points.slice(1).map((b,i)=>[sy(v.points[i]),sy(b),v.width/2]));
    return (x,y)=>{
        let d=1e9;
        for(const s of entries){
            if(s.walkPad.shape==='disk'){d=Math.min(d,len(x-s.anchor[0],(y-s.anchor[1])/Y)-s.walkPad.radius);}
            else{
                const [a,b,c,e]=s.walkPad.bounds;
                const qx=Math.max(a-x,x-c),qy=Math.max(b-y,y-e)/Y;
                d=Math.min(d,len(Math.max(0,qx),Math.max(0,qy))+Math.min(0,Math.max(qx,qy)));
            }
        }
        for(const [a,b,w] of segs)d=Math.min(d,segmentDist(x,y/Y,a,b)-w);
        return d;
    };
}
/* Marching squares + edge chaining. Shape comes from the frozen walk-footprint dimensions. */
function tracing(fn,w,h,s=10){
    const nx=Math.ceil(w/s)+2,ny=Math.ceil(h/s)+2;const xy=(i,j)=>[i*s-s,j*s-s];
    const v=Array.from({length:ny},(_,j)=>Array.from({length:nx},(_,i)=>fn(...xy(i,j))));
    const all=new Map();let serial=0;
    const pairs={1:[[3,0]],2:[[0,1]],3:[[3,1]],4:[[1,2]],5:[[3,0],[1,2]],6:[[0,2]],7:[[3,2]],8:[[2,3]],
      9:[[0,2]],10:[[0,1],[2,3]],11:[[1,2]],12:[[3,1]],13:[[0,1]],14:[[3,0]]};
    const seg=[];
    for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
        const c=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]],z=c.map(([u,k])=>v[k][u]);
        const type=z.reduce((a,n,k)=>a|(n<0?1<<k:0),0);
        let q=pairs[type];if(!q)continue;
        if((type===5||type===10)&&z.reduce((a,n)=>a+n,0)<0)q=type===5?pairs[10]:pairs[5];
        function edge(e){
            const a=c[e],b=c[(e+1)%4],an=a.join(','),bn=b.join(','),key=[an,bn].sort().join('|');
            if(!all.has(key)){
                const t=z[e]/(z[e]-z[(e+1)%4]);const aa=xy(...a),bb=xy(...b);
                all.set(key,{k:serial++,p:[L(aa[0],bb[0],t),L(aa[1],bb[1],t)],links:[]});
            }
            return all.get(key);
        }
        for(const [a,b] of q){const u=edge(a),z=edge(b);u.links.push(z);z.links.push(u);seg.push(u,z);}
    }
    const visited=new Set(),loops=[];
    for(const head of seg){
        if(visited.has(head.k))continue;
        const pts=[];let prev=null,node=head;
        for(let n=0;node&&!visited.has(node.k)&&n<99999;n++){
            pts.push(node.p);visited.add(node.k);const to=node.links.find(t=>t!==prev&&!visited.has(t.k));
            prev=node;node=to;
        }
        if(pts.length>=6)loops.push(pts);
    }
    return loops;
}
function path(loops){
    const q=new Path2D();
    for(const a of loops){q.moveTo(...a[0]);for(const z of a.slice(1))q.lineTo(...z);q.closePath();}
    return q;
}
function resample(q,dist=24){
    let a=q[0],k=1;const out=[a];
    for(let n=0;k<=q.length&&n<q.length*5;n++){
        const b=q[k%q.length],d=len(b[0]-a[0],b[1]-a[1]);
        if(d<dist){k++;continue;}
        a=[L(a[0],b[0],dist/d),L(a[1],b[1],dist/d)];out.push(a);
    }
    return out;
}
const cliffP=['#574260','#74536b','#876075','#6d546d','#947282','#9b696e','#af7875','#8a6280','#ba857f'];
const topP=['#708250','#5c754e','#8fa258','#799052','#7e9250','#a1a85e','#abb565'];
const seaP=['#156172','#1e6d7b','#2c7885','#2e7f89','#438d92'];
const mossP=['#718741','#7f9b49','#8ea454','#a5b75e','#bfba66','#5b773f','#587849'];
const stoneP=['#7c627d','#967389','#624a66','#b28b9b','#79617c','#5e526f'];
const pick=(a,r)=>a[Math.floor(r()*a.length)];
function clipTone(ctx,x,y,rx,ry,color,power=.44){
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,.05,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    ctx.globalAlpha=power;
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
}
function pebble(ctx,x,y,r,h,rand,fol=true){
    const a=Math.floor(rand()*3);
    const pts=[[-.99,.0],[-.71,-.43],[-.11,-.59],[.63,-.43],[1,-.1],[.51,.25],[-.42,.27]];
    const base=pts.map(s=>[x+r*s[0],y+r*s[1]*.60]), crown=pts.map((s,i)=>[x+r*s[0]*.70+(i%2-1)*r*.04,y-h+r*s[1]*.32]);
    const c=[x-r*.12,y-h-r*.245];
    oval(ctx,x+4,y+r*.17,r*1.12,r*.27,'rgba(46,42,53,.23)');
    for(let i=0;i<base.length;i++){
        const j=(i+1)%base.length;
        p(ctx,[base[i],base[j],crown[j],crown[i]],stoneP[(i+a)%stoneP.length]);
        p(ctx,[crown[i],crown[j],c],stoneP[(i+a+2)%stoneP.length]);
    }
    if(fol&&rand()>.42){
        for(let j=0;j<5;j++){
            const ang=(j*.9)+rand(),u=x+Math.cos(ang)*r*.54,v=y-h-r*.1+Math.sin(ang)*r*.28;
            p(ctx,[[c[0],c[1]],[u-r*.13,v],[u+r*.09,v-r*.13],[u+r*.18,v+r*.025]],pick(mossP,rand));
        }
    }
}
function paperLeaf(ctx,x,y,angle,span,wide,bright,dark,tip=0){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    p(ctx,[[0,0],[span*.38,-wide],[span*.72,-wide*.49],[span,tip],[span*.65,wide*.67],[span*.33,wide*.52]],dark);
    p(ctx,[[0,0],[span*.38,-wide],[span*.72,-wide*.49],[span,tip]],bright);
    ctx.restore();
}
function fern(ctx,x,y,sz,seed){
    const r=prng(seed);oval(ctx,x+5,y+2,sz*.68,sz*.12,'rgba(44,53,42,.28)');
    const angs=[-.34,-.73,-1.19,-1.74,-2.19,-2.71];
    for(let i=0;i<angs.length;i++){
        const a=angs[i]+r()*.21,lh=sz*(.68+r()*.49);
        ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.scale(1,.74);
        const d=pick(mossP,r),h=pick(mossP,r);
        ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(lh*.6,-lh*.2,lh,0);ctx.lineWidth=1+lh*.037;ctx.strokeStyle='#556a43';ctx.stroke();
        for(let k=1;k<=5;k++){
            const m=k*.151,stem=lh*m,sy=-Math.sin(m*Math.PI)*lh*.104,w=(1-m)*lh*.36;
            paperLeaf(ctx,stem,sy,-.48,w,lh*.063,h,d);
            paperLeaf(ctx,stem+lh*.03,sy,.54,w*.98,lh*.058, d,'#67874c');
        }
        paperLeaf(ctx,lh*.8,-lh*.028,.06,lh*.24,lh*.043,'#c9bc68',h);
        ctx.restore();
    }
}
function grassBlade(ctx,x,y,s,r){
    if(s<3)return;const col=pick(mossP,r);
    for(let i=0;i<5;i++){
        const b=(i-2)*s*.26,t=b*(1.9+r()); const l=s*(.50+r()*.7);
        p(ctx,[[x+b*.3,y],[x+t-s*.072,y-l*.68],[x+t,y-l],[x+b+s*.114,y-l*.22]],i%2===0?col:'#667d4e');
    }
}
function blossom(ctx,x,y,s,r){
    const n=5+(r()>.42?1:0),v=r()*TAU;
    for(let j=0;j<n;j++){
        const a=v+j*TAU/n;
        paperLeaf(ctx,x,y,a,s*(.7+r()*.25),s*.215,j%2===0?'#f7efd0':'#e8dfb5','#e1d6ac');
    }
    oval(ctx,x,y,s*.19,s*.16,'#cf984f');oval(ctx,x-s*.03,y-s*.06,s*.09,s*.063,'#ffdf83');
}
function mossCypress(ctx,x,y,s,seed){
    const r=prng(seed),h=s*(1.40+r()*.28);
    oval(ctx,x+s*.25,y+s*.12,s*.64,s*.20,'rgba(34,56,45,.26)');
    p(ctx,[[x-s*.14,y],[x+s*.12,y],[x+s*.11,y-h*.67],[x-.13*s,y-h*.74]],'#755d46');
    p(ctx,[[x-s*.13,y],[x-s*.04,y-s*.12],[x-s*.02,y-h*.74],[x-s*.12,y-h*.5]],'#9d7956');
    const g=s*.95;
    for(let k=0;k<7;k++){
        const a=L(.91,.25,k/7),yy=y-h*.30-k*h*.11,xx=x+(r()-.5)*s*.22;
        const p0=[xx,yy-g*a*.66],p1=[xx-g*a*.57,yy],p2=[xx-g*a*.35,yy+g*a*.15],p3=[xx+g*a*.31,yy+g*a*.18],p4=[xx+g*a*.68,yy+g*a*.07],center=[xx-g*a*.11,yy-g*a*.12];
        p(ctx,[p0,p1,p2,center],pick(mossP,r));p(ctx,[p2,p3,p4,center],'#576f42');p(ctx,[p4,p0,center],pick(mossP,r));
        if(k%2===0)p(ctx,[p0,[xx-g*a*.09,yy-g*a*.25],[xx-g*a*.36,yy-g*a*.09]],'rgba(204,201,110,.35)');
    }
}
function barrel(ctx,x,y,s){
    oval(ctx,x+3,y+3,s*.63,s*.23,'#664f4b55');
    const pts=[[x-.46*s,y-.98*s],[x+.46*s,y-.98*s],[x+.53*s,y-.35*s],[x+.39*s,y],[x-.44*s,y],[x-.57*s,y-.34*s]];
    p(ctx,pts,'#8a5d48','#735947',1.4);
    for(let k=0;k<5;k++){const xx=x-.43*s+k*.207*s;
        p(ctx,[[xx,y-.98*s],[xx+.173*s,y-.98*s],[xx+.197*s,y-.37*s],[xx+.155*s,y],[xx-.013*s,y],[xx-.034*s,y-.37*s]],['#ba885c','#ad7955','#b07b55','#9d694e','#88604c'][k]);}
    for(const f of [.22,.72])line(ctx,[[x-.51*s,y-s*f],[x+.52*s,y-s*f]],'#694f4c',s*.083);
    oval(ctx,x,y-.98*s,s*.46,s*.17,'#cf9d68',0,'#91654b',s*.055);
    line(ctx,[[x-.38*s,y-.97*s],[x+s*.37,y-.94*s]],'#a5714c',s*.027);
}
function post(ctx,x,y,s,light=false){
    oval(ctx,x+s*.19,y+s*.08,s*.50,s*.13,'#573e4b55');
    p(ctx,[[x-s*.22,y-s*1.32],[x+s*.22,y-s*1.35],[x+s*.21,y],[x-s*.20,y+s*.05]],'#98684c');
    p(ctx,[[x-s*.22,y-s*1.32],[x-s*.05,y-s*1.37],[x-s*.09,y+s*.01],[x-s*.20,y+s*.05]],'#d39b67');
    p(ctx,[[x+s*.05,y-s*1.34],[x+s*.21,y-s*1.36],[x+s*.21,y],[x+s*.07,y+s*.02]],'#735348');
    oval(ctx,x,y-s*1.35,s*.29,s*.095,'#dbad74');
    line(ctx,[[x-s*.235,y-s*.95],[x+s*.206,y-s*.97]],'#dfb477',s*.065);
    if(light){oval(ctx,x,y-s*1.32,s*.20,s*.115,'#ffd37a');}
}
function rope(ctx,x,y,x2,y2,sag=9,w=3){
    ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(L(x,x2,.3),y+sag,L(x,x2,.7),y2+sag,x2,y2);
    ctx.strokeStyle='#60463e';ctx.lineWidth=w+2;ctx.stroke();
    ctx.strokeStyle='#d5a66d';ctx.lineWidth=w;ctx.stroke();
    ctx.strokeStyle='#ebc18c';ctx.lineWidth=w*.44;ctx.stroke();
}
function roof(ctx,x,y,s,type='moss'){
    const col=type==='mist'?['#777181','#a08e9e','#645469','#beaea9']:['#70854f','#93a963','#55724a','#b4b56a'];
    oval(ctx,x+s*.14,y+s*.055,s*.89,s*.16,'rgba(40,43,36,.25)');
    for(let i=0;i<3;i++){
        const u=x+(i-1)*s*.60, h=(i===1?.77:.51)*s;
        p(ctx,[[u-s*.41,y],[u+s*.36,y],[u+s*.34,y-h],[u-s*.30,y-h]],i===1?'#ac8058':'#95705a');
        p(ctx,[[u+s*.16,y],[u+s*.36,y],[u+s*.34,y-h],[u+s*.14,y-h]],'#755e55');
    }
    const a=[[x-s*.88,y-s*.62],[x-s*.55,y-s*1.01],[x-s*.08,y-s*1.26],[x+s*.49,y-s*.98],[x+s*.91,y-s*.65],[x+s*.58,y-s*.51],[x-s*.58,y-s*.50]];
    p(ctx,a,col[0]);p(ctx,[a[0],a[1],a[2],[x-s*.24,y-s*.54]],col[1]);p(ctx,[a[2],a[3],a[4],[x+s*.08,y-s*.54]],col[2]);
    p(ctx,[a[2],[x+s*.20,y-s*.97],[x+s*.32,y-s*.74],[x+s*.08,y-s*.55],[x-s*.24,y-s*.54]],col[0]);
    line(ctx,[a[0],a[6],a[5],a[4]],col[3],s*.055);
    return a;
}
function createMorningMossArt(map){
    if(!map||map.schema!=='ripple.world-layout.v1'||map.id!=='morning-moss')throw TypeError('Expected frozen Morning Moss map');
    const {width:W,height:H,yScale:Y}=map.world;
    const rng=prng(20261209);
    /* Only references from the input are read; all generated objects and contour points live here. */
    const getPin=k=>map.pins[k].xy;
    const [xDock,yDock]=map.regions.dock.anchor;
    const [xGrove,yGrove]=map.regions.grove.anchor;
    const [xMist,yMist]=map.regions.mist.anchor;
    const [xCove,yCove]=map.regions.cove.anchor;
    const [xFalls,yFalls]=getPin('waterfall-front');
    const [xGate,yGate]=map.encounter.onlyGate.center;
    const [ax0,ay0,ax1,ay1]=map.encounter.zone;
    const boundary=makeField(map);
    const contours=tracing(boundary,W,H,7.5);
    if(contours.length<2)throw new Error('Ring outline must have exterior and lagoon contours');
    const grass=path(contours);
    const onArena=(x,y,m=0)=>x>=ax0-m&&x<=ax1+m&&y>=ay0-m&&y<=ay1+m;
    const scene=canvas(W,H),st=scene.getContext('2d',{alpha:false,willReadFrequently:true});
    const sampleWave=[],depthSprites=[];
    function tex(){
        const q=canvas(107,107),u=q.getContext('2d'),i=u.createImageData(q.width,q.height);
        const rand=prng(1938);
        for(let j=0;j<i.data.length;j+=4){
            const v=rand();
            i.data[j]=v>.51?250:21;i.data[j+1]=v>.51?228:29;i.data[j+2]=v>.51?185:40;
            i.data[j+3]=Math.round(7*rand()+21*Math.abs(v-.5)*(rand()>.42));
        }
        u.putImageData(i,0,0);return st.createPattern(q,'repeat');
    }
    const paper=tex();
    function paperDust(ctx,x=0,y=0,w=W,h=H,opacity=1){
        ctx.save();ctx.globalAlpha=opacity;ctx.fillStyle=paper;ctx.fillRect(x,y,w,h);ctx.restore();
    }
    const rgbSea=st.createLinearGradient(34,22,1300,1100);
    rgbSea.addColorStop(0,'#225d6e');rgbSea.addColorStop(.35,'#20747e');rgbSea.addColorStop(.67,'#327e86');rgbSea.addColorStop(1,'#0f586d');
    st.fillStyle=rgbSea;st.fillRect(0,0,W,H);
    for(let i=0;i<1850;i++){
        const x=rng()*W,y=rng()*H,r=2+rng()*16,h=.35+rng()*2;
        if(boundary(x,y)<22)continue;
        line(st,[[x-r,y],[x+r*.4,y-h*.6],[x+r,y]],pick(['#a2d7d010','#0f5c7277','#55afae29','#8fd2c32b'],rng),.6+rng());
        if(i<180)sampleWave.push([x,y,7+rng()*18,rng()*TAU]);
    }
    paperDust(st,0,0,W,H,.72);
    function fabricFace(ctx,loop,d=46,cl=cliffP,seed=432){
        const r=prng(seed+Math.round(loop[0][0]));
        const knots=resample(loop,19);
        const lower=knots.map(([x,y],i)=>[x+4*Math.sin(i*12.1),y+d*.85+d*.14*Math.sin(i*19.35)]);
        const middle=knots.map(([x,y],i)=>[x+d*.14*Math.sin(i*2),y+d*(.50+(r()-.5)*.20)]);
        for(let k=0;k<knots.length;k++){
            const j=(k+1)%knots.length,a=knots[k],b=knots[j],c=lower[j],e=lower[k],rr=middle[k],rr2=middle[j];
            p(ctx,[a,b,rr],pick(cl,r));p(ctx,[b,rr,rr2],pick(cl,r));
            p(ctx,[rr,rr2,e],pick(cl,r));p(ctx,[rr2,c,e],pick(cl,r));
            if(r()>.50){
                const mx=L(a[0],b[0],.42),my=L(a[1],b[1],.42);
                p(ctx,[[mx,my+3],[mx+3,my+oldSlope(d,r)],[mx+d*.19,my+d*.22]],pick(['#dbad9460','#6c546a74','#a3858f6a'],r));
            }
        }
    }
    function oldSlope(d,r){return d*(.42+r()*.35);}
    function coast(q,loops,sz,seed){
        /* broad shallow fringe and two foam tones; depth covers inward-facing strokes. */
        st.save();st.translate(0,sz*.60);
        for(const [w,col] of [[63,'#4e9b9d96'],[46,'#61aaa799'],[38,'#74b0ac85'],[20,'#c6e6cf'],[12,'#72beba']]){
            st.strokeStyle=col;st.lineWidth=w;st.lineCap='round';st.lineJoin='round';st.stroke(q);
        }
        st.restore();
        for(const a of loops)fabricFace(st,a,sz,cliffP,seed);
    }
    // Unreachable rocky islets sit behind the walk land. Keep a real water gap to every walk section.
    const stacks=[
      [642,659,150,86,43],[466,611,90,57,65],[775,702,93,56,54],[655,788,71,47,33],[744,535,93,47,47],
      [437,507,54,34,42],[510,761,94,51,55],[1342,697,92,45,58],[1375,775,61,43,39],[278,263,71,44,44],
      [372,205,55,33,48],[1105,102,86,50,46],[584,80,52,34,40],[128,488,44,23,33],[1042,154,37,25,28],
      [74,782,38,19,25],[1230,1021,61,44,39],[510,1127,64,32,34],[219,1103,49,26,35],
    ];
    const islandScenes=[];
    for(let i=0;i<stacks.length;i++){
        const [x,y,rx,ry,h]=stacks[i],r=prng(i*8987+499);
        const q=Array.from({length:15},(_,k)=>{const a=k*TAU/15;const d=.80+.23*r();return [x+Math.cos(a)*rx*d,y+Math.sin(a)*ry*d];});
        if(q.some(z=>boundary(...z)<30)||boundary(x,y+h)<22)continue;
        const f=path([q]);st.save();st.translate(0,h*.62);
        st.strokeStyle='#82c2bc';st.lineWidth=16;st.lineJoin='round';st.stroke(f);st.strokeStyle='#b9dfc9';st.lineWidth=7;st.stroke(f);st.restore();
        fabricFace(st,q,h,cliffP,i*1617);
        st.fillStyle=pick(topP,r);st.fill(f);
        st.strokeStyle='#b4b765';st.lineWidth=2.5;st.stroke(f);
        st.save();st.clip(f);
        for(let k=0;k<59;k++){
            const a=r()*TAU,m=Math.sqrt(r())*.95,mx=x+Math.cos(a)*rx*m,my=y+Math.sin(a)*ry*m;
            p(st,[[mx-11,my+2],[mx-4,my-3],[mx+8,my-4],[mx+14,my+1],[mx+6,my+3]],pick(topP,r));
        }
        st.restore();
        const num=Math.floor((rx+ry)/49);
        for(let k=0;k<num;k++){const a=r()*TAU,m=r()*.63;const xx=x+Math.cos(a)*rx*m,yy=y+Math.sin(a)*ry*m;
            if(k%2){fern(st,xx,yy,16+r()*36,2010+k+7*i);}
            else if(i%3===0)mossCypress(st,xx,yy,34+r()*27,i*41+16*k);
            else pebble(st,xx,yy,13+r()*12,9+r()*24,r,true);
        }
        islandScenes.push([x,y,rx,ry]);
    }
    coast(grass,contours,44,492);
    const gg=st.createLinearGradient(110,122,1360,917);
    gg.addColorStop(0,'#849c60');gg.addColorStop(.43,'#91a562');gg.addColorStop(.76,'#a4af63');gg.addColorStop(1,'#839d4f');
    st.fillStyle=gg;st.fill(grass,'evenodd');
    st.save();st.clip(grass,'evenodd');
    clipTone(st,xDock-20,yDock+42,190,176,'#d0ac69',.88);
    clipTone(st,xGrove-42,yGrove-30,213,217,'#aec973',.83);
    clipTone(st,xMist-20,yMist+16,252,184,'#b0a5a7',.88);
    clipTone(st,xCove-10,yCove,162,130,'#7cb2a0',.8);
    clipTone(st,669,817,660,477,'#b3bc65',.30);
    // Ocean-adjacent edge in two layered torn-paper shades. Stroke is clipped to walk top.
    for(const [c,width] of [['#617948',24],['#a5ae65',11],['#c4bf78',5]]){
        st.strokeStyle=c;st.lineWidth=width;st.lineJoin='round';st.stroke(grass);
    }
    const tints=['#78945c37','#627f4b4f','#c1bf623a','#c9c77a63','#58784733','#99af5945','#d4c77a46','#c4b87363'];
    for(let i=0;i<3420;i++){
        const x=rng()*W,y=rng()*H;if(boundary(x,y)>-3||onArena(x,y,4))continue;
        const z=3+rng()*17,w=(rng()+.4)*z,h=(.38+rng()*.40)*z;
        p(st,[[x-w,y+h*.2],[x-w*.54,y-h*.40],[x+w*.17,y-h*.72],[x+w,y-h*.12],[x+w*.30,y+h*.64],[x-w*.16,y+h*.58]],pick(tints,rng));
    }
    // Shallow ledge around the lagoon uses a moss band and stacked crystal shingle.
    st.clip(grass,'evenodd');
    const e=map.corridors;
    function track(q,w,color,dash=null){
        st.save();st.scale(1,Y);
        st.lineJoin='round';st.lineCap='round';st.setLineDash(dash||[]);line(st,q.map(v=>[v[0],v[1]/Y]),color,w);st.restore();
    }
    // Path centres match the data. Stroke widths are ornamental smaller-than-clearance ribbons.
    for(const c of e)track(c.points,(c.width*(c.type==='loop'?.64:.69)),'#798655a2');
    for(const c of e)track(c.points,c.width*(c.type==='loop'?.56:.62),c.type==='secret-spur'?'#c3b995':'#d3b475');
    for(const c of e)track(c.points,c.width*(c.type==='loop'?.51:.55),c.type==='secret-spur'?'#d6c8a4':'#e8cc91');
    for(const c of e)track(c.points,c.width*.49,c.type==='secret-spur'?'#e0d5b4':'#efd39a');
    for(const c of e){
        const ps=c.points;const width=c.width*.49;
        for(let j=1;j<ps.length;j++){
            const a=ps[j-1],b=ps[j],dx=b[0]-a[0],dy=(b[1]-a[1])/Y,h=len(dx,dy);
            const ux=dx/h,uy=dy/h;let r0=0;
            for(let m=2;m<h-1;m+=4+rng()*6){
                const d0=(rng()-.5)*width*.94,m0=m/h,xx=L(a[0],b[0],m0)-d0*uy,yy=L(a[1],b[1],m0)+d0*ux*Y;
                const a0=1+rng()*6;
                p(st,[[xx-a0,yy],[xx,yy-a0*.3],[xx+a0*.6,yy],[xx+a0*.1,yy+a0*.25]],pick(['#c3a16c63','#ae956443','#fcdfad90','#ffe6a880'],rng));
            }
            for(let m=19;m<h-15;m+=28+rng()*19){
                r0=(.27+rng()*.27)*width;
                const side=rng()<.5?1:-1,d=r0*side,rngB=3+rng()*9;
                const x=L(a[0],b[0],m/h)-d*uy,y=L(a[1],b[1],m/h)+d*ux*Y;
                if(rng()>.67)oval(st,x,y,rngB*.56,rngB*.22,'#f8e9ba',ux*uy,'#bfaa7b58',.6);
                else grassBlade(st,x,y,rngB*.66,rng);
            }
        }
    }
    st.restore();
    function markDepth(x,y,w,h,fn,label){
        depthSprites.push({y,box:[x-w,y-h,x+w,y+Math.max(32,h*.29)],draw:fn,id:label});
    }
    // Actual walk edge is not presented as dense foliage. Samples are confined to the walk rim
    // or clearly offshore. Never populate arena centre, paths, pins or encounter geometry.
    const pins=Object.values(map.pins).map(x=>x.xy);
    let planted=0;
    for(let i=0;i<3900&&planted<132;i++){
        const x=rng()*W,y=rng()*H,gap=boundary(x,y);
        if(gap>-9||gap<-30||onArena(x,y,11)||len(x-xFalls,y-yFalls)<72||
            pins.some(a=>len(a[0]-x,a[1]-y)<24))continue;
        const size=8+rng()*29,seed=Math.floor(rng()*1e8);planted++;
        if(i%9===0&&size>20){
            markDepth(x,y,size,Math.ceil(size*1.78),ctx=>mossCypress(ctx,x,y,size,seed),'rim-cypress-'+i);
        }else if(i%3===0&&size>17){
            markDepth(x,y,size*1.25,size*1.2,ctx=>fern(ctx,x,y,size,seed),'rim-fern-'+i);
        }else if(i%4===0){
            pebble(st,x,y,size*.46,size*.41,rng,true);
        }else{
            grassBlade(st,x,y,size*.56,rng);
            if(i%3!==0)blossom(st,x+size*.3,y-size*.1,size*.18+2,rng);
        }
    }
    // Coastal debris beyond the path are not stepping stones. No alternate connection is implied.
    let loose=0;
    for(let i=0;i<1100&&loose<55;i++){
        const x=30+rng()*(W-60),y=40+rng()*(H-80),gap=boundary(x,y);
        if(gap<29||gap>61||islandScenes.some(([a,b,r])=>len(a-x,b-y)<r*.76))continue;
        loose++;
        const t=5+rng()*13;
        oval(st,x,y+t*.32,t*1.0,t*.35,'#77b4ab');
        pebble(st,x,y,t,6+rng()*16,rng,false);
    }
    // Harbor signature — brass-wrapped mooring poles, engraved plank terrace and weathered net shed.
    function deck(ctx,x,y,ww,hh,theta,tag,posts=true){
        const r=prng(tag),n=Math.ceil(ww/13);
        ctx.save();ctx.translate(x,y);ctx.rotate(theta);
        p(ctx,[[-ww*.50,-hh*.48],[ww*.50,-hh*.48],[ww*.50,hh*.54],[-ww*.50,hh*.54]],'#a87952','#795647',1.4);
        for(let k=0;k<n;k++){
            const a=-ww*.50+k*ww/n,b=a+ww/n-1.6, dx=(r()-.5)*4;
            p(ctx,[[a,-hh*.49],[b,-hh*.49+dx],[b,hh*.47+dx],[a,hh*.48]],pick(['#bc8b61','#c59768','#d0a172','#ca9867','#dfad78','#cba06f'],r));
            line(ctx,[[a+.97,-hh*.44],[a+.65,hh*.46]],'#e6b985',1.25);
            for(let j=0;j<2;j++){
                const yy=hh*(j===0?-.425:.37);
                oval(ctx,a+4,yy,1.5,1.05,pick(['#7c6756','#8e7357','#744f43'],r));
            }
            if(k%3===0){line(ctx,[[a+4,-hh*.19],[a+5,-hh*.08],[a+4,hh*.12]],'#986b4f61',.82);}
        }
        line(ctx,[[-ww*.50,hh*.54],[ww*.50,hh*.54]],'#6b5149',2);
        ctx.restore();
        function world(ax,ay){const d=Math.cos(theta),e=Math.sin(theta);return [x+ax*d-ay*e,y+ax*e+ay*d];}
        if(posts){
            for(const side of [-1,1]){
                const pts=[];
                for(let k=0;k<4;k++){const xx=L(-ww*.47,ww*.46,k/3), yy=hh*.50*side, [a,b]=world(xx,yy);pts.push([a,b]);markDepth(a,b,22,33,ctx=>post(ctx,a,b,12,k===3),'harbor-mooring');}
                for(let k=1;k<pts.length;k++){
                    const [a,b]=pts[k-1],[c,d]=pts[k];const aa=(a+c)/2,bb=Math.max(b,d);
                    markDepth(aa,bb,len(a-c,b-d)*.68,22,ctx=>rope(ctx,a,b-10,c,d-10,11,2.5),'railing-rope');
                }
            }
        }
    }
    st.save();st.clip(grass,'evenodd');
    deck(st,xDock-38,yDock+44,143,79,.023,3304,false);
    deck(st,xDock+25,yDock+31,106,52,-.13,645,false);
    // Chalk fish carving on the mooring surface.
    const fy=yDock+72,fx=xDock-38;
    oval(st,fx,fy,17,5.7,'#8e685e8b',-.18);
    p(st,[[fx-11,fy],[fx-24,fy-5],[fx-19,fy+7]],'#8b686182');
    oval(st,fx+9,fy-1.6,1.4,1.05,'#e8bf8b',.13);
    st.restore();
    for(const k of [[xDock-91,yDock+33],[xDock-87,yDock+80],[xDock-12,yDock+82],[xDock+38,yDock+72],[xDock+81,yDock+60]]){
        markDepth(k[0],k[1],21,30,ctx=>post(ctx,k[0],k[1],13,true),'dock-mooring');
    }
    [[xDock-87,yDock+80,xDock-12,yDock+82],[xDock-12,yDock+82,xDock+38,yDock+72],[xDock+38,yDock+72,xDock+81,yDock+60]].forEach(([x,y,a,b])=>{
        markDepth((x+a)/2,Math.max(y,b),Math.abs(x-a)*.67,27,ctx=>rope(ctx,x,y-11,a,b-11,9,2.4),'dock-boat-rope');
    });
    // The sail and NPC body remain runtime objects at their original pins.
    markDepth(xDock-51,yDock-37,75,113,(ctx,t)=>{
        const x=xDock-51,y=yDock-37,s=48;
        roof(ctx,x,y,s);
        barrel(ctx,x-57,y+10,26);barrel(ctx,x+45,y+1,20);
        const dx=9*Math.sin(t*1.8);
        p(ctx,[[x-29,y-52],[x+10,y-49],[x+8+dx*.3,y-19],[x-10,y-23],[x-28,y-18]],'#bb7763','#a45b50',1.12);
        line(ctx,[[x-23,y-47],[x-27,y-24],[x-10,y-28],[x+2,y-23]],'#e7b894',1.2);
        oval(ctx,x-10+dx*.14,y-37,7,4,'#e4b183',.2);
    },'dock-weather-shed');
    markDepth(xDock+70,yDock+36,32,53,ctx=>{
        barrel(ctx,xDock+66,yDock+39,24);
        barrel(ctx,xDock+81,yDock+34,18);
    },'dock-barrels');
    // Whole loop deck crosses the same existing capsule, not a stair/teleport.
    const bottom=map.corridors.find(s=>s.id==='dock-grove');
    if(bottom){
        const a=bottom.points[1],b=bottom.points[2],theta=Math.atan2(b[1]-a[1],b[0]-a[0]);
        const xx=L(a[0],b[0],.63),yy=L(a[1],b[1],.63);
        st.save();st.clip(grass,'evenodd');deck(st,xx,yy,92,57,theta,1557,true);st.restore();
    }
    // Grove signature — oversized compass fern engravings surrounded by alternating tall cypresses.
    function ring(ctx,x,y,rad,palette,seed){
        const r=prng(seed);
        for(let j=0;j<26;j++){
            const a=(j+.04)*TAU/26,b=(j+.88)*TAU/26;
            const v=(w,d)=>[x+Math.cos(w)*d,y+Math.sin(w)*d*Y];
            const k=rad+r()*4,s=k-11-r()*4;
            p(ctx,[v(a,k),v(b,k),v(b,s),v(a,s)],pick(palette,r));
            if(j%3===0)line(ctx,[v(a,k-1),v(b,k-1)],'#f0df981a',1.8);
        }
    }
    const compass=[xGrove+28,yGrove-1];
    oval(st,compass[0],compass[1],99,65,'#7c934d26');
    ring(st,...compass,78,['#bbc17f','#99ac73','#b3b57a','#a0ac6b','#c6c985'],961);
    ring(st,...compass,58,['#c3be82','#bdba76','#b1b56f','#a7b17d','#c0c786'],305);
    for(let j=0;j<6;j++){
        const a=j*TAU/6+.57;
        const loc=[compass[0]+Math.cos(a)*13,compass[1]+Math.sin(a)*9];
        paperLeaf(st,...loc,a,23,4.7,'#d0cc8e','#99a568');
    }
    [[xGrove-102,yGrove-37,48],[xGrove-61,yGrove-81,58],[xGrove-108,yGrove+43,43],[xGrove+82,yGrove+59,41],
     [xGrove+103,yGrove-40,52],[xGrove+45,yGrove-91,44]].forEach(([x,y,s],i)=>markDepth(x,y,s*1.15,s*1.88,(ctx,t)=>mossCypress(ctx,x,y,s,7712+17*i),'grove-compass-cypress'));
    [0,1,2,3,4].forEach(j=>{
        const a=j*TAU/5;
        const x=compass[0]+Math.cos(a)*101,y=compass[1]+Math.sin(a)*69,s=14+j*1.7;
        if(boundary(x,y)<-22&&pins.every(k=>len(k[0]-x,k[1]-y)>22))markDepth(x,y,s+8,s*1.08,ctx=>pebble(ctx,x,y,s,s*.4,prng(1881+j*86)),'grove-moss-mark');
    });
    // Paper Mist signature — amethyst stepping inlays and torn-paper lintel along the curve.
    for(let i=0;i<11;i++){
        const a=TAU*i/11+.18,x=xMist+67*Math.cos(a),y=yMist+52*Math.sin(a);
        const s=7+(i%3)*2;
        p(st,[[x-s,y],[x,y-s*.53],[x+s,y],[x,y+s*.51]],['#a094a2','#c4adb4','#b5a1ac'][i%3],'#dcccba',.8);
    }
    function stonePillar(ctx,x,y,w,h,pale=false){
        oval(ctx,x+4,y+4,w*.71,w*.24,'#56475766');
        const n=Math.round(h/14);const col=pale?['#957b88','#b89ca7','#c9aba9']:['#766780','#9f8397','#b39ba4'];
        for(let j=0;j<n;j++){
            const y1=y-j*h/n,y0=y-(j+1)*h/n;
            p(ctx,[[x-w*.49,y1],[x+w*.43,y1+3],[x+w*.47,y0+2],[x-w*.48,y0]],col[(j+1)%3],'#6a566750',.8);
            p(ctx,[[x+w*.12,y1+4],[x+w*.43,y1+3],[x+w*.47,y0+2],[x+w*.12,y0]],col[0]);
            line(ctx,[[x-w*.46,y0+1],[x+w*.27,y0+3]],'#dfbebc5c',.85);
        }
        p(ctx,[[x-w*.47,y-h],[x-w*.3,y-h-5],[x+w*.59,y-h-5],[x+w*.47,y-h+2],[x+w*.16,y-h+5]],col[2]);
    }
    const archX=xMist-107,archY=yMist+21;
    markDepth(archX,archY,72,113,(ctx,t)=>{
        const x=archX,y=archY;
        stonePillar(ctx,x-42,y+3,25,67);stonePillar(ctx,x+45,y+5,24,66);
        const aa=[[x-58,y-61],[x-43,y-74],[x-13,y-82],[x+31,y-76],[x+57,y-63],[x+55,y-51],[x+23,y-65],[x-19,y-71],[x-48,y-56]];
        p(ctx,aa,'#9a8198','#726178',2.1);
        line(ctx,aa.slice(0,5),'#cab4b1',1.5);
        for(let k=0;k<6;k++){
            const xx=x+(k-2.5)*12,yy=y-69+Math.abs(k-2.5)*2.3;
            const b=Math.sin(t*2.45+k*.56)*3.7;
            p(ctx,[[xx-3,yy],[xx+4,yy+.2],[xx+4+b,yy+13+(k%3)*3],[xx-1+b,yy+15+(k%3)*3],[xx-4+b,yy+12+(k%3)*3]],k%2?'#f0ddbb':'#d7c5b4');
        }
    },'mist-paper-arch');
    // Cove shore wall and cave depth. Entrance is the original spur, not a decor teleport.
    const caveC=[xCove-3,yCove-26];
    st.save();st.clip(grass,'evenodd');
    oval(st,xCove,yCove,53,37,'#88b19a');
    oval(st,caveC[0],caveC[1]+14,42,30,'#534e6f',.04,'#858597',3);
    oval(st,caveC[0],caveC[1]+15,32,22,'#44495e',.06);
    clipTone(st,xCove,yCove-6,58,51,'#a4dfb4',.46);
    // A pale line of shell stones on the dedicated climb. Each is flush, not a ledge blocker.
    for(let i=0;i<8;i++){
        const k=i/8,x=L(xFalls-3,xCove+6,k),y=L(yFalls-6,yCove+16,k);
        oval(st,x,y,8-(i%3),3.8,'#c0c2a8',.15,'#a5a394',.7);
    }
    st.restore();
    const caveRoof=[xCove-2,yCove-42];
    markDepth(caveRoof[0],caveRoof[1]+24,69,59,ctx=>{
        const [x,y]=caveRoof;
        // Concave underside is visibly a cave entry. Draw polygon around open aperture,
        // not a cap over the actual chest/interaction point.
        const floor=[[x-56,y+25],[x-53,y-8],[x-40,y-22],[x-9,y-30],[x+30,y-25],[x+58,y-12],[x+62,y+28],
                     [x+44,y+31],[x+36,y+11],[x+23,y-2],[x+2,y-7],[x-23,y-4],[x-39,y+9],[x-42,y+31]];
        p(ctx,floor,'#665674','#6a5372',1.6);
        const rockTop=[[x-50,y-8],[x-38,y-26],[x-13,y-35],[x+13,y-33],[x+39,y-29],[x+57,y-12],[x+32,y-8],[x+2,y-14],[x-28,y-11]];
        p(ctx,rockTop,'#997585');
        p(ctx,[rockTop[0],rockTop[1],rockTop[2],rockTop[8]],'#bd928c');
        p(ctx,[rockTop[2],rockTop[3],rockTop[4],rockTop[7]],'#927283');
        p(ctx,[rockTop[4],rockTop[5],rockTop[6],rockTop[7]],'#755875');
        p(ctx,[[x-44,y+11],[x-40,y-5],[x-29,y-10],[x-17,y-11],[x-23,y],[x-33,y+8],[x-39,y+25]],'#a08689');
        p(ctx,[[x+24,y-11],[x+48,y-10],[x+53,y+4],[x+59,y+27],[x+47,y+28],[x+37,y+13]],'#8e697f');
        const r=prng(697412);
        for(let j=0;j<8;j++){
            const xx=L(x-38,x+37,j/7),yy=y-23-5*Math.sin(j*.47);
            p(ctx,[[xx-8,yy],[xx,yy-7],[xx+12,yy-2],[xx+4,yy+4]],pick(mossP,r));
        }
        fern(ctx,x-39,y-8,22,313421);
        fern(ctx,x+32,y-13,15,263402);
    },'cove-overhang');
    const rockG=prng(472206);
    markDepth(xCove-28,yCove-20,49,66,ctx=>pebble(ctx,xCove-28,yCove-20,27,32,prng(472),true),'cove-rock-west');
    markDepth(xCove+34,yCove-9,42,65,ctx=>pebble(ctx,xCove+34,yCove-9,26,41,prng(473),true),'cove-rock-east');
    for(let i=0;i<5;i++){
        const x=xCove-25+i*13,y=yCove+21+(i%2)*4;
        p(st,[[x-6,y],[x-4,y-11-rockG()*7],[x+4,y-18-rockG()*5],[x+7,y-3],[x+2,y+3]],i%2?'#a5d1c1':'#d3d099');
    }
    const wfx=xFalls+2,wfy=yFalls-1;
    function fallsDraw(ctx,t){
        const x=wfx,y=wfy;
        // Curtain in world-depth pass, above a back actor and below an actor in front.
        const tail=3*Math.sin(t*1.15);const fill=ctx.createLinearGradient(x-45,y-36,x+43,y+15);
        fill.addColorStop(0,'#83bdb4de');fill.addColorStop(.27,'#c3e9d4cf');fill.addColorStop(.68,'#74c7c9bd');fill.addColorStop(1,'#bce7dbc4');
        ctx.save();
        ctx.beginPath();ctx.moveTo(x-46,y-43);ctx.bezierCurveTo(x-30,y-51,x+12,y-55,x+42,y-45);
        ctx.bezierCurveTo(x+36,y-26,x+31,y-2,x+51+tail,y+18);
        ctx.quadraticCurveTo(x+18,y+29,x+1,y+24);ctx.quadraticCurveTo(x-25,y+27,x-52+tail,y+19);
        ctx.bezierCurveTo(x-38,y-9,x-44,y-27,x-46,y-43);ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.clip();
        for(let i=0;i<17;i++){
            const u=x-46+(i+.19)*5.6,w=1.1+(i%5)*.47, v=Math.sin(t*1.7+i*1.66)*3.6;
            p(ctx,[[u,y-51],[u+w,y-51],[u+w+v,y+10],[u+w+v+3,y+24],[u+v,y+18],[u+v-3,y+1]],
              ['#eefff083','#43a7aa57','#b2e4d38e','#f4f5dd96','#50a2b478'][i%5]);
        }
        for(let i=0;i<17;i++){
            const f=(t*(.65+(i%3)*.06)+i*.087)%1,xx=x+Math.sin(18.23*i)*41,yy=y-53+79*f;
            line(ctx,[[xx,yy],[xx+Math.sin(i+f)*1.8,yy+7+(i%7)]],i%3===0?'#eafff0b4':'#83c9cca0',.9+(i%4)*.34);
        }
        ctx.restore();
        for(let i=0;i<10;i++){
            const j=(t*(.55+.04*i)+i*.27)%1,x1=x+(i-4.4)*8.4+(i%2-1)*j*6;
            const scale=.65+j*.60;
            oval(ctx,x1,y+17+j*9,5.8*scale,2.6*scale,`rgba(223,247,221,${(.57*(1-j)).toFixed(3)})`);
        }
        line(ctx,[[x-45,y-43],[x-31,y-48],[x-12,y-47],[x+7,y-51],[x+40,y-44]],'#c5e9cdbd',2.25);
    }
    markDepth(wfx,wfy+4,61,70,fallsDraw,'cove-water-curtain');
    // Small outfall belongs to the scenic layer, not a water hazard or a new crossing.
    const spill=[xFalls-49,yFalls+14];
    st.save();
    for(let i=0;i<12;i++){
        const xx=spill[0]-i*3.65,yy=spill[1]+i*2.66;
        oval(st,xx,yy,28-i*.64,7+i*.47,i%3===0?'#80bcb7c0':'#83bbb05c',-.10);
    }
    st.restore();
    // Arena: open ochre sand means orange/red warning fill and timing arcs remain legible.
    st.save();st.clip(grass,'evenodd');
    const aGrad=st.createLinearGradient(ax0,ay0,ax1,ay1);
    aGrad.addColorStop(0,'#eed9ab');aGrad.addColorStop(.47,'#edd4a7');aGrad.addColorStop(1,'#dbb487');
    st.fillStyle=aGrad;st.fillRect(ax0,ay0,ax1-ax0,ay1-ay0);
    for(let j=0;j<458;j++){
        const x=L(ax0+2,ax1-2,rng()),y=L(ay0+2,ay1-2,rng()),r=1+rng()*4;
        p(st,[[x-r,y+r*.24],[x+r,y-r*.20],[x+r*.32,y+r*.43]],pick(['#a470580f','#ffedc479','#ad8d5f37','#ccad754e','#bd986b2e'],rng));
    }
    // Boundary accent only: no full wall across the one entrance.
    const arenaR=new Path2D();arenaR.rect(ax0,ay0,ax1-ax0,ay1-ay0);st.clip(arenaR);
    const mold=[[ax0,yGate+44],[ax0,ay1],[ax1,ay1],[ax1,ay0],[ax0,ay0],[ax0,yGate-44]];
    st.lineJoin='round';line(st,mold,'#876a7481',19);line(st,mold,'#af9c918a',10);line(st,mold,'#d7c39884',5);
    const shale=prng(28715);
    const arenaBanks=[
      [[ax0+9,ay0+9],[ax1-12,ay0+9],[0,1],25],
      [[ax0+7,ay1-8],[ax1-12,ay1-8],[0,-1],28],
      [[ax1-10,ay0+14],[ax1-10,ay1-8],[-1,0],26],
      [[ax0+7,ay0+11],[ax0+7,yGate-51],[1,0],23],
      [[ax0+7,yGate+55],[ax0+7,ay1-8],[1,0],22]];
    for(const [a,b,v,deep] of arenaBanks){
        const d=len(b[0]-a[0],b[1]-a[1]);
        for(let cur=0;cur<d;){
            const next=Math.min(d,cur+12+shale()*29),u=cur/d,w=next/d,xx=L(a[0],b[0],u),yy=L(a[1],b[1],u),x2=L(a[0],b[0],w),y2=L(a[1],b[1],w),
                  h=deep*(.30+shale()*.60),h2=deep*(.23+shale()*.53);
            const aa=[xx,yy],bb=[x2,y2],cc=[x2+v[0]*h2,y2+v[1]*h2],dd=[xx+v[0]*h,yy+v[1]*h];
            p(st,[aa,bb,cc,dd],pick(['#9a8783c4','#ad948aeb','#c1a38bcc','#ac8581c8','#b09992b7'],shale));
            p(st,[aa,bb,[L(cc[0],dd[0],.4),L(cc[1],dd[1],.4)]],pick(['#be9c8ca1','#d3b69ea4','#a8898a98','#c9aeb2a6'],shale));
            if (shale()>.33){
                const x=L(xx,x2,.42)+v[0]*3,y=L(yy,y2,.42)+v[1]*3;
                const z=4+shale()*10;const c=pick(mossP,shale);
                p(st,[[x-z,y-1],[x+z*.1,y-z*.42],[x+z*.73,y-1],[x+z*.98,y+z*.27],[x+.08*z,y+.4*z]],c);
            }
            cur=next+shale()*1.5;
        }
    }
    // Remnant purple-rock footings and narrow fern bed outward of the free fight centre.
    const apron=[
      [ax0+15,ay0+22,17,13],[ax0+35,ay0+12,20,11],[ax0+73,ay0+18,19,11],[ax0+130,ay0+14,17,10],
      [ax1-22,ay0+17,23,17],[ax1-9,ay0+49,21,16],[ax1-14,ay0+103,15,12],
      [ax1-16,ay1-9,22,19],[ax1-43,ay1-3,19,12],[ax1-96,ay1-10,13,8],[ax1-13,ay1-62,14,11],
      [ax0+19,ay1-12,16,11],[ax0+44,ay1-5,18,14],[ax0+61,ay1-12,15,12],[ax0+8,yGate+86,14,11]];
    for(const [i,[x,y,r,h]] of apron.entries()){
        markDepth(x,y,r+8,h+r*.47+5,ctx=>{
            pebble(ctx,x,y,r,h,prng(8819+i*93),true);
            if(i%3===0)fern(ctx,x+r*.53,y-h*.26,h*.87+12,7427+i*89);
        },'arena-slate-rim-'+i);
    }
    const mx=L(ax0,ax1,.49),my=L(ay0,ay1,.52);
    ring(st,mx,my,112,['#b795744a','#ad88716a','#cdad825a','#d5b5848d'],788);
    ring(st,mx,my,81,['#b99b7862','#ccb48b92','#e7cdaa7d','#dfbd9a3d'],377);
    ctxCrown(st,mx,my,42);
    function ctxCrown(ctx,x,y,r){
        p(ctx,[[x-r,y+13],[x-r*.87,y-16],[x-r*.54,y-4],[x-r*.10,y-26],
             [x+r*.29,y-4],[x+r*.84,y-17],[x+r,y+12]],'#c8a17963','#b998756f',1.1);
        line(ctx,[[x-r*.74,y+6],[x+r*.77,y+6]],'#f2deb084',3);
    }
    for(const z of map.encounter.terrain.pools){
        const [x,y]=z.xy,s=z.rx,a=z.ry;
        oval(st,x+1,y+2,s+2,a+2,'#9db39d',0,'#c7b994',2);
        oval(st,x,y,s-2,a-1,'#76adac',0,'#d8debb',1.5);
        oval(st,x-3,y-1,s*.82,a*.67,'#8dc1b6');
        line(st,[[x-s*.72,y-1],[x-s*.39,y-a*.29],[x+s*.19,y-a*.22]],'#d7e8c5',1.7);
    }
    for(const z of map.encounter.terrain.columns){
        const [x,y]=z.xy,r=z.radius;
        oval(st,x,y,r*1.36,r*.79,'#b5978a86',0,'#a0848480',1.3);
        oval(st,x,y,r*1.13,r*.63,'#cca99980',0,'#dec2aa',1);
    }
    st.restore();
    const [gt0,gt1]=map.encounter.onlyGate.segment;
    for(const [i,k] of [gt0,gt1].entries()){
        const x=k[0]+3,y=k[1]+(i===0?-9:11);
        markDepth(x,y,30,83,ctx=>{
            stonePillar(ctx,x,y,29,53,true);
            p(ctx,[[x-17,y-50],[x-15,y-58],[x,y-64],[x+16,y-57],[x+19,y-50]],'#bca58e');
            p(ctx,[[x-10,y-57],[x-2,y-62],[x+12,y-55],[x+6,y-53]],'#9da36b');
        },'arena-entrance-pier');
    }
    paperDust(st);
    // Fill small sea-only shimmer lanes. All dynamic paint budget scales with view, not world area.
    const stamps=sampleWave.filter(([x,y])=>!islandScenes.some(([a,b,r])=>len(a-x,b-y)<r*.85));
    // Pre-bake stable depth sprites individually; keep foot baselines intact for actor sorting.
    const animated=new Set(['dock-weather-shed','mist-paper-arch','cove-water-curtain']);
    const boxes=depthSprites.map(z=>{
        if(animated.has(z.id))return z;
        const [x,y,w,h]=z.box,l=Math.floor(x)-3,top=Math.floor(y)-3,
            tile=canvas(Math.ceil(w)-l+3,Math.ceil(h)-top+3),p=tile.getContext('2d',{willReadFrequently:true});
        p.translate(-l,-top);z.draw(p,0);
        return {...z,draw:ctx=>ctx.drawImage(tile,l,top)};
    });
    const usable=()=>scene;
    function normalize(view){
        if(!view)return {x:0,y:0,w:W,h:H};
        const x=view.x??view.left??0,y=view.y??view.top??0;
        const w=view.w??view.width??(view.right!=null?view.right-x:W),h=view.h??view.height??(view.bottom!=null?view.bottom-y:H);
        return {x,y,w,h};
    }
    function intersects(v,x,y,w,h,m=0){
        return x+w>=v.x-m&&x<=v.x+v.w+m&&y+h>=v.y-m&&y<=v.y+v.h+m;
    }
    function paintGround(ctx,view,_t=0){
        const {x,y,w,h}=normalize(view);
        const x0=clamp(Math.floor(x)-2,0,W),y0=clamp(Math.floor(y)-2,0,H),x1=clamp(Math.ceil(x+w)+2,0,W),y1=clamp(Math.ceil(y+h)+2,0,H);
        ctx.save();
        if(x<0||y<0||x+w>W||y+h>H){ctx.fillStyle='#1e6e7b';ctx.fillRect(x,y,w,h);}
        if(x0<x1&&y0<y1)ctx.drawImage(usable(),x0,y0,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);
        ctx.restore();
    }
    function paintWorld(ctx,view,t=0){
        const v=normalize(view);
        // Each strip moves +/− 8px in sea at least 22 units off the walk edge.
        ctx.save();ctx.lineCap='round';
        for(const [x,y,w,phase] of stamps){
            if(!intersects(v,x-w,y,w*2,3))continue;
            const a=phase+t*.83,xx=x+5*Math.sin(a),f=(1+Math.cos(a))*.5;
            ctx.globalAlpha=.14+.23*f;
            ctx.beginPath();ctx.moveTo(xx-w*.55,y);ctx.quadraticCurveTo(xx,y-1.9,xx+w*.74,y+.09);ctx.strokeStyle='#9adbd0';ctx.lineWidth=.8;ctx.stroke();
        }
        ctx.restore();
        for(const z of map.encounter.terrain.pools){
            const [x,y]=z.xy,s=z.rx;
            if(!intersects(v,x-s,y-z.ry,s*2,z.ry*2))continue;
            const f=.5+.5*Math.cos(t*1.7+x),xx=x+5*Math.sin(t*.81);
            ctx.save();ctx.globalAlpha=.12+.40*f;ctx.beginPath();ctx.moveTo(xx-s*.54,y);
            ctx.quadraticCurveTo(xx-s*.10,y-3,xx+s*.55,y-1);ctx.strokeStyle='#f4f9d9';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
        }
    }
    function getDepthSprites(view,t=0){
        const v=normalize(view),x1=v.x+v.w,y1=v.y+v.h,out=[];
        for(const z of boxes){const [x,y,w,h]=z.box;
            if(w>=v.x&&x<=x1&&h>=v.y&&y<=y1)out.push({y:z.y,id:z.id,draw:ctx=>z.draw(ctx,t)});}
        return out;
    }
    function paintAtmosphere(ctx,view,t=0){
        const v=normalize(view);
        // Drift overall <.17 alpha. No world-screen overlay over the fighting bounds.
        if(!intersects(v,xMist-153,yMist-130,306,251))return;
        ctx.save();
        const m=new Path2D();m.rect(v.x,v.y,v.w,v.h);m.rect(ax0-8,ay0-5,ax1-ax0+16,ay1-ay0+10);
        ctx.clip(m,'evenodd');
        for(let j=0;j<4;j++){
            const x=xMist-65+j*29+20*Math.sin(t*.18+j*.83),y=yMist+3+(j-2)*18+4*Math.sin(t*.4+j*.71);
            clipTone(ctx,x,y,91+j*4,16+j*3,j%2?'#e0e5d2':'#e9dfed',.06+.019*j);
        }
        ctx.restore();
    }
    const worldData=Object.freeze({world:{width:W,height:H},radialMetricY:Y,projection:'Direct world y; physical walk outline uses dy/yScale',coastLoops:contours.length,
        staticRaster:[W,H],depthRecords:depthSprites.length,unwalkableIslets:islandScenes.length,
        landmarkIds:['dock-weather-shed','grove-compass-cypress','mist-paper-arch','cove-water-curtain','arena-entrance-pier']});
    return {paintGround,paintWorld,getDepthSprites,paintAtmosphere,worldData,debugSignedDistance:boundary};
}
g.createMorningMossArt=createMorningMossArt;
})(globalThis);
