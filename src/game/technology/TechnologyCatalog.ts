import { ResourceCostBundle } from '../economy/EconomyTypes';
import {
  ManufacturingRecipe,
  SpaceshipStageSpec,
  TechCategory,
  TechDefinition,
  TechId,
} from './TechnologyTypes';

export const TECH_CATEGORIES: Array<{
  id: TechCategory;
  label: string;
  shortLabel: string;
  accent: string;
}> = [
  { id: 'material_science', label: 'A. Material Science', shortLabel: 'Materials', accent: '#f59e0b' },
  { id: 'energy', label: 'B. Energy', shortLabel: 'Energy', accent: '#38bdf8' },
  { id: 'engineering', label: 'C. Engineering', shortLabel: 'Engineering', accent: '#fb923c' },
  { id: 'propulsion', label: 'D. Propulsion', shortLabel: 'Propulsion', accent: '#f43f5e' },
  { id: 'space_science', label: 'E. Space Science', shortLabel: 'Space', accent: '#a78bfa' },
];

export const FACILITY_COSTS: Record<
  'build_science_centre' | 'expand_science_centre' | 'build_space_facility' | 'recruit_tech_staff',
  ResourceCostBundle
> = {
  build_science_centre: {
    gold: 55,
    resources: {
      wood: 14,
      stone: 14,
      building_materials: 6,
      iron_tools: 3,
    },
  },
  expand_science_centre: {
    gold: 75,
    resources: {
      stone: 14,
      building_materials: 8,
      advanced_alloys: 4,
      electrical_components: 2,
    },
  },
  build_space_facility: {
    gold: 110,
    resources: {
      stone: 18,
      building_materials: 10,
      advanced_alloys: 6,
      electrical_components: 4,
    },
  },
  recruit_tech_staff: {
    gold: 35,
    resources: {
      bread: 4,
      equipment: 2,
    },
  },
};

export const SPACE_FACILITY_REQUIRED_TECHS: TechId[] = [
  'advanced_alloys',
  'electrical_power_systems',
  'precision_manufacturing',
  'engine_fundamentals',
];

export const LAUNCH_REQUIRED_TECHS: TechId[] = [
  'heat_resistant_materials',
  'energy_management',
  'structural_engineering',
  'spacecraft_propulsion_systems',
  'orbital_mechanics',
  'navigation_systems',
  'life_support_fundamentals',
  'spacecraft_communication',
];

/**
 * Authoritative Technology Tree across 5 scientific domains (19 real technologies).
 * Each technology enforces prerequisites, Research Points, real warehouse resources,
 * and unlocks tangible manufacturing recipes, efficiency bonuses, or spacecraft systems.
 */
