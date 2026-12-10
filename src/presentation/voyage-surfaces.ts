export type VoyageSurface = "pause" | "chart" | "postcard";
export type VoyageEdge = Readonly<{sheet:VoyageSurface;stage:"open"|"close"}>;
type Surface = VoyageSurface|"field"|"other";

export function voyageSurface(panel:string, page:string):Surface {
  return panel==="playing" ? "field" : panel!=="pause" ? "other" :
    page==="home" ? "pause" : page==="chart"||page==="postcard" ? page : "other";
}
export function voyageEdge(before:Surface,after:Surface):VoyageEdge|null {
  if(before===after || before==="other" || after==="other")return null;
  if(before==="field" || (before==="pause" && after!=="field"))return {sheet:after as VoyageSurface,stage:"open"};
  if(after==="field" || after==="pause")return {sheet:before,stage:"close"};
  return null;
}
