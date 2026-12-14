import { WeatherType } from '../world/weather/WeatherTypes';
import {
  ScheduleBlock,
  VillagerIdentityProfile,
  VillageTask,
} from './VillageCivilizationTypes';

export interface LocalNpcExchange {
  speakerALine: string;
  speakerBLine: string;
  topic: string;
}

/**
 * Zero-API-cost local context-aware dialogue generator for ordinary Oakridge villagers.
 * Keeps external AI providers strictly reserved for AETHER, Mayor Aldric, and Commander Lyra.
 */
export function generateNpcToNpcExchange(
  speakerA: VillagerIdentityProfile,
  speakerB: VillagerIdentityProfile,
  scheduleBlock: ScheduleBlock,
  weather: WeatherType,
  seed: number
): LocalNpcExchange {
  const roles = [speakerA.role, speakerB.role];
  const has = (r: VillagerIdentityProfile['role']) => roles.includes(r);
  const idx = Math.abs(Math.floor(seed));

  // Weather-aware banter takes priority during rain/storms/snow
  if (weather === 'thunderstorm' || weather === 'rain') {
    const rainLines: LocalNpcExchange[] = [
      {
        topic: 'Storm Weather',
        speakerALine: 'Keep the shutters tight—this rain is rolling fast over the rooftops.',
        speakerBLine: 'Aye, the cobblestones are slick. Glad the streetlamps are burning bright.',
      },
      {
        topic: 'Weather Shelter',
        speakerALine: 'The gardens will drink well tonight, though my cloak is soaked through!',
        speakerBLine: 'Step under the eaves a moment until the worst squall passes.',
      },
    ];
    return rainLines[idx % rainLines.length];
  }

  if (weather === 'snow') {
    return {
      topic: 'Winter Chill',
      speakerALine: 'Crisp snow on the eaves already—have you checked the hearth wood?',
      speakerBLine: 'Stacked high and dry. Oakridge looks peaceful beneath the winter frost.',
    };
  }

  // Merchant <-> Farmer trade exchange
  if (has('merchant') && has('farmer')) {
    const aIsFarmer = speakerA.role === 'farmer';
    const pairs = [
      {
        topic: 'Produce Trade',
        farmer: 'Brought three fresh crates of golden apples and sweet roots for your stall.',
        merchant: 'Prime harvest! I will set them under the front lantern right away.',
      },
      {
        topic: 'Grain Prices',
        farmer: 'Soil held plenty of dew this morning—expect another full grain delivery tomorrow.',
        merchant: 'Music to my ears. Mayor Aldric will be pleased our food stores stay full.',
      },
      {
        topic: 'Market Supply',
        farmer: 'Need extra herb bundles for the evening crowd?',
        merchant: 'Yes please! Travelers from the forest trail always ask for fresh herbs.',
      },
    ];
    const pick = pairs[idx % pairs.length];
    return {
      topic: pick.topic,
      speakerALine: aIsFarmer ? pick.farmer : pick.merchant,
      speakerBLine: aIsFarmer ? pick.merchant : pick.farmer,
    };
  }

  // Blacksmith <-> Guard equipment exchange
  if (has('blacksmith') && has('guard')) {
    const aIsSmith = speakerA.role === 'blacksmith';
    const pairs = [
      {
        topic: 'Garrison Gear',
        smith: 'Freshly honed spearheads are ready by the anvil whenever Lyra wants them.',
        guard: 'Much obliged, Doran. Our North Gate watch appreciates solid steel.',
      },
      {
        topic: 'Gate Hinges',
        smith: 'I oiled and braced the South Gate iron bands this morning—no creaks left.',
        guard: 'Good work. Makes night patrol quieter when listening toward the forest.',
      },
    ];
    const pick = pairs[idx % pairs.length];
    return {
      topic: pick.topic,
      speakerALine: aIsSmith ? pick.smith : pick.guard,
      speakerBLine: aIsSmith ? pick.guard : pick.smith,
    };
  }

  // Builder <-> Blacksmith or Villager construction exchange
  if (has('builder')) {
    const aIsBuilder = speakerA.role === 'builder';
    const pairs = [
      {
        topic: 'Village Construction',
        builder: 'Seasoned oak beams are cut and stacked—ready whenever the World Owner approves a cottage.',
        other: 'Oakridge is growing steadily! Fresh roofs always lift spirits around the square.',
      },
      {
        topic: 'Timber & Masonry',
        builder: 'Checking the stone quoins and rafters along the lane before dusk settles.',
        other: 'Your joinery holds up through every gale we get from the northern ridge.',
      },
    ];
    const pick = pairs[idx % pairs.length];
    return {
      topic: pick.topic,
      speakerALine: aIsBuilder ? pick.builder : pick.other,
      speakerBLine: aIsBuilder ? pick.other : pick.builder,
    };
  }

  // Scientist / Researcher / Engineer / Inventor / Technician exchange
  const isTech = (r: VillagerIdentityProfile['role']) =>
    r === 'scientist' ||
    r === 'researcher' ||
    r === 'engineer' ||
    r === 'inventor' ||
    r === 'technician';
  if (isTech(speakerA.role) || isTech(speakerB.role)) {
    const pairs: LocalNpcExchange[] = [
      {
        topic: 'Scientific Research',
        speakerALine: 'Our latest alloy heat-test held steady—the Science Centre instruments are humming!',
        speakerBLine: 'Incredible progress! Once the World Owner approves the next blueprint, we will be ready.',
      },
      {
        topic: 'Aerospace Engineering',
        speakerALine: 'Have you seen the northern launch plateau? Every truss ring lines up to the millimeter.',
        speakerBLine: 'Aye, Oakridge is stepping from medieval timber straight toward the stars!',
      },
      {
        topic: 'Power & Telemetry',
        speakerALine: 'The electrical conduits are balanced and the energy cells are holding full charge.',
        speakerBLine: 'Music to my ears—navigation and life-support tests will run smoothly.',
      },
    ];
    return pairs[idx % pairs.length];
  }

  // Guard <-> Guard watch handoff
  if (speakerA.role === 'guard' && speakerB.role === 'guard') {
    const pairs: LocalNpcExchange[] = [
      {
        topic: 'Patrol Handoff',
        speakerALine: 'Forest road is quiet and all perimeter lanterns are lit.',
        speakerBLine: 'Copy that. I will sweep the northern approach and report to Commander Lyra.',
      },
      {
        topic: 'Garrison Readiness',
        speakerALine: 'Watch braziers are stacked with dry pitch in case a storm rolls in.',
        speakerBLine: 'Stay sharp—Oakridge sleeps easy when our line holds.',
      },
    ];
    return pairs[idx % pairs.length];
  }

  // Farmer <-> Farmer harvest chat
  if (speakerA.role === 'farmer' && speakerB.role === 'farmer') {
    return {
      topic: 'Garden Harvest',
      speakerALine: 'The eastern terrace herbs grew twice as thick this week.',
      speakerBLine: 'Let us bundle half for Mira at the market before the evening lanterns come on.',
    };
  }

  // Evening Town Square recreation
  if (scheduleBlock === 'evening') {
    const eveningPairs: LocalNpcExchange[] = [
      {
        topic: 'Evening Fellowship',
        speakerALine: 'Nothing beats the fountain square once the amber lamps glow at dusk.',
        speakerBLine: 'True enough—hard day done, warm bread in the market, and good company.',
      },
      {
        topic: 'Village News',
        speakerALine: 'Have you seen Mayor Aldric reviewing plans up on Town Hall steps?',
        speakerBLine: 'Aye, word is the World Owner has big plans for Oakridge.',
      },
    ];
    return eveningPairs[idx % eveningPairs.length];
  }

  // General friendly villager conversation
  const generalPairs: LocalNpcExchange[] = [
    {
      topic: 'Daily Life',
      speakerALine: `Good ${scheduleBlock}, ${speakerB.name}! Busy day around Oakridge?`,
      speakerBLine: 'Plenty to keep our hands moving, and the square is lively as ever.',
    },
    {
      topic: 'Market Gossip',
      speakerALine: 'Oren unpacked fresh orchard fruit by the striped awning earlier.',
      speakerBLine: 'I will stop by right after my shift—those honey pastries go fast!',
    },
    {
      topic: 'Settlement Pride',
      speakerALine: 'The flower urns by the steps are blooming wonderfully this week.',
      speakerBLine: 'Makes the whole lane feel warm and welcoming to every traveler.',
    },
  ];
  return generalPairs[idx % generalPairs.length];
}

