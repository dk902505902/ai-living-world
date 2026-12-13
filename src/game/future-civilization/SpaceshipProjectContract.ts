/**
 * FUTURE PHASE EXTENSION CONTRACT — Collaborative Spaceship Construction (Not Active in Phase 1)
 *
 * Models the long-term multi-NPC collaborative starship project where characters discover
 * advanced technology, plan designs, assign roles, gather materials, and launch into space.
 */

import { ResourceType } from './CivilizationContract';

export type SpaceshipPhase =
  | 'theoretical_discovery'
  | 'blueprint_design'
  | 'material_gathering'
  | 'component_fabrication'
  | 'final_assembly'
  | 'launch_ready'
  | 'space_exploration';

export interface SpaceshipComponentSpec {
  id: string;
  name: string;
  requiredMaterials: Partial<Record<ResourceType, number>>;
  leadNpcId: string | null;
  progress: number; // 0..1
}

export interface SpaceshipProjectState {
  projectId: string;
  vesselName: string;
  phase: SpaceshipPhase;
  components: SpaceshipComponentSpec[];
  participatingNpcIds: string[];
  designNotes: string[];
}
