/**
 * FUTURE PHASE EXTENSION CONTRACT — Living Civilization & Simulation Validation (Not Active in Phase 1)
 *
 * All world mutations proposed by AI NPCs must pass deterministic simulation validation
 * before modifying the canonical world state.
 */

export type ResourceType =
  | 'stone'
  | 'timber'
  | 'iron_ore'
  | 'arcane_crystal'
  | 'refined_alloy'
  | 'energy_cell';

export interface SettlementStructure {
  id: string;
  kind: 'shelter' | 'workshop' | 'foundry' | 'observatory' | 'shipyard';
  position: { x: number; z: number };
  completionProgress: number; // 0..1
  assignedNpcIds: string[];
}

export interface TechnologyNode {
  id: string;
  name: string;
  prerequisites: string[];
  researchProgress: number; // 0..1
  unlocked: boolean;
}

export interface CivilizationState {
  era: 'dungeon_awakening' | 'settlement' | 'industrial' | 'orbital';
  resources: Record<ResourceType, number>;
  structures: SettlementStructure[];
  technologies: TechnologyNode[];
}

export interface ProposedWorldAction {
  actorId: string;
  actionType: 'gather' | 'construct' | 'research' | 'trade' | 'collaborate';
  payload: Record<string, unknown>;
}

export interface ValidationOutcome {
  accepted: boolean;
  reason?: string;
}

export interface WorldSimulationValidator {
  validateAction(
    action: ProposedWorldAction,
    state: Readonly<CivilizationState>
  ): ValidationOutcome;
}
