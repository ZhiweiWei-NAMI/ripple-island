import type {NormalCutStyle} from "./contract.ts";
export type NormalCutStep=0|1|2;
const STYLE:readonly [NormalCutStyle,NormalCutStyle,NormalCutStyle]=["flat","rising","cleave"];
/** Read at ordinary attack commitment. This schedules no hit or skill. */
export const normalCutStyle=(step:NormalCutStep):NormalCutStyle=>STYLE[step];
/** Only after the first positive ordinary HP transaction of an attack. */
export const nextOrdinaryStep=(step:NormalCutStep):NormalCutStep=>step===2?0:step===1?2:1;
