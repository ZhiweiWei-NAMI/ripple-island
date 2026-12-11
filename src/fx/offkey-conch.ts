/** A lip-started shell call: soft breath, a little flat on attack, wavering back up to pitch.
 * Generated offline once. No puzzle-bell sample, oscillator on input or external audio. */
export function offkeyConch(sampleRate:number){
 const n=Math.round(.58*sampleRate),a=new Float32Array(n);let phase=0,seed=1729,last=0;
 for(let i=0;i<n;i++){
  const t=i/sampleRate,u=t/.58;seed=(1664525*seed+1013904223)>>>0;const noise=(seed/2147483648-1);last+=.15*(noise-last);
  const rise=Math.min(1,t/.056),fall=Math.min(1,(.58-t)/.10);
  const f=257-26*Math.exp(-t/.072)+5.6*Math.sin(2*Math.PI*5*t)+12*Math.max(0,(u-.59)/.41);phase+=2*Math.PI*f/sampleRate;
  a[i]=rise*rise*fall*fall*(.24*Math.sin(phase)+.09*Math.sin(2*phase+.14)+.045*Math.sin(3*phase)+.036*last);
 }
 return {channels:[a],sampleRate};
}
