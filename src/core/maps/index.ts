import { bedroom } from './bedroom';
import { camp } from './camp';
import { GameMap, MapId } from './kit';
import { living } from './living';
import { yard } from './yard';

export const MAPS: Record<MapId, GameMap> = { bedroom, living, yard, camp };
export const MAP_IDS = Object.keys(MAPS) as MapId[];
export type { GameMap, MapId, Look, Solid, TrapDef, Walk } from './kit';
