import type {IslandId} from '../islands/contract.ts';

type CutPaper=[grass:string,edge:string,cut:string,accent:string];
type Daybook={paper:CutPaper;walk:string;court:string};
const daylight:Record<IslandId,Daybook>={
 'morning-moss':{paper:['#a0ba78','#718184','#d2c790','#549e91'],walk:'#c1ad8c',court:'#7a946f'},
 'moon-shell':{paper:['#efd0a0','#7898a3','#f1ddb3','#4c9fa9'],walk:'#ddbc8e',court:'#92aaa2'},
 'purple-bell':{paper:['#a88daa','#5c5777','#c8a6a8','#697995'],walk:'#b29aaa',court:'#6e6485'},
 'red-maple':{paper:['#d9a47f','#926b64','#dfb291','#6da7a0'],walk:'#c09276',court:'#a58574'},
 'wind-lantern':{paper:['#d1d2a5','#728d90','#e3c58d','#70aba5'],walk:'#c3c29f',court:'#718b91'},
 'lighthouse-center':{paper:['#ead0a1','#8c9283','#ead2ac','#69a7b7'],walk:'#cfb897',court:'#859591'},
};
export function paperDaybook(id:IslandId){return daylight[id];}
// Darker than the adjacent lilac walk and bronzed chimes. Neither hazard nor cue inks use these swatches.
export const duskInlay={paper:'#6a617d',walk:'#796782'};
export const meadowLeaves=['#6e925f','#8eac71','#a7b982','#6e9980'];
export const emberLeaves=['#b95e4d','#d17654','#e19560','#c46b57'];
// Only scene illumination. Do not put these into toneMappingExposure, HUD,
 // the safety ink's material or the reflectivity/cadence of a water plane.
export const openDay={sky:'#cededb',mist:'#c3d3cf',fill:'#f7f7ed',bounce:'#a7b8b0',sun:'#fff1df',edge:'#c6dfeb',fillPower:1.54,keyPower:2.26,fogNear:25,fogFar:56};
export const amethystCourt={sky:'#c3c2cc',mist:'#b7b9c6',fill:'#f3edf8',bounce:'#a099b5',sun:'#fff0ea',edge:'#cad4ee',fillPower:1.50,keyPower:2.28,fogNear:24,fogFar:52};
