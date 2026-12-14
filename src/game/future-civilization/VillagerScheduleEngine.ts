import { CharacterAnimState } from '../npc/CharacterRigBase';
import { VillageGuardPost } from '../world/regions/VillageMapData';
import { WeatherType } from '../world/weather/WeatherTypes';
import {
  ScheduleBlock,
  VillagerIdentityProfile,
  VillagerNeeds,
} from './VillageCivilizationTypes';

export interface ResolvedRoutineTarget {
  scheduleBlock: ScheduleBlock;
  stationId: string;
  activityLabel: string;
  animMode: CharacterAnimState;
  isResting: boolean;
  isSheltering: boolean;
}

/**
 * Ten distinct autonomous Oakridge Village citizens spanning all 6 core occupations.
 * Pure data definition shared between 3D villager simulation, local dialogue, and HUD inspector.
 */
export const OAKRIDGE_VILLAGER_PROFILES: VillagerIdentityProfile[] = [
  {
    id: 'villager_farmer_1',
    name: 'Bram',
    role: 'farmer',
    personality: 'Cheerful & tireless',
    bio: 'Tends Oakridge grain beds and hauls fresh harvest crates up to the marketplace.',
    homeStationId: 'farm_plot',
    workStationId: 'farm_plot',
    secondaryWorkStationId: 'marketplace_west',
    recreationStationId: 'town_square',
    socialBonds: [
      { targetId: 'villager_farmer_2', targetName: 'Tessa', relation: 'Field Partner', affinity: 86 },
      { targetId: 'villager_merchant_1', targetName: 'Oren', relation: 'Produce Buyer', affinity: 74 },
    ],
  },
  {
    id: 'villager_farmer_2',
    name: 'Tessa',
    role: 'farmer',
    personality: 'Resourceful & calm',
    bio: 'Grows root crops and culinary herbs along the sunlit southern garden terraces.',
    homeStationId: 'farm_plot',
    workStationId: 'farm_plot',
    secondaryWorkStationId: 'gathering_well',
    recreationStationId: 'town_square_east',
    socialBonds: [
      { targetId: 'villager_farmer_1', targetName: 'Bram', relation: 'Field Partner', affinity: 86 },
      { targetId: 'villager_merchant_2', targetName: 'Mira', relation: 'Herb Trade Friend', affinity: 78 },
    ],
  },
  {
    id: 'villager_merchant_1',
    name: 'Oren',
    role: 'merchant',
    personality: 'Shrewd & convivial',
    bio: 'Runs Oakridge spice and fruit stalls and tracks village supply ledgers with Town Hall.',
    homeStationId: 'marketplace_west',
    workStationId: 'marketplace_west',
    secondaryWorkStationId: 'town_hall_steps',
    recreationStationId: 'town_square',
    socialBonds: [
      { targetId: 'villager_merchant_2', targetName: 'Mira', relation: 'Market Co-Trader', affinity: 82 },
      { targetId: 'villager_farmer_1', targetName: 'Bram', relation: 'Harvest Supplier', affinity: 74 },
    ],
  },
  {
    id: 'villager_merchant_2',
    name: 'Mira',
    role: 'merchant',
    personality: 'Warm & observant',
    bio: 'Sells woven cloth, lantern oils, and honey pastries beside the glowing market awning.',
    homeStationId: 'marketplace_south',
    workStationId: 'marketplace_south',
    secondaryWorkStationId: 'town_square',
    recreationStationId: 'town_square_east',
    socialBonds: [
      { targetId: 'villager_merchant_1', targetName: 'Oren', relation: 'Market Co-Trader', affinity: 82 },
      { targetId: 'villager_citizen_1', targetName: 'Elara', relation: 'Evening Neighbor', affinity: 80 },
    ],
  },
  {
    id: 'villager_blacksmith_1',
    name: 'Doran',
    role: 'blacksmith',
    personality: 'Stoic & dependable',
    bio: 'Forges plowshares, hinges, and garrison spearheads at Ironhearth Blacksmith.',
    homeStationId: 'blacksmith_forge',
    workStationId: 'blacksmith_forge',
    secondaryWorkStationId: 'commander_post',
    recreationStationId: 'gathering_well',
    socialBonds: [
      { targetId: 'villager_guard_1', targetName: 'Guard Henrik', relation: 'Armory Ally', affinity: 79 },
      { targetId: 'villager_builder_1', targetName: 'Garrick', relation: 'Iron & Timber Craft', affinity: 83 },
    ],
  },
  {
    id: 'villager_guard_1',
    name: 'Guard Henrik',
    role: 'guard',
    personality: 'Steadfast & disciplined',
    bio: 'Veteran Oakridge watchman patrolling the South Forest Gate and central roads under Commander Lyra.',
    homeStationId: 'commander_post',
    workStationId: 'south_gate_watch',
    secondaryWorkStationId: 'commander_post',
    recreationStationId: 'town_square_east',
    socialBonds: [
      { targetId: 'villager_guard_2', targetName: 'Guard Freya', relation: 'Watch Partner', affinity: 88 },
      { targetId: 'villager_blacksmith_1', targetName: 'Doran', relation: 'Armory Ally', affinity: 79 },
    ],
  },
  {
    id: 'villager_guard_2',
    name: 'Guard Freya',
    role: 'guard',
    personality: 'Alert & quick-witted',
    bio: 'Northern perimeter watchwoman keeping an eye on the mountain passes and storm beacons.',
    homeStationId: 'commander_post',
    workStationId: 'north_gate_watch',
    secondaryWorkStationId: 'town_hall_steps',
    recreationStationId: 'commander_post',
    socialBonds: [
      { targetId: 'villager_guard_1', targetName: 'Guard Henrik', relation: 'Watch Partner', affinity: 88 },
      { targetId: 'villager_citizen_1', targetName: 'Elara', relation: 'Childhood Friend', affinity: 72 },
    ],
  },
  {
    id: 'villager_builder_1',
    name: 'Garrick',
    role: 'builder',
    personality: 'Methodical & proud',
    bio: 'Master timberwright responsible for cottage framing, masonry repairs, and market stalls.',
    homeStationId: 'builder_yard',
    workStationId: 'builder_yard',
    secondaryWorkStationId: 'town_hall_steps',
    recreationStationId: 'town_square_east',
    socialBonds: [
      { targetId: 'villager_blacksmith_1', targetName: 'Doran', relation: 'Iron & Timber Craft', affinity: 83 },
      { targetId: 'villager_citizen_2', targetName: 'Rowan', relation: 'Timber Helper', affinity: 77 },
    ],
  },
  {
    id: 'villager_citizen_1',
    name: 'Elara',
    role: 'villager',
    personality: 'Curious & lively',
    bio: 'Keeps track of village stories, helps at market stalls, and brings cheer to Town Square.',
    homeStationId: 'gathering_well',
    workStationId: 'town_square',
    secondaryWorkStationId: 'marketplace_south',
    recreationStationId: 'gathering_well',
    socialBonds: [
      { targetId: 'villager_citizen_2', targetName: 'Rowan', relation: 'Close Neighbor', affinity: 85 },
      { targetId: 'villager_merchant_2', targetName: 'Mira', relation: 'Evening Neighbor', affinity: 80 },
    ],
  },
  {
    id: 'villager_citizen_2',
    name: 'Rowan',
    role: 'villager',
    personality: 'Friendly & helpful',
    bio: 'Runs errands between the Timber Yard, Gathering Well, and Marketplace.',
    homeStationId: 'gathering_well',
    workStationId: 'gathering_well',
    secondaryWorkStationId: 'builder_yard',
    recreationStationId: 'town_square',
    socialBonds: [
      { targetId: 'villager_citizen_1', targetName: 'Elara', relation: 'Close Neighbor', affinity: 85 },
      { targetId: 'villager_builder_1', targetName: 'Garrick', relation: 'Timber Helper', affinity: 77 },
    ],
  },
];

