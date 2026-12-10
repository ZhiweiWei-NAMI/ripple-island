export type VoyageSurface = "pause" | "chart" | "postcard" | "pack";
export type VoyageEdge = Readonly<{sheet:VoyageSurface;stage:"open"|"close"}>;
type Surface = VoyageSurface|"field"|"other";

export function voyageSurface(panel:string, page:string):Surface {
  return panel==="playing" ? "field" : panel!=="pause" ? "other" :
    page==="home" ? "pause" : page==="gear" ? "pack" : page==="chart"||page==="postcard" ? page : "other";
}
export function voyageEdge(before:Surface,after:Surface):VoyageEdge|null {
  if(before===after || before==="other" || after==="other")return null;
  // PackInventory owns the committed mount/open cue. Only the actual closing
  // edge belongs here; clicking Back or B cannot also produce a pause cue.
  if(after==="pack")return null;
  if(before==="pack")return after==="field"||after==="pause" ? {sheet:"pack",stage:"close"} : null;
  if(before==="field" || (before==="pause" && after!=="field"))return {sheet:after as VoyageSurface,stage:"open"};
  if(after==="field" || after==="pause")return {sheet:before,stage:"close"};
  return null;
}
