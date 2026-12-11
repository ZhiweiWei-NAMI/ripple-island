const activationInputs = ['pointerdown','pointerup','touchend','click','keydown'] as const;

export function audioActivation(input: Readonly<{
 type:string; isTrusted:boolean; button?:number; pointerType?:string; repeat?:boolean;
}>, allowed: boolean): boolean {
 if (!input.isTrusted || !allowed) return false;
 switch (input.type) {
  case 'keydown': return !input.repeat;
  case 'pointerdown': return input.button === 0 && input.pointerType === 'mouse';
  case 'pointerup': return input.button === 0 && (input.pointerType === 'touch' || input.pointerType === 'pen');
  case 'click': return input.button === 0;
  case 'touchend': return true;
  default: return false;
 }
}

export function canWakeAudio(): boolean {
 return !document.hidden && (navigator.userActivation?.isActive ?? true);
}

export function onAudioActivation(wake: () => void): () => void {
 const receive = (e:Event) => {
  if (audioActivation(e,canWakeAudio())) wake();
 };
 // Touch/pen grant activation on release. Do not cancel input, set focus, or
 // let synthetic events turn this page's first interaction into an autoplay.
 for(const type of activationInputs) window.addEventListener(type,receive,{capture:true,passive:true});
 return () => {for(const type of activationInputs) window.removeEventListener(type,receive,true);};
}
