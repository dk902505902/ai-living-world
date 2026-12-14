import { EconomySnapshot } from '../../economy/EconomyTypes';
import {
  BASE_CONSTRUCTION_COSTS,
  formatResourceCostBundle,
  getConstructionCostForAction,
} from '../../economy/ResourceCatalog';
import {
  DEFAULT_VILLAGE_DYNAMIC_STATE,
  VILLAGE_EXPANSION_PLOTS,
  VillageDynamicState,
  VillageGuardPost,
} from '../../world/regions/VillageMapData';
import { VillageCivilizationSnapshot } from '../../future-civilization/VillageCivilizationTypes';
import { LeadershipCharacterId } from '../types/LeadershipAITypes';
import { PendingVillageOrder, VillageOrderAnalysis } from './VillageActionTypes';

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parseRequestedCount(text: string): number {
  const digitMatch = text.match(/\b(\d+)\b/);
  if (digitMatch) {
    const val = parseInt(digitMatch[1], 10);
    if (Number.isFinite(val) && val > 0) return val;
  }
  const tokens = text.toLowerCase().split(/[^a-z]+/);
  for (const tok of tokens) {
    if (tok in WORD_NUMBERS) return WORD_NUMBERS[tok];
  }
  return 1;
}

function makeOrderId(actionId: string): string {
  return `ord-${actionId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function formatGuardPostLabel(post: VillageGuardPost): string {
  switch (post) {
    case 'north_gate':
      return 'North Watch Gate';
    case 'south_gate':
      return 'South Forest Gate';
    case 'town_square':
      return 'Oakridge Town Square';
    default:
      return 'Standard Village Patrol';
  }
}

/**
 * Inspects a World Owner message to Mayor Aldric or Commander Lyra and deterministically
 * maps supported directives to an allowlisted PendingVillageOrder requiring explicit confirmation.
 * Never auto-executes, and honestly flags unsupported world-modifying requests.
 */
export function analyzeWorldOwnerOrder(
  characterId: LeadershipCharacterId,
  userText: string,
  stateInput?: VillageDynamicState
): VillageOrderAnalysis {
  const state = stateInput ?? DEFAULT_VILLAGE_DYNAMIC_STATE;
  const text = userText.trim();
  const lower = text.toLowerCase();
  const maxHouses = VILLAGE_EXPANSION_PLOTS.length;

  // --- MAYOR ALDRIC ALLOWLISTED CIVIC ACTIONS ---
  if (characterId === 'mayor') {
    // 1. Build new houses / cottages
    if (
      /\b(build|construct|erect|add|expand)\b/.test(lower) &&
      /\b(house|houses|cottage|cottages|home|homes|housing)\b/.test(lower)
    ) {
      const remaining = Math.max(0, maxHouses - state.builtHouses);
      if (remaining === 0) {
        return {
          proposal: null,
          unsupportedNotice: `All ${maxHouses} designated Oakridge expansion house plots are already built.`,
        };
      }
      const requested = parseRequestedCount(lower);
      const addCount = Math.min(remaining, Math.max(1, requested));
      const targetTotal = state.builtHouses + addCount;
      const capNote =
        requested > addCount
          ? ` (${remaining} expansion plot${remaining === 1 ? '' : 's'} available)`
          : '';
      const cost = getConstructionCostForAction('build_houses', addCount) ?? undefined;
      const costLine = cost ? ` Cost: ${formatResourceCostBundle(cost)}.` : '';
      return {
        proposal: {
          id: makeOrderId('build_houses'),
          characterId: 'mayor',
          actionId: 'build_houses',
          title: `Construct ${addCount} New Village ${addCount === 1 ? 'Cottage' : 'Cottages'}`,
          summary: `Build ${addCount} new half-timbered ${
            addCount === 1 ? 'cottage' : 'cottages'
          } on Oakridge expansion plots${capNote} (total expansion homes: ${targetTotal}/${maxHouses}).${costLine}`,
          params: {
            addHouses: addCount,
            targetBuiltHouses: targetTotal,
          },
          originalRequest: text,
          resourceCost: cost,
        },
        unsupportedNotice: null,
      };
    }

    // 2. Improve / upgrade the marketplace
    if (
      /\b(improve|upgrade|expand|decorate|enhance|renovate|grow)\b/.test(lower) &&
      /\b(market|marketplace|stalls|trade square|bazaar)\b/.test(lower)
    ) {
      if (state.marketplaceUpgraded) {
        return {
          proposal: null,
          unsupportedNotice:
            'Oakridge Marketplace has already been upgraded with expanded stalls, banners, and lanterns.',
        };
      }
      const cost = getConstructionCostForAction('improve_marketplace') ?? undefined;
      const costLine = cost ? ` Cost: ${formatResourceCostBundle(cost)}.` : '';
      return {
        proposal: {
          id: makeOrderId('improve_marketplace'),
          characterId: 'mayor',
          actionId: 'improve_marketplace',
          title: 'Upgrade Oakridge Marketplace',
          summary: `Add 2 new merchant stalls, festive trade banners, hanging lanterns, and goods barrels in Oakridge Marketplace.${costLine}`,
          params: {},
          originalRequest: text,
          resourceCost: cost,
        },
        unsupportedNotice: null,
      };
    }

    // 2b. Build Oakridge Craft Workshop (Phase 7)
    if (
      /\b(build|construct|erect|add|open|create)\b/.test(lower) &&
      /\b(workshop|craft workshop|smithy workshop|artisan)\b/.test(lower)
    ) {
      if (state.workshopBuilt) {
        return {
          proposal: null,
          unsupportedNotice:
            'Oakridge Craft Workshop is already constructed and boosting artisan production.',
        };
      }
      const cost = getConstructionCostForAction('build_workshop') ?? undefined;
      const costLine = cost ? ` Cost: ${formatResourceCostBundle(cost)}.` : '';
      return {
        proposal: {
          id: makeOrderId('build_workshop'),
          characterId: 'mayor',
          actionId: 'build_workshop',
          title: 'Build Oakridge Craft Workshop',
          summary: `Assign Garrick and Doran to construct a dedicated Craft Workshop between Marketplace and Blacksmith, boosting forged goods & building material output.${costLine}`,
          params: {},
          originalRequest: text,
          resourceCost: cost,
        },
        unsupportedNotice: null,
      };
    }

    // 2c. Expand Warehouse / Build Storage Annex (Phase 7)
    if (
      /\b(build|construct|expand|upgrade|add|enlarge)\b/.test(lower) &&
      /\b(storage|warehouse|annex|granary|depot|storehouse)\b/.test(lower)
    ) {
      if (state.storageAnnexBuilt) {
        return {
          proposal: null,
          unsupportedNotice:
            'The Warehouse Storage Annex is already built (+40 capacity per resource active).',
        };
      }
      const cost = getConstructionCostForAction('build_storage_annex') ?? undefined;
      const costLine = cost ? ` Cost: ${formatResourceCostBundle(cost)}.` : '';
      return {
        proposal: {
          id: makeOrderId('build_storage_annex'),
          characterId: 'mayor',
          actionId: 'build_storage_annex',
          title: 'Build Warehouse Storage Annex',
          summary: `Assign Garrick to build a Warehouse Storage Annex expanding storage capacity by +40 for every resource.${costLine}`,
          params: {},
          originalRequest: text,
          resourceCost: cost,
        },
        unsupportedNotice: null,
      };
    }

    // 3. Gather villagers in Town Square
    if (
      /\b(gather|assemble|call|summon|rally|meet)\b/.test(lower) &&
      /\b(villager|villagers|citizens|people|town|square|plaza)\b/.test(lower)
    ) {
      return {
        proposal: {
          id: makeOrderId('gather_villagers'),
          characterId: 'mayor',
          actionId: 'gather_villagers',
          title: 'Gather Villagers in Town Square',
          summary:
            'Call active Oakridge villagers to walk into central Town Square for a civic assembly.',
          params: {},
          originalRequest: text,
        },
        unsupportedNotice: null,
      };
    }

    // 4. Boost food harvest / farm production (assigns Bram & Tessa)
    if (
      /\b(food|harvest|farm|farms|farmers|crops|grain|produce|garden|rations|supplies)\b/.test(
        lower
      ) &&
      /\b(boost|increase|grow|harvest|gather|produce|deliver|stock|assign|order|help|prepare)\b/.test(
        lower
      )
    ) {
      return {
        proposal: {
          id: makeOrderId('boost_food_harvest'),
          characterId: 'mayor',
          actionId: 'boost_food_harvest',
          title: 'Boost Village Food Harvest',
          summary:
            'Assign Farmers Bram and Tessa to harvest extra crops from the village garden and deliver produce crates to Oakridge Marketplace.',
          params: {},
          originalRequest: text,
        },
        unsupportedNotice: null,
      };
    }

    // 5. Prepare marketplace trade event / festival (assigns Oren & Mira)
    if (
      /\b(trade|market|marketplace|fair|festival|event|bazaar|merchants)\b/.test(lower) &&
      /\b(event|fair|festival|host|prepare|organize|celebrate|plan|arrange)\b/.test(lower)
    ) {
      return {
        proposal: {
          id: makeOrderId('prepare_trade_event'),
          characterId: 'mayor',
          actionId: 'prepare_trade_event',
          title: 'Prepare Oakridge Trade Event',
          summary:
            'Assign Merchants Oren and Mira to raise festive market banners, light garlands, and host a village trade fair.',
          params: {},
          originalRequest: text,
        },
        unsupportedNotice: null,
      };
    }

    // Cross-role guard directive sent to Mayor
    if (
      /\b(assign|station|send|deploy|post|move)\b/.test(lower) &&
      /\b(guard|guards|garrison|patrol)\b/.test(lower)
    ) {
      return {
        proposal: null,
        unsupportedNotice:
          'Guard deployment is handled directly by Commander Lyra at Commander Headquarters.',
      };
    }
  }

  // --- COMMANDER LYRA ALLOWLISTED DEFENSE ACTIONS ---
  if (characterId === 'commander') {
    // 1. Assign guards to northern gate, southern gate, town square, or standard patrol
    if (
      /\b(assign|station|send|deploy|post|move|redeploy|order|patrol|guard)\b/.test(lower) &&
      /\b(guard|guards|henrik|freya|patrol|gate|north|northern|south|southern|square)\b/.test(
        lower
      )
    ) {
      let guardPost: VillageGuardPost | null = null;
      if (/\b(north|northern)\b/.test(lower)) {
        guardPost = 'north_gate';
      } else if (/\b(south|southern|forest gate)\b/.test(lower)) {
        guardPost = 'south_gate';
      } else if (/\b(town square|square|center|fountain|plaza)\b/.test(lower)) {
        guardPost = 'town_square';
      } else if (/\b(standard|normal|regular|resume|default)\b/.test(lower)) {
        guardPost = 'standard';
      }

      if (guardPost) {
        const label = formatGuardPostLabel(guardPost);
        return {
          proposal: {
            id: makeOrderId('assign_guards'),
            characterId: 'commander',
            actionId: 'assign_guards',
            title: `Assign Guards to ${label}`,
            summary: `Reassign Guard Henrik and Guard Freya in Oakridge Village to patrol and hold ${label}.`,
            params: { guardPost },
            originalRequest: text,
          },
          unsupportedNotice: null,
        };
      }
    }

    // 2. Protect village during storms / raise or stand down Storm Watch
    if (
      /\b(storm|storms|thunderstorm|protect|defend|defense|watch|alert|brazier|braziers|secure|shelter|emergency)\b/.test(
        lower
      ) &&
      /\b(village|oakridge|storm|storms|watch|alert|braziers|protect|defend|secure)\b/.test(lower) &&
      /\b(protect|defend|raise|activate|enable|light|prepare|secure|stand down|disable|cancel|end|relax)\b/.test(
        lower
      )
    ) {
      const turningOff = /\b(stand down|disable|cancel|end|relax|stop|lower)\b/.test(lower);
      const enable = !turningOff;
      if (enable && state.stormWatchActive) {
        return {
          proposal: null,
          unsupportedNotice:
            'Storm Defense Watch is already active—watch braziers are lit and guards are patrolling.',
        };
      }
      if (!enable && !state.stormWatchActive) {
        return {
          proposal: null,
          unsupportedNotice: 'Storm Defense Watch is already stood down.',
        };
      }

      return {
        proposal: {
          id: makeOrderId('storm_defense_watch'),
          characterId: 'commander',
          actionId: 'storm_defense_watch',
          title: enable ? 'Activate Storm Defense Watch' : 'Stand Down Storm Watch',
          summary: enable
            ? 'Ignite perimeter defense braziers at both gates and Town Square, boost lantern brightness, and place guards on heightened patrol.'
            : 'Extinguish emergency perimeter braziers and return village lanterns and guards to standard duty.',
          params: { stormWatchEnabled: enable },
          originalRequest: text,
        },
        unsupportedNotice: null,
      };
    }

    // 3. Respond to a security issue / perimeter security sweep
    if (
      /\b(security|perimeter|sweep|inspect|check|scout|investigate|threat|trouble|issue|suspicious|danger)\b/.test(
        lower
      ) &&
      /\b(guard|guards|sweep|inspect|check|respond|investigate|secure|perimeter|village|gate|gates|patrol)\b/.test(
        lower
      )
    ) {
      return {
        proposal: {
          id: makeOrderId('security_response_sweep'),
          characterId: 'commander',
          actionId: 'security_response_sweep',
          title: 'Conduct Perimeter Security Sweep',
          summary:
            'Dispatch Guard Henrik and Guard Freya to inspect Oakridge gates and report perimeter security readiness.',
          params: {},
          originalRequest: text,
        },
        unsupportedNotice: null,
      };
    }

    // Cross-role civic construction sent to Commander
    if (
      /\b(build|construct)\b/.test(lower) &&
      /\b(house|houses|cottage|market|marketplace|workshop|warehouse|storage)\b/.test(lower)
    ) {
      return {
        proposal: null,
        unsupportedNotice:
          'Village construction, workshops, storage annexes, and marketplace upgrades are administered by Mayor Aldric at Town Hall.',
      };
    }
  }

  // --- HONEST DETECTION OF UNSUPPORTED OPERATIONAL ORDERS ---
  if (
    /\b(build|construct|destroy|demolish|spawn|teleport|invade|attack|tax|mint|create)\b/.test(
      lower
    ) &&
    /\b(castle|fortress|wall|tower|bridge|army|dragon|monster|gold|coin|taxes|dungeon|road|ship|tavern|inn|church)\b/.test(
      lower
    )
  ) {
    return {
      proposal: null,
      unsupportedNotice:
        characterId === 'mayor'
          ? 'Unsupported civic action in this phase. Mayor Aldric can currently coordinate: building up to 5 new cottages, building the Craft Workshop, building the Warehouse Storage Annex, upgrading the marketplace, boosting food harvest, preparing a trade event, and gathering villagers in Town Square.'
          : 'Unsupported defense action in this phase. Commander Lyra can currently coordinate: assigning guards to North Gate, South Gate, Town Square, or Standard Patrol, conducting a perimeter security sweep, and toggling Storm Defense Watch.',
    };
  }

  return { proposal: null, unsupportedNotice: null };
}

/**
 * Formats a concise human-readable summary of live village projects, resources,
 * active NPC work assignments, live Phase 7 economy numbers, and pending proposals for AI prompts.
 */
export function buildVillageActionsStateLine(
  state?: VillageDynamicState,
  civ?: VillageCivilizationSnapshot,
  economy?: EconomySnapshot
): string {
  const s = state ?? DEFAULT_VILLAGE_DYNAMIC_STATE;
  const maxHouses = VILLAGE_EXPANSION_PLOTS.length;
  const parts = [
    `Village Projects & Defense State: Expansion houses built ${s.builtHouses}/${maxHouses}; Marketplace upgraded: ${
      s.marketplaceUpgraded ? 'Yes' : 'No'
    }; Craft Workshop built: ${s.workshopBuilt ? 'Yes' : 'No'}; Warehouse Storage Annex built: ${
      s.storageAnnexBuilt ? 'Yes' : 'No'
    }; Guard assignment: ${formatGuardPostLabel(s.guardPost)}; Storm Defense Watch: ${
      s.stormWatchActive ? 'Active (watch braziers lit)' : 'Inactive'
    }.`,
  ];

  if (economy) {
    const byId = new Map(economy.resources.map((r) => [r.id, r]));
    const fmt = (id: keyof typeof BASE_CONSTRUCTION_COSTS.build_workshop.resources | string) => {
      const entry = byId.get(id as never);
      return entry ? `${entry.name} ${entry.available}/${entry.capacity}` : '';
    };

    const wsCost = BASE_CONSTRUCTION_COSTS.build_workshop;
    const canAffordWs =
      economy.availableGold >= wsCost.gold &&
      Object.entries(wsCost.resources).every(([id, req]) => {
        const st = byId.get(id as never);
        return (st?.available ?? 0) >= (req ?? 0);
      });
    const annexCost = BASE_CONSTRUCTION_COSTS.build_storage_annex;
    const canAffordAnnex =
      economy.availableGold >= annexCost.gold &&
      Object.entries(annexCost.resources).every(([id, req]) => {
        const st = byId.get(id as never);
        return (st?.available ?? 0) >= (req ?? 0);
      });

    parts.push(
      `LIVE VILLAGE ECONOMY (AUTHORITATIVE): Treasury ${economy.treasuryGold} Gold (${economy.availableGold} unreserved, ${economy.reservedGold} reserved); Player Gold ${economy.playerInventory.gold}g; Warehouse Level ${economy.warehouseLevel} (${economy.totalStoredUnits}/${economy.totalStorageCapacity} total units).`
    );
    parts.push(
      `Food Reserves (${economy.totalFoodUnits} total): ${fmt('wheat')}, ${fmt('bread')}, ${fmt('vegetables')}, ${fmt('meat')}.`
    );
    parts.push(
      `Raw Materials: ${fmt('wood')}, ${fmt('stone')}, ${fmt('iron_ore')}, ${fmt('herbs')}. Crafted Goods: ${fmt('iron_tools')}, ${fmt('weapons')}, ${fmt('building_materials')}, ${fmt('equipment')}.`
    );
    parts.push(
      `Low Resources: ${
        economy.lowResourceNames.length > 0 ? economy.lowResourceNames.join(', ') : 'None critically low'
      }. Full Storage Bins: ${
        economy.fullResourceNames.length > 0 ? economy.fullResourceNames.join(', ') : 'None full'
      }.`
    );
    parts.push(
      `Construction Affordability: Craft Workshop (${formatResourceCostBundle(wsCost)}) -> ${
        economy.workshopBuilt ? 'Already built' : canAffordWs ? 'Affordable now' : 'Not enough resources/gold yet'
      }; Storage Annex (${formatResourceCostBundle(annexCost)}) -> ${
        economy.storageAnnexBuilt ? 'Already built' : canAffordAnnex ? 'Affordable now' : 'Not enough resources/gold yet'
      }; 1 New Cottage (${formatResourceCostBundle(BASE_CONSTRUCTION_COSTS.build_houses)}).`
    );
    const marketSummary = economy.merchants
      .map((m) => `${m.name}: ${m.listings.map((l) => `${l.resourceName}(${l.stock}@${l.buyPrice}g)`).join(', ')}`)
      .join(' | ');
    parts.push(`Marketplace Stalls: ${marketSummary}.`);
    if (economy.recentTransactions.length > 0) {
      const recentTx = economy.recentTransactions
        .slice(-3)
        .map((tx) => tx.summary)
        .join(' ');
      parts.push(`Recent Market/Treasury Activity: ${recentTx}`);
    }
  }

  if (civ) {
    const r = civ.resources;
    parts.push(
      `Village Civilization Metrics (${civ.scheduleBlock} routine): Food ${r.foodStores}/100, Timber ${r.timberStock}/100, Trade ${r.tradeProsperity}/100, Security ${r.securityRating}/100, Morale ${r.morale}/100.`
    );
    if (civ.activeTasks.length > 0) {
      const activeText = civ.activeTasks
        .map(
          (t) =>
            `${t.title} (${Math.round(t.progress * 100)}%, workers: ${t.assignedNpcNames.join(' & ')})`
        )
        .join('; ');
      parts.push(`Active NPC Work In Progress: ${activeText}.`);
    } else {
      parts.push('Active NPC Work In Progress: None right now (villagers on normal daily schedules).');
    }
    if (civ.pendingProposals.length > 0) {
      const pendText = civ.pendingProposals
        .map((t) => `${t.title} [proposed by ${t.assignedBy}, awaiting World Owner approval]`)
        .join('; ');
      parts.push(`Pending World Owner Proposals: ${pendText}.`);
    }
    if (civ.completedTasks.length > 0) {
      const doneText = civ.completedTasks
        .slice(-3)
        .map((t) => t.title)
        .join(', ');
      parts.push(`Recently Completed Village Tasks: ${doneText}.`);
    }
  }

  return parts.join('\n');
}