/**
 * Generates a short floating 3D work bubble when an NPC is actively performing an assigned task.
 */
export function getActiveTaskSpeechLine(task: VillageTask, progressPct: number): string {
  switch (task.actionId) {
    case 'build_houses':
      return progressPct < 45
        ? `Raising timber frame (${progressPct}%)`
        : progressPct < 85
          ? `Fitting roof rafters (${progressPct}%)`
          : `Finishing cottage masonry (${progressPct}%)`;
    case 'improve_marketplace':
      return `Expanding market stalls (${progressPct}%)`;
    case 'boost_food_harvest':
      return progressPct < 55
        ? `Harvesting garden crates (${progressPct}%)`
        : `Delivering food to market (${progressPct}%)`;
    case 'prepare_trade_event':
      return `Setting up trade event banners (${progressPct}%)`;
    case 'gather_villagers':
      return 'Heading to Town Square assembly!';
    case 'assign_guards':
      return `Deploying to guard post (${progressPct}%)`;
    case 'storm_defense_watch':
      return `Preparing perimeter defense (${progressPct}%)`;
    case 'security_response_sweep':
      return `Inspecting village perimeter (${progressPct}%)`;
    case 'build_science_centre':
      return `Constructing Science Centre (${progressPct}%)`;
    case 'expand_science_centre':
      return `Expanding Science Lab Wing (${progressPct}%)`;
    case 'build_space_facility':
      return `Building Space Research Facility (${progressPct}%)`;
    case 'secure_research_centre':
      return `Securing Science Centre (${progressPct}%)`;
    case 'secure_launch_site':
      return `Securing Launch Pad Perimeter (${progressPct}%)`;
    case 'advance_spaceship_stage':
      return `Assembling spacecraft (${progressPct}%)`;
    default:
      return `Working on ${task.title} (${progressPct}%)`;
  }
}

