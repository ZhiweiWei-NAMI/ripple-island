import type {AuthoredActor,AuthoredHero} from './assetAdapter';
/**
 * Content-PR join point. Only locally imported, already cleared source factories belong here.
 * Folder must stay empty of raw reference footage, image spritesheets and runtime URLs.
 * Entity IDs/events and the local physics controller do not change when a visual is replaced.
 */
export const approvedCast: readonly AuthoredActor[] = [];
export const approvedHero: AuthoredHero | undefined = undefined;