export const TECHNOLOGY_CATALOG: TechDefinition[] = [
  // --- A. MATERIAL SCIENCE ---
  {
    id: 'advanced_alloys',
    name: 'Advanced Alloys',
    category: 'material_science',
    tier: 1,
    prerequisites: [],
    requiredRP: 25,
    researchDurationSec: 12,
    resourceCost: { gold: 15, resources: { iron_ore: 6, wood: 4 } },
    description: 'High-purity alloy smelting combining forged iron with refined minerals.',
    unlockEffects: ['Unlocks Advanced Alloys manufacturing recipe'],
  },
  {
    id: 'stronger_structural_materials',
    name: 'Stronger Structural Materials',
    category: 'material_science',
    tier: 2,
    prerequisites: ['advanced_alloys'],
    requiredRP: 40,
    researchDurationSec: 15,
    resourceCost: { gold: 20, resources: { stone: 6, advanced_alloys: 2 } },
    description: 'Load-bearing steel trusses and reinforced load frames for tall structures.',
    unlockEffects: ['Unlocks Structural Parts manufacturing', 'Required for Spaceship Stage 2'],
  },
  {
    id: 'heat_resistant_materials',
    name: 'Heat-Resistant Materials',
    category: 'material_science',
    tier: 2,
    prerequisites: ['stronger_structural_materials'],
    requiredRP: 55,
    researchDurationSec: 18,
    resourceCost: { gold: 28, resources: { stone: 8, advanced_alloys: 4 } },
    description: 'Thermal ceramic cladding capable of surviving thruster exhaust and atmospheric ascent.',
    unlockEffects: ['Required for Spaceship Hull & Engine heat shielding'],
  },
  {
    id: 'composite_materials',
    name: 'Composite Materials',
    category: 'material_science',
    tier: 3,
    prerequisites: ['heat_resistant_materials'],
    requiredRP: 65,
    researchDurationSec: 20,
    resourceCost: { gold: 32, resources: { advanced_alloys: 4, structural_parts: 2 } },
    description: 'Ultra-lightweight high-tensile layered hull panels for orbital vehicles.',
    unlockEffects: ['Reduces spacecraft construction time by 15%', 'Required for Final Hull Assembly'],
  },

  // --- B. ENERGY ---
  {
    id: 'improved_energy_storage',
    name: 'Improved Energy Storage',
    category: 'energy',
    tier: 1,
    prerequisites: [],
    requiredRP: 25,
    researchDurationSec: 12,
    resourceCost: { gold: 15, resources: { iron_ore: 4, herbs: 4 } },
    description: 'Electrolyte storage cells holding steady electrical charge for instruments.',
    unlockEffects: ['Unlocks Energy Cells manufacturing recipe'],
  },
  {
    id: 'electrical_power_systems',
    name: 'Electrical Power Systems',
    category: 'energy',
    tier: 1,
    prerequisites: ['improved_energy_storage'],
    requiredRP: 35,
    researchDurationSec: 14,
    resourceCost: { gold: 20, resources: { iron_tools: 2, iron_ore: 4 } },
    description: 'Copper windings, insulated conduits, and regulated village lab grids.',
    unlockEffects: ['Unlocks Electrical Components manufacturing', '+15% Research Point output'],
  },
  {
    id: 'advanced_generators',
    name: 'Advanced Generators',
    category: 'energy',
    tier: 2,
    prerequisites: ['electrical_power_systems', 'advanced_alloys'],
    requiredRP: 50,
    researchDurationSec: 16,
    resourceCost: { gold: 28, resources: { electrical_components: 3, advanced_alloys: 2 } },
    description: 'High-output turbine dynamos powering heavy manufacturing and space bays.',
    unlockEffects: ['+20% Manufacturing speed', 'Required for Spacecraft Energy Systems'],
  },
  {
    id: 'energy_management',
    name: 'Energy Management',
    category: 'energy',
    tier: 3,
    prerequisites: ['advanced_generators'],
    requiredRP: 60,
    researchDurationSec: 18,
    resourceCost: { gold: 32, resources: { energy_cells: 3, electrical_components: 3 } },
    description: 'Automated power distribution balancing propulsion, avionics, and life support.',
    unlockEffects: ['Required for Spaceship Stage 5 & Launch Readiness'],
  },

  // --- C. ENGINEERING ---
  {
    id: 'precision_manufacturing',
    name: 'Precision Manufacturing',
    category: 'engineering',
    tier: 1,
    prerequisites: ['advanced_alloys'],
    requiredRP: 35,
    researchDurationSec: 14,
    resourceCost: { gold: 22, resources: { iron_tools: 3, building_materials: 4 } },
    description: 'Calibrated lathes, micrometers, and repeatable component jigs.',
    unlockEffects: ['Enables Space Research Facility planning', 'Unlocks high-precision part assembly'],
  },
  {
    id: 'advanced_machinery',
    name: 'Advanced Machinery',
    category: 'engineering',
    tier: 2,
    prerequisites: ['precision_manufacturing', 'electrical_power_systems'],
    requiredRP: 48,
    researchDurationSec: 16,
    resourceCost: { gold: 28, resources: { advanced_alloys: 3, electrical_components: 2 } },
    description: 'Motorized presses and assembly cranes for heavy aerospace components.',
    unlockEffects: ['+25% Manufacturing speed', 'Boosts Research Point generation'],
  },
  {
    id: 'structural_engineering',
    name: 'Structural Engineering',
    category: 'engineering',
    tier: 2,
    prerequisites: ['stronger_structural_materials', 'precision_manufacturing'],
    requiredRP: 55,
    researchDurationSec: 18,
    resourceCost: { gold: 30, resources: { building_materials: 6, structural_parts: 2 } },
    description: 'Stress-tested launch gantries, load pads, and multi-stage airframes.',
    unlockEffects: ['Required for Spaceship Stage 1–3 construction'],
  },
  {
    id: 'automated_production',
    name: 'Automated Production',
    category: 'engineering',
    tier: 3,
    prerequisites: ['advanced_machinery', 'energy_management'],
    requiredRP: 70,
    researchDurationSec: 20,
    resourceCost: { gold: 40, resources: { electrical_components: 4, energy_cells: 2 } },
    description: 'Synchronized assembly benches increasing advanced component batch yield.',
    unlockEffects: ['+1 bonus output unit on advanced manufacturing batches'],
  },

  // --- D. PROPULSION ---
  {
    id: 'engine_fundamentals',
    name: 'Engine Fundamentals',
    category: 'propulsion',
    tier: 1,
    prerequisites: ['advanced_alloys'],
    requiredRP: 35,
    researchDurationSec: 15,
    resourceCost: { gold: 22, resources: { iron_ore: 6, advanced_alloys: 2 } },
    description: 'High-pressure combustion chambers, exhaust nozzles, and thrust testing.',
    unlockEffects: ['Unlocks Engine Components manufacturing recipe'],
  },
  {
    id: 'advanced_propulsion_research',
    name: 'Advanced Propulsion Research',
    category: 'propulsion',
    tier: 2,
    prerequisites: ['engine_fundamentals', 'heat_resistant_materials'],
    requiredRP: 58,
    researchDurationSec: 18,
    resourceCost: { gold: 34, resources: { engine_components: 2, advanced_alloys: 3 } },
    description: 'High-impulse liquid-propellant turbopumps and regenerative nozzle cooling.',
    unlockEffects: ['Unlocks Spacecraft Propulsion Systems research'],
  },
  {
    id: 'spacecraft_propulsion_systems',
    name: 'Spacecraft Propulsion Systems',
    category: 'propulsion',
    tier: 3,
    prerequisites: ['advanced_propulsion_research', 'advanced_machinery'],
    requiredRP: 75,
    researchDurationSec: 22,
    resourceCost: { gold: 45, resources: { engine_components: 4, energy_cells: 2 } },
    description: 'Flight-rated orbital main engines with gimbaled thrust vector control.',
    unlockEffects: ['Required for Spaceship Stage 4 (Engine Installation) & Launch'],
    requiresSpaceFacility: true,
  },

  // --- E. SPACE SCIENCE ---
  {
    id: 'orbital_mechanics',
    name: 'Orbital Mechanics',
    category: 'space_science',
    tier: 2,
    prerequisites: ['precision_manufacturing'],
    requiredRP: 45,
    researchDurationSec: 16,
    resourceCost: { gold: 24, resources: { equipment: 3, electrical_components: 2 } },
    description: 'Trajectory mathematics for atmospheric escape and stable planetary orbit.',
    unlockEffects: ['Unlocks Navigation Equipment manufacturing', 'Required for Launch'],
    requiresSpaceFacility: true,
  },
  {
    id: 'navigation_systems',
    name: 'Navigation Systems',
    category: 'space_science',
    tier: 2,
    prerequisites: ['orbital_mechanics', 'electrical_power_systems'],
    requiredRP: 58,
    researchDurationSec: 18,
    resourceCost: { gold: 32, resources: { electrical_components: 3, navigation_equipment: 2 } },
    description: 'Gyroscopic attitude control and star-sensor flight guidance arrays.',
    unlockEffects: ['Required for Spaceship Stage 6 (Navigation & Comms)'],
    requiresSpaceFacility: true,
  },
  {
    id: 'life_support_fundamentals',
    name: 'Life-Support Fundamentals',
    category: 'space_science',
    tier: 2,
    prerequisites: ['improved_energy_storage', 'heat_resistant_materials'],
    requiredRP: 58,
    researchDurationSec: 18,
    resourceCost: { gold: 32, resources: { herbs: 6, energy_cells: 2, structural_parts: 2 } },
    description: 'Pressurized cabin air scrubbing, oxygen reserves, and thermal regulation.',
    unlockEffects: ['Required for Spaceship Stage 7 (Life-Support Installation)'],
    requiresSpaceFacility: true,
  },
  {
    id: 'spacecraft_communication',
    name: 'Spacecraft Communication',
    category: 'space_science',
    tier: 3,
    prerequisites: ['navigation_systems', 'energy_management'],
    requiredRP: 68,
    researchDurationSec: 20,
    resourceCost: { gold: 38, resources: { navigation_equipment: 3, electrical_components: 3 } },
    description: 'Long-range orbital telemetry dish linking spacecraft with Oakridge Mission Control.',
    unlockEffects: ['Required for Spaceship Stage 6 & Final Launch Inspection'],
    requiresSpaceFacility: true,
  },
];