/**
 * Contextual local greeting when the World Owner interacts directly with a villager.
 */
export function buildVillagerPlayerGreeting(
  profile: VillagerIdentityProfile,
  activityLabel: string,
  scheduleBlock: ScheduleBlock,
  weather: WeatherType,
  activeTask: VillageTask | null
): { title: string; message: string; bubble: string } {
  const roleLabel = profile.role.charAt(0).toUpperCase() + profile.role.slice(1);
  const title = `${profile.name} · ${roleLabel}`;

  if (activeTask) {
    const pct = Math.round(activeTask.progress * 100);
    const line = `World Owner! I am carrying out "${activeTask.title}" (${pct}% complete) under ${
      activeTask.assignedBy === 'mayor' ? 'Mayor Aldric' : 'Commander Lyra'
    }'s coordination.`;
    return {
      title,
      message: line,
      bubble: `${activeTask.title} (${pct}%)`,
    };
  }

  if (scheduleBlock === 'night' && profile.role !== 'guard') {
    return {
      title,
      message: `Good night, World Owner. Winding down after a full day—I will be back at my post at dawn.`,
      bubble: 'Resting until dawn, World Owner.',
    };
  }

  if (weather === 'thunderstorm' || weather === 'rain') {
    return {
      title,
      message: `Stay dry, World Owner! I am ${activityLabel.toLowerCase()} until this weather clears.`,
      bubble: 'Quite a downpour over Oakridge!',
    };
  }

  return {
    title,
    message: `Greetings, World Owner! I am ${profile.name} (${profile.personality.toLowerCase()}). Right now I am ${activityLabel.toLowerCase()}.`,
    bubble: `Greetings, World Owner!`,
  };
}
