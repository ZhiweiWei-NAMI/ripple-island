/** Optional registered art; never a global replacement. Another independently checked
 * actor pack can append only its own stable key through the same declaration. */
import {seaLanternPR19} from './seaLanternPR19';
import {actorCatalog} from './creatures';import {hopperPR1} from './hopperPR1';import {installLocalActorChoices} from './visualChoices';
installLocalActorChoices('moss-hopper','晨苔岛 · 苔跳怪','astra-original',[
 {id:'astra-original',label:'Astra（原版）',factory:actorCatalog['moss-hopper'],sourceRef:'assets/source/morning-moss/moss-hopper.blend',verified:'53ca67366be753d72040e2ff9e141f30092619571bd600bac2777abd1d9dc553 · live field E/J · Three r179'},
 {id:'gemini-pr1-afa5',label:'Gemini',factory:hopperPR1,sourceRef:'PR #1 @ afa5f6a2a03962c9a8e76f904b03c46fcae3c7e7',verified:'6703dbf19ba85ef927951fc88c0236cd187c2aae4b21bf09bda4a9c77d56b7ec · live field E/J · original deformed mesh parity · Three r179'},
]);

installLocalActorChoices('sea-lantern','风灯岛 · 巡海灯灵','gemini-pr19-8154',[
 {id:'gemini-pr19-8154',label:'Gemini（默认）',factory:seaLanternPR19,sourceRef:'A017 / PR #19 @ 815410ac8b6ac11bd16f1721f4ac9997cdb57d5d',verified:'A017 exact source · r179 WebGL2 binding, ground and authoritative timeline; independent running candidate'},
 {id:'astra-original',label:'Astra（原版）',factory:actorCatalog['sea-lantern'],sourceRef:'assets/source/maple-wind/sea-lantern.blend',verified:'Original 4-lantern guard · existing in-game foot and slam proof'},
]);