export const TECH_BY_ID: Record<TechId, TechDefinition> = TECHNOLOGY_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<TechId, TechDefinition>
);

export const MANUFACTURING_RECIPES: ManufacturingRecipe[] = [
  {
    id: 'mfg_advanced_alloys',
    outputResourceId: 'advanced_alloys',
    outputName: 'Advanced Alloys',
    outputQuantity: 3,
    requiredTechIds: ['advanced_alloys'],
    inputs: { iron_ore: 4, wood: 2, stone: 2 },
    goldCost: 12,
    durationSec: 10,
    description: 'Smelt refined aerospace-grade alloys from iron ore, timber charcoal, and flux stone.',
  },
  {
    id: 'mfg_electrical_components',
    outputResourceId: 'electrical_components',
    outputName: 'Electrical Components',
    outputQuantity: 3,
    requiredTechIds: ['electrical_power_systems'],
    inputs: { iron_ore: 3, iron_tools: 1, equipment: 1 },
    goldCost: 14,
    durationSec: 11,
    description: 'Fabricate precision coils, wiring harnesses, switches, and instrumentation relays.',
  },
  {
    id: 'mfg_energy_cells',
    outputResourceId: 'energy_cells',
    outputName: 'Energy Cells',
    outputQuantity: 2,
    requiredTechIds: ['improved_energy_storage'],
    inputs: { iron_ore: 2, herbs: 3, equipment: 1 },
    goldCost: 16,
    durationSec: 12,
    description: 'Assemble sealed high-density power packs for labs and spacecraft avionics.',
  },
  {
    id: 'mfg_structural_parts',
    outputResourceId: 'structural_parts',
    outputName: 'Structural Parts',
    outputQuantity: 2,
    requiredTechIds: ['stronger_structural_materials'],
    inputs: { advanced_alloys: 2, building_materials: 3 },
    goldCost: 18,
    durationSec: 13,
    description: 'Mill reinforced hull bulkheads, composite ribs, and pressurized frame rings.',
  },
  {
    id: 'mfg_engine_components',
    outputResourceId: 'engine_components',
    outputName: 'Engine Components',
    outputQuantity: 2,
    requiredTechIds: ['engine_fundamentals'],
    inputs: { advanced_alloys: 3, iron_tools: 2 },
    goldCost: 22,
    durationSec: 14,
    description: 'Machine high-pressure combustion nozzles, injectors, and propellant manifolds.',
  },
  {
    id: 'mfg_navigation_equipment',
    outputResourceId: 'navigation_equipment',
    outputName: 'Navigation Equipment',
    outputQuantity: 2,
    requiredTechIds: ['orbital_mechanics'],
    requiresSpaceFacility: true,
    inputs: { electrical_components: 2, advanced_alloys: 2 },
    goldCost: 24,
    durationSec: 14,
    description: 'Calibrate star-tracking gyroscopes, orbital flight computers, and telemetry dishes.',
  },
];

