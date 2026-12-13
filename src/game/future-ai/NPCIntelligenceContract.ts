/**
 * FUTURE PHASE EXTENSION CONTRACT — Individual NPC Intelligence (Not Active in Phase 1)
 *
 * Defines the identity, memory, social graph, daily routine, and decision structures
 * for autonomous AI-powered characters inhabiting future phases of AI Living World.
 */

export interface NPCIdentity {
  id: string;
  name: string;
  role: string;
  background: string;
  traits: string[];
  speechStyle: string;
}

export interface NPCMemoryEntry {
  id: string;
  timestampMs: number;
  importance: number; // 0..1
  summary: string;
  involvedEntityIds: string[];
  locationId: string;
}

export interface NPCRelationship {
  targetEntityId: string;
  trust: number; // -1..1
  affinity: number; // -1..1
  sharedHistorySummary: string;
}

export interface NPCRoutineSlot {
  startHour: number;
  endHour: number;
  activity: string;
  targetZoneId: string;
}

export interface NPCGoal {
  id: string;
  description: string;
  priority: number;
  status: 'active' | 'completed' | 'blocked';
}

export interface AutonomousNPCAgent {
  identity: NPCIdentity;
  position: { x: number; y: number; z: number };
  currentGoal: NPCGoal | null;
  memories: NPCMemoryEntry[];
  relationships: Record<string, NPCRelationship>;
  dailyRoutine: NPCRoutineSlot[];
}