/**
 * Phase 8 & 9 Scientific and Aerospace Specialists.
 * Activated in 3D Oakridge once the Science & Research Centre is built and staff are recruited.
 */
export const OAKRIDGE_TECH_STAFF_PROFILES: VillagerIdentityProfile[] = [
  {
    id: 'villager_scientist_1',
    name: 'Dr. Clara',
    role: 'scientist',
    personality: 'Curious, methodical & visionary',
    bio: 'Chief Scientist of Oakridge leading alloy, energy, and orbital studies at the Science Centre.',
    homeStationId: 'town_hall_steps',
    workStationId: 'science_centre',
    secondaryWorkStationId: 'space_facility',
    recreationStationId: 'town_square',
    socialBonds: [
      { targetId: 'villager_researcher_1', targetName: 'Marcus', relation: 'Lab Partner', affinity: 88 },
      { targetId: 'villager_engineer_1', targetName: 'Soren', relation: 'Spacecraft Co-Lead', affinity: 84 },
    ],
  },
  {
    id: 'villager_researcher_1',
    name: 'Marcus',
    role: 'researcher',
    personality: 'Analytical & thorough',
    bio: 'Materials researcher charting heat resistance, mineral purity, and orbital trajectories.',
    homeStationId: 'gathering_well',
    workStationId: 'science_centre',
    secondaryWorkStationId: 'warehouse',
    recreationStationId: 'town_square',
    socialBonds: [
      { targetId: 'villager_scientist_1', targetName: 'Dr. Clara', relation: 'Lab Partner', affinity: 88 },
      { targetId: 'villager_inventor_1', targetName: 'Lyssa', relation: 'Prototype Analyst', affinity: 80 },
    ],
  },
  {
    id: 'villager_engineer_1',
    name: 'Soren',
    role: 'engineer',
    personality: 'Precise & pragmatic',
    bio: 'Lead Aerospace Engineer overseeing structural trusses, gantry rigs, and spacecraft hull assembly.',
    homeStationId: 'builder_yard',
    workStationId: 'space_facility',
    secondaryWorkStationId: 'launch_pad',
    recreationStationId: 'gathering_well',
    socialBonds: [
      { targetId: 'villager_builder_1', targetName: 'Garrick', relation: 'Master Craft Allies', affinity: 86 },
      { targetId: 'villager_technician_1', targetName: 'Kael', relation: 'Assembly Crew', affinity: 85 },
    ],
  },
  {
    id: 'villager_inventor_1',
    name: 'Lyssa',
    role: 'inventor',
    personality: 'Energetic & inventive',
    bio: 'Propulsion and instrument inventor prototyping combustion nozzles, coils, and star-trackers.',
    homeStationId: 'town_square',
    workStationId: 'science_centre',
    secondaryWorkStationId: 'space_facility',
    recreationStationId: 'town_square',
    socialBonds: [
      { targetId: 'villager_blacksmith_1', targetName: 'Doran', relation: 'Alloy Forging Partner', affinity: 82 },
      { targetId: 'villager_scientist_1', targetName: 'Dr. Clara', relation: 'Research Colleague', affinity: 85 },
    ],
  },
  {
    id: 'villager_technician_1',
    name: 'Kael',
    role: 'technician',
    personality: 'Focused & dependable',
    bio: 'Systems technician wiring energy cells, telemetry relays, and life-support diagnostics.',
    homeStationId: 'gathering_well',
    workStationId: 'space_facility',
    secondaryWorkStationId: 'science_centre',
    recreationStationId: 'gathering_well',
    socialBonds: [
      { targetId: 'villager_engineer_1', targetName: 'Soren', relation: 'Assembly Crew', affinity: 85 },
      { targetId: 'villager_researcher_1', targetName: 'Marcus', relation: 'Lab Systems Support', affinity: 79 },
    ],
  },
];