export const RECIPE_BY_ID: Record<string, ManufacturingRecipe> = MANUFACTURING_RECIPES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<string, ManufacturingRecipe>
);

/**
 * Authoritative 8-Stage Physical Spaceship Construction Specification.
 * Each stage visibly constructs new modular 3D geometry on the Oakridge Launch Pad.
 */
export const SPACESHIP_STAGES: SpaceshipStageSpec[] = [
  {
    stage: 1,
    name: 'Stage 1 · Foundation & Launch Platform',
    shortLabel: 'Launch Platform',
    description: 'Pour reinforced octagonal blast pad, exhaust trenches, hold-down clamps, and service tower base.',
    requiredTechIds: ['structural_engineering'],
    cost: {
      gold: 40,
      resources: { stone: 14, building_materials: 8, advanced_alloys: 3 },
    },
    durationSec: 12,
    assignedRoles: ['builder', 'engineer'],
  },
  {
    stage: 2,
    name: 'Stage 2 · Main Structural Frame',
    shortLabel: 'Structural Frame',
    description: 'Erect vertical aerospace truss spine, internal load rings, and gantry assembly scaffolding.',
    requiredTechIds: ['stronger_structural_materials', 'structural_engineering'],
    cost: {
      gold: 48,
      resources: { structural_parts: 4, advanced_alloys: 4, building_materials: 4 },
    },
    durationSec: 13,
    assignedRoles: ['builder', 'engineer'],
  },
  {
    stage: 3,
    name: 'Stage 3 · Main Hull Assembly',
    shortLabel: 'Main Hull',
    description: 'Clad the frame with heat-shielded tapered fuselage plates, aerodynamic fins, and payload fairing.',
    requiredTechIds: ['heat_resistant_materials', 'composite_materials'],
    cost: {
      gold: 55,
      resources: { advanced_alloys: 6, structural_parts: 4 },
    },
    durationSec: 14,
    assignedRoles: ['engineer', 'technician'],
  },
  {
    stage: 4,
    name: 'Stage 4 · Engine Installation',
    shortLabel: 'Main Engines',
    description: 'Mount main thruster bells, turbopump manifolds, fuel feed lines, and gimbal actuators.',
    requiredTechIds: ['spacecraft_propulsion_systems'],
    cost: {
      gold: 65,
      resources: { engine_components: 5, advanced_alloys: 4 },
    },
    durationSec: 15,
    assignedRoles: ['engineer', 'technician', 'inventor'],
  },
  {
    stage: 5,
    name: 'Stage 5 · Energy & Electrical Systems',
    shortLabel: 'Power Grid',
    description: 'Install main power conduits, energy-cell banks, solar-reactor rings, and power distribution bus.',
    requiredTechIds: ['advanced_generators', 'energy_management'],
    cost: {
      gold: 58,
      resources: { electrical_components: 5, energy_cells: 4 },
    },
    durationSec: 13,
    assignedRoles: ['engineer', 'technician'],
  },
  {
    stage: 6,
    name: 'Stage 6 · Navigation & Communication',
    shortLabel: 'Avionics & Comms',
    description: 'Fit star-tracking nosecone sensor suite, flight computer bay, and orbital telemetry antenna.',
    requiredTechIds: ['navigation_systems', 'spacecraft_communication'],
    cost: {
      gold: 62,
      resources: { navigation_equipment: 4, electrical_components: 4 },
    },
    durationSec: 13,
    assignedRoles: ['scientist', 'engineer', 'inventor'],
  },
  {
    stage: 7,
    name: 'Stage 7 · Life-Support Installation',
    shortLabel: 'Life Support',
    description: 'Seal crew cabin pressure hull, oxygen tanks, thermal radiators, and atmospheric scrubbers.',
    requiredTechIds: ['life_support_fundamentals'],
    cost: {
      gold: 60,
      resources: { structural_parts: 3, energy_cells: 3, herbs: 6 },
    },
    durationSec: 13,
    assignedRoles: ['scientist', 'technician'],
  },
  {
    stage: 8,
    name: 'Stage 8 · Final Assembly & Inspection',
    shortLabel: 'Final Assembly',
    description: 'Remove construction scaffolding, calibrate flight telemetry, run full systems integration test.',
    requiredTechIds: LAUNCH_REQUIRED_TECHS,
    cost: {
      gold: 70,
      resources: {
        advanced_alloys: 3,
        electrical_components: 3,
        energy_cells: 2,
        navigation_equipment: 2,
      },
    },
    durationSec: 14,
    assignedRoles: ['scientist', 'researcher', 'engineer', 'inventor', 'technician'],
  },
];

export function getSpaceshipStageSpec(stage: number): SpaceshipStageSpec | null {
  return SPACESHIP_STAGES.find((s) => s.stage === stage) ?? null;
}