export const ALL_OAKRIDGE_PROFILES: VillagerIdentityProfile[] = [
  ...OAKRIDGE_VILLAGER_PROFILES,
  ...OAKRIDGE_TECH_STAFF_PROFILES,
];

export function isTechStaffOccupation(role: VillagerIdentityProfile['role']): boolean {
  return (
    role === 'scientist' ||
    role === 'researcher' ||
    role === 'engineer' ||
    role === 'inventor' ||
    role === 'technician'
  );
}

export function resolveScheduleBlock(hoursInput: number): ScheduleBlock {
  const h = ((hoursInput % 24) + 24) % 24;
  if (h >= 6 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

export function formatScheduleBlockLabel(block: ScheduleBlock): string {
  switch (block) {
    case 'morning':
      return 'Morning Work';
    case 'afternoon':
      return 'Afternoon Trade & Craft';
    case 'evening':
      return 'Evening Gathering';
    case 'night':
      return 'Night Rest & Watch';
  }
}

function resolveGuardPatrolStation(
  npcId: string,
  guardPost: VillageGuardPost,
  subCycle: number
): { stationId: string; activityLabel: string } {
  const isHenrik = npcId === 'villager_guard_1';
  if (guardPost === 'north_gate') {
    const stations = isHenrik
      ? ['north_gate_watch', 'north_gate_east', 'town_hall_steps']
      : ['north_gate_east', 'north_gate_watch', 'commander_post'];
    return {
      stationId: stations[subCycle % stations.length],
      activityLabel: 'Guarding North Watch Gate',
    };
  }
  if (guardPost === 'south_gate') {
    const stations = isHenrik
      ? ['south_gate_watch', 'south_gate_east', 'town_square']
      : ['south_gate_east', 'south_gate_watch', 'commander_post'];
    return {
      stationId: stations[subCycle % stations.length],
      activityLabel: 'Guarding South Forest Gate',
    };
  }
  if (guardPost === 'town_square') {
    const stations = isHenrik
      ? ['town_square', 'town_hall_steps', 'marketplace_south']
      : ['town_square_east', 'commander_post', 'gathering_well'];
    return {
      stationId: stations[subCycle % stations.length],
      activityLabel: 'Patrolling Oakridge Town Square',
    };
  }
  if (guardPost === 'research_centre') {
    const stations = isHenrik
      ? ['science_centre', 'north_gate_watch', 'space_facility']
      : ['space_facility', 'science_centre', 'north_gate_east'];
    return {
      stationId: stations[subCycle % stations.length],
      activityLabel: 'Guarding Science & Research Centre',
    };
  }
  if (guardPost === 'launch_site') {
    const stations = isHenrik
      ? ['launch_security_post', 'launch_pad', 'space_facility']
      : ['launch_pad', 'launch_security_post', 'science_centre'];
    return {
      stationId: stations[subCycle % stations.length],
      activityLabel: 'Securing Spaceship Launch Perimeter',
    };
  }

  const defaultRoute = isHenrik
    ? ['south_gate_watch', 'town_square_east', 'commander_post']
    : ['north_gate_watch', 'town_hall_steps', 'commander_post'];
  return {
    stationId: defaultRoute[subCycle % defaultRoute.length],
    activityLabel: isHenrik ? 'Patrolling South Gate & Square' : 'Patrolling North Gate & Plaza',
  };
}

/**
 * Resolves the authentic live routine destination and activity for an autonomous Oakridge villager
 * based on occupation, world clock hour, weather, and Commander Lyra's active guard orders.
 */
export function resolveScheduledRoutine(
  profile: VillagerIdentityProfile,
  hours: number,
  weather: WeatherType,
  guardPost: VillageGuardPost,
  stormWatchActive: boolean,
  subCycle = 0
): ResolvedRoutineTarget {
  const block = resolveScheduleBlock(hours);
  const harshWeather = weather === 'thunderstorm' || weather === 'rain';

  // Guards stay on active watch day and night, especially during storms
  if (profile.role === 'guard') {
    const patrol = resolveGuardPatrolStation(profile.id, guardPost, subCycle);
    const label = stormWatchActive
      ? `Storm Watch · ${patrol.activityLabel}`
      : block === 'night'
        ? `Night Watch · ${patrol.activityLabel}`
        : patrol.activityLabel;
    return {
      scheduleBlock: block,
      stationId: patrol.stationId,
      activityLabel: label,
      animMode: subCycle % 2 === 0 ? 'idle' : 'command',
      isResting: false,
      isSheltering: false,
    };
  }

  // Night rest for civilian occupations (21:00 - 05:59)
  if (block === 'night') {
    return {
      scheduleBlock: block,
      stationId: profile.homeStationId,
      activityLabel: 'Resting for the night',
      animMode: 'idle',
      isResting: true,
      isSheltering: false,
    };
  }

  // Heavy rain / thunderstorm sheltering for civilians
  if (harshWeather) {
    const shelterStation =
      profile.role === 'merchant'
        ? profile.workStationId
        : profile.role === 'blacksmith'
          ? 'blacksmith_forge'
          : 'town_hall_steps';
    return {
      scheduleBlock: block,
      stationId: shelterStation,
      activityLabel:
        weather === 'thunderstorm' ? 'Sheltering from storm' : 'Taking cover from rain',
      animMode: 'idle',
      isResting: false,
      isSheltering: true,
    };
  }

  // Morning (06:00 - 11:59): Core occupational work
  if (block === 'morning') {
    switch (profile.role) {
      case 'farmer':
        return {
          scheduleBlock: block,
          stationId: subCycle % 3 === 2 ? profile.secondaryWorkStationId : profile.workStationId,
          activityLabel:
            subCycle % 3 === 2 ? 'Carrying morning harvest to market' : 'Tending village garden beds',
          animMode: subCycle % 3 === 2 ? 'talk' : 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'merchant':
        return {
          scheduleBlock: block,
          stationId: profile.workStationId,
          activityLabel: 'Opening marketplace stall',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'blacksmith':
        return {
          scheduleBlock: block,
          stationId: 'blacksmith_forge',
          activityLabel: 'Stoking forge & hammering tools',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'builder':
        return {
          scheduleBlock: block,
          stationId: subCycle % 2 === 0 ? 'builder_yard' : 'town_hall_steps',
          activityLabel:
            subCycle % 2 === 0 ? 'Shaping beams at Timber Yard' : 'Reviewing blueprints at Town Hall',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'scientist':
      case 'researcher':
      case 'inventor':
        return {
          scheduleBlock: block,
          stationId: 'science_centre',
          activityLabel:
            profile.role === 'scientist'
              ? 'Conducting morning laboratory research'
              : profile.role === 'researcher'
                ? 'Analyzing alloy & energy data logs'
                : 'Prototyping scientific apparatus',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'engineer':
      case 'technician':
        return {
          scheduleBlock: block,
          stationId: subCycle % 2 === 0 ? 'science_centre' : 'space_facility',
          activityLabel:
            profile.role === 'engineer'
              ? 'Drafting structural aerospace schematics'
              : 'Calibrating electrical lab instruments',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      default:
        return {
          scheduleBlock: block,
          stationId: subCycle % 2 === 0 ? 'marketplace_south' : 'gathering_well',
          activityLabel:
            subCycle % 2 === 0 ? 'Buying morning bread & fruit' : 'Drawing water at Gathering Well',
          animMode: 'talk',
          isResting: false,
          isSheltering: false,
        };
    }
  }

  // Afternoon (12:00 - 16:59): Peak craft, trade & delivery
  if (block === 'afternoon') {
    switch (profile.role) {
      case 'farmer':
        return {
          scheduleBlock: block,
          stationId: subCycle % 2 === 0 ? 'marketplace_west' : 'farm_plot',
          activityLabel:
            subCycle % 2 === 0 ? 'Delivering produce to merchants' : 'Watering afternoon crops',
          animMode: subCycle % 2 === 0 ? 'talk' : 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'merchant':
        return {
          scheduleBlock: block,
          stationId: subCycle % 3 === 2 ? 'town_square' : profile.workStationId,
          activityLabel:
            subCycle % 3 === 2 ? 'Negotiating trade in Town Square' : 'Trading goods at Marketplace',
          animMode: 'talk',
          isResting: false,
          isSheltering: false,
        };
      case 'blacksmith':
        return {
          scheduleBlock: block,
          stationId: subCycle % 3 === 2 ? 'commander_post' : 'blacksmith_forge',
          activityLabel:
            subCycle % 3 === 2 ? 'Inspecting garrison spear tips' : 'Forging iron fittings at anvil',
          animMode: subCycle % 3 === 2 ? 'talk' : 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'builder':
        return {
          scheduleBlock: block,
          stationId: subCycle % 2 === 0 ? 'builder_yard' : 'marketplace_south',
          activityLabel:
            subCycle % 2 === 0 ? 'Cutting timber rafters' : 'Maintaining market awning beams',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'scientist':
      case 'researcher':
      case 'inventor':
        return {
          scheduleBlock: block,
          stationId: subCycle % 3 === 2 ? 'space_facility' : 'science_centre',
          activityLabel:
            subCycle % 3 === 2
              ? 'Testing aerospace telemetry at Space Facility'
              : 'Running afternoon lab experiments',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      case 'engineer':
      case 'technician':
        return {
          scheduleBlock: block,
          stationId: subCycle % 3 === 2 ? 'launch_pad' : 'space_facility',
          activityLabel:
            subCycle % 3 === 2
              ? 'Inspecting northern launch pad foundations'
              : 'Fabricating precision aerospace components',
          animMode: 'work',
          isResting: false,
          isSheltering: false,
        };
      default:
        return {
          scheduleBlock: block,
          stationId: subCycle % 2 === 0 ? 'town_square' : profile.secondaryWorkStationId,
          activityLabel:
            subCycle % 2 === 0 ? 'Chatting in Town Square' : 'Helping neighbors with errands',
          animMode: 'talk',
          isResting: false,
          isSheltering: false,
        };
    }
  }

  // Evening (17:00 - 20:59): Socializing, market dusk bustle, evening lab shift
  switch (profile.role) {
    case 'merchant':
      return {
        scheduleBlock: block,
        stationId: subCycle % 2 === 0 ? profile.workStationId : profile.recreationStationId,
        activityLabel:
          subCycle % 2 === 0 ? 'Evening lantern trade at stall' : 'Unwinding in Town Square',
        animMode: 'talk',
        isResting: false,
        isSheltering: false,
      };
    case 'blacksmith':
      return {
        scheduleBlock: block,
        stationId: subCycle % 2 === 0 ? 'gathering_well' : 'town_square_east',
        activityLabel: 'Cooling off after forge shift',
        animMode: 'idle',
        isResting: false,
        isSheltering: false,
      };
    case 'scientist':
    case 'researcher':
    case 'engineer':
    case 'inventor':
    case 'technician':
      return {
        scheduleBlock: block,
        stationId: subCycle % 2 === 0 ? 'science_centre' : 'town_square',
        activityLabel:
          subCycle % 2 === 0
            ? 'Logging evening observatory & lab measurements'
            : 'Discussing breakthroughs in Town Square',
        animMode: subCycle % 2 === 0 ? 'work' : 'talk',
        isResting: false,
        isSheltering: false,
      };
    default:
      return {
        scheduleBlock: block,
        stationId: subCycle % 2 === 0 ? profile.recreationStationId : 'town_square',
        activityLabel: 'Socializing by evening lanterns',
        animMode: 'talk',
        isResting: false,
        isSheltering: false,
      };
  }
}

export function createInitialVillagerNeeds(seedIndex: number): VillagerNeeds {
  return {
    energy: Math.min(96, 74 + (seedIndex * 5) % 18),
    workSatisfaction: Math.min(92, 66 + (seedIndex * 7) % 20),
    social: Math.min(94, 68 + (seedIndex * 6) % 22),
  };
}

function clampNeed(v: number): number {
  return Math.max(8, Math.min(100, v));
}

/**
 * Evolves basic needs (energy, workSatisfaction, social) smoothly over simulation time.
 */
export function stepVillagerNeeds(
  needs: VillagerNeeds,
  mode: 'working' | 'socializing' | 'resting' | 'patrolling',
  dtSec: number
): VillagerNeeds {
  if (dtSec <= 0) return needs;
  const scale = dtSec / 12; // Gentle readable drift per 12 real seconds

  let { energy, workSatisfaction, social } = needs;
  if (mode === 'resting') {
    energy += 4.2 * scale;
    social -= 0.25 * scale;
  } else if (mode === 'working') {
    energy -= 1.15 * scale;
    workSatisfaction += 1.85 * scale;
    social -= 0.45 * scale;
  } else if (mode === 'socializing') {
    energy += 0.35 * scale;
    social += 2.6 * scale;
  } else {
    // patrolling
    energy -= 0.9 * scale;
    workSatisfaction += 1.3 * scale;
    social -= 0.35 * scale;
  }

  return {
    energy: clampNeed(energy),
    workSatisfaction: clampNeed(workSatisfaction),
    social: clampNeed(social),
  };
}
