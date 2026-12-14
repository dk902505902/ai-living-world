import assert from 'node:assert/strict';
import { parseWorldProgressJson } from '../../../services/worldSaveStorage';
import {
  analyzeWorldOwnerOrder,
  buildVillageActionsStateLine,
} from '../../future-ai/actions/VillageActionRegistry';
import { VillageTaskCoordinator } from '../../future-civilization/VillageTaskCoordinator';
import { DEFAULT_VILLAGE_DYNAMIC_STATE } from '../../world/regions/VillageMapData';
import {
  ALL_RESOURCE_IDS,
  BASE_CONSTRUCTION_COSTS,
  computeDeterministicPrice,
  getConstructionCostForAction,
  RESOURCE_BY_ID,
} from '../ResourceCatalog';
import { VillageEconomyEngine } from '../VillageEconomyEngine';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Autonomous resource production tied to occupation & schedule (resting produces nothing)
runTest('Autonomous occupation-linked production runs only during active work hours', () => {
  const econ = new VillageEconomyEngine();
  const wheatBefore = econ.getQuantity('wheat');

  // Resting at night produces nothing
  const nightRes = econ.stepNpcProduction({
    npcId: 'villager_farmer_1',
    npcName: 'Bram',
    role: 'farmer',
    scheduleBlock: 'night',
    isWorking: false,
    dtSec: 25,
    harvestBoostActive: false,
    day: 1,
    time: '23:10',
  });
  assert.equal(nightRes.produced, undefined);
  assert.equal(econ.getQuantity('wheat'), wheatBefore);

  // Active morning work produces real crops and logs a warehouse delivery
  const morningRes = econ.stepNpcProduction({
    npcId: 'villager_farmer_1',
    npcName: 'Bram',
    role: 'farmer',
    scheduleBlock: 'morning',
    isWorking: true,
    dtSec: 17,
    harvestBoostActive: false,
    day: 1,
    time: '08:30',
  });
  assert.ok(morningRes.produced);
  assert.ok(morningRes.produced.amount > 0);
  assert.ok(econ.getQuantity(morningRes.produced.resourceId) > wheatBefore || morningRes.produced.resourceId === 'meat');
  assert.ok(econ.getSnapshot().recentDeliveries.length >= 1);

  // Tessa produces vegetables or herbs
  const tessaRes = econ.stepNpcProduction({
    npcId: 'villager_farmer_2',
    npcName: 'Tessa',
    role: 'farmer',
    scheduleBlock: 'morning',
    isWorking: true,
    dtSec: 17,
    harvestBoostActive: false,
    day: 1,
    time: '08:45',
  });
  assert.ok(tessaRes.produced);
  assert.ok(
    tessaRes.produced.resourceId === 'vegetables' || tessaRes.produced.resourceId === 'herbs'
  );

  // Rowan gathers scarce raw materials (wood/stone/iron_ore)
  const rowanRes = econ.stepNpcProduction({
    npcId: 'villager_citizen_2',
    npcName: 'Rowan',
    role: 'villager',
    scheduleBlock: 'afternoon',
    isWorking: true,
    dtSec: 19,
    harvestBoostActive: false,
    day: 1,
    time: '13:30',
  });
  assert.ok(rowanRes.produced);
  assert.ok(
    rowanRes.produced.resourceId === 'wood' ||
      rowanRes.produced.resourceId === 'stone' ||
      rowanRes.produced.resourceId === 'iron_ore'
  );
});

// 2. Resource consumption (Blacksmith forging, Elara baking, periodic village food consumption)
runTest('Blacksmith, baker, and village food rations consume real warehouse resources', () => {
  const econ = new VillageEconomyEngine();

  // Blacksmith Doran consumes 2 iron_ore + 1 wood to craft iron_tools/weapons/equipment
  const oreBefore = econ.getQuantity('iron_ore');
  const woodBefore = econ.getQuantity('wood');
  const doranRes = econ.stepNpcProduction({
    npcId: 'villager_blacksmith_1',
    npcName: 'Doran',
    role: 'blacksmith',
    scheduleBlock: 'afternoon',
    isWorking: true,
    dtSec: 20,
    harvestBoostActive: false,
    day: 1,
    time: '14:00',
  });
  assert.ok(doranRes.produced);
  assert.equal(econ.getQuantity('iron_ore'), oreBefore - 2);
  assert.equal(econ.getQuantity('wood'), woodBefore - 1);

  // Elara bakes 2 bread from 2 wheat
  const wheatBefore = econ.getQuantity('wheat');
  const breadBefore = econ.getQuantity('bread');
  const elaraRes = econ.stepNpcProduction({
    npcId: 'villager_citizen_1',
    npcName: 'Elara',
    role: 'villager',
    scheduleBlock: 'morning',
    isWorking: true,
    dtSec: 19,
    harvestBoostActive: false,
    day: 1,
    time: '09:10',
  });
  assert.equal(elaraRes.produced?.resourceId, 'bread');
  assert.equal(econ.getQuantity('wheat'), wheatBefore - 2);
  assert.equal(econ.getQuantity('bread'), breadBefore + 2);

  // Periodic village consumption reduces food stores realistically
  const foodBefore = econ.getSnapshot().totalFoodUnits;
  econ.updatePeriodicEconomy(33, 10, false, 1, '15:00');
  const foodAfter = econ.getSnapshot().totalFoodUnits;
  assert.ok(foodAfter < foodBefore, 'Periodic village rations should consume warehouse food');
});

// 3. Warehouse capacity enforcement & Storage Annex expansion
runTest('Warehouse strictly enforces storage caps and Storage Annex expands every bin by +40', () => {
  const econ = new VillageEconomyEngine();
  const woodCap = econ.getCapacity('wood');

  // Adding excessive wood stops cleanly at cap
  const fillRes = econ.addToWarehouse('wood', 999);
  assert.equal(econ.getQuantity('wood'), woodCap);
  assert.equal(fillRes.storageFull, true);
  assert.ok(fillRes.overflow > 0);
  assert.ok(econ.getSnapshot().fullResources.includes('wood'));
  assert.ok(econ.getSnapshot().fullResourceNames.includes('Wood'));

  // Subsequent additions when full add 0 and flag storageFull
  const blockedRes = econ.addToWarehouse('wood', 10);
  assert.equal(blockedRes.added, 0);
  assert.equal(blockedRes.storageFull, true);
  assert.equal(econ.getQuantity('wood'), woodCap);

  // Storage Annex increases all 12 capacities by +40 (idempotently)
  const capBeforeById = Object.fromEntries(
    ALL_RESOURCE_IDS.map((id) => [id, econ.getCapacity(id)])
  );
  econ.applyStorageAnnexUpgrade();
  econ.applyStorageAnnexUpgrade(); // calling twice must not double-add!
  assert.equal(econ.isStorageAnnexBuilt(), true);
  for (const id of ALL_RESOURCE_IDS) {
    assert.equal(econ.getCapacity(id), capBeforeById[id] + 40);
  }
});

// 4. Resource shortage handling
runTest('Blacksmith halts and reports shortage when Iron Ore or Wood is depleted', () => {
  const econ = new VillageEconomyEngine();
  // Drain iron_ore completely
  const allOre = econ.getQuantity('iron_ore');
  assert.equal(econ.consumeFromWarehouse('iron_ore', allOre), true);
  assert.equal(econ.getQuantity('iron_ore'), 0);

  const toolsBefore = econ.getQuantity('iron_tools');
  const woodBefore = econ.getQuantity('wood');

  const feedback = econ.stepNpcProduction({
    npcId: 'villager_blacksmith_1',
    npcName: 'Doran',
    role: 'blacksmith',
    scheduleBlock: 'afternoon',
    isWorking: true,
    dtSec: 20,
    harvestBoostActive: false,
    day: 1,
    time: '14:20',
  });
  assert.equal(feedback.produced, undefined);
  assert.equal(feedback.shortage?.resourceId, 'iron_ore');
  assert.equal(econ.getQuantity('iron_tools'), toolsBefore);
  assert.equal(econ.getQuantity('wood'), woodBefore, 'Wood must not be consumed if Iron Ore is missing');
});

// 5. Merchant inventory & real Warehouse restocking (never conjures free goods)
runTest('Merchant restocking moves real stock from Warehouse while keeping safety buffer', () => {
  const econ = new VillageEconomyEngine();

  // Buy wheat down from Oren so his stall is below 65% maxStock
  const buyRes = econ.buyFromMerchant({
    merchantId: 'merchant_oren',
    resourceId: 'wheat',
    quantity: 5,
    day: 1,
    time: '10:00',
    clientTxId: 'tx-drain-wheat-1',
  });
  assert.equal(buyRes.ok, true);

  const whWheatBefore = econ.getQuantity('wheat');
  const orenWheatBefore = econ.getMerchantListing('merchant_oren', 'wheat')!.stock;

  const moved = econ.restockMerchantsFromWarehouse(1, '10:15');
  assert.ok(moved > 0);

  const whWheatAfter = econ.getQuantity('wheat');
  const orenWheatAfter = econ.getMerchantListing('merchant_oren', 'wheat')!.stock;
  const deltaMoved = orenWheatAfter - orenWheatBefore;
  assert.ok(deltaMoved > 0);
  assert.equal(whWheatBefore - whWheatAfter, deltaMoved, 'Exact conservation of goods between warehouse and merchant');

  // If warehouse is drained below safety buffer (<=4), restock moves 0
  const leftover = econ.getQuantity('wheat') - 3;
  if (leftover > 0) econ.consumeFromWarehouse('wheat', leftover);
  const orenBeforeEmpty = econ.getMerchantListing('merchant_oren', 'wheat')!.stock;
  econ.buyFromMerchant({
    merchantId: 'merchant_oren',
    resourceId: 'wheat',
    quantity: Math.min(3, orenBeforeEmpty),
    day: 1,
    time: '10:20',
    clientTxId: 'tx-drain-wheat-2',
  });
  const orenAfterDrain = econ.getMerchantListing('merchant_oren', 'wheat')!.stock;
  const whAtBuffer = econ.getQuantity('wheat');
  econ.restockMerchantsFromWarehouse(1, '10:25');
  assert.equal(econ.getMerchantListing('merchant_oren', 'wheat')!.stock, orenAfterDrain);
  assert.equal(econ.getQuantity('wheat'), whAtBuffer);
});

// 6 & 7. Player buying & selling + exact gold balance accuracy
runTest('Player buy/sell updates inventory, merchant stock, warehouse overflow, and gold atomically', () => {
  const econ = new VillageEconomyEngine();
  const listing = econ.getMerchantListing('merchant_mira', 'bread')!;
  const playerBefore = econ.getPlayerInventory();
  const treasuryBefore = econ.getTreasuryGold();

  // Buy 2 bread from Mira
  const buy = econ.buyFromMerchant({
    merchantId: 'merchant_mira',
    resourceId: 'bread',
    quantity: 2,
    day: 1,
    time: '11:00',
    clientTxId: 'tx-buy-bread-1',
  });
  assert.equal(buy.ok, true);
  const expectedCost = listing.buyPrice * 2;
  assert.equal(econ.getPlayerInventory().gold, playerBefore.gold - expectedCost);
  assert.equal(econ.getPlayerInventory().items.bread, playerBefore.items.bread + 2);
  assert.equal(econ.getTreasuryGold(), treasuryBefore + expectedCost);
  assert.equal(econ.getMerchantListing('merchant_mira', 'bread')!.stock, listing.stock - 2);

  // Sell 2 herbs to Mira
  const herbListing = econ.getMerchantListing('merchant_mira', 'herbs')!;
  const pBeforeSell = econ.getPlayerInventory();
  const tBeforeSell = econ.getTreasuryGold();
  const sell = econ.sellToMerchant({
    merchantId: 'merchant_mira',
    resourceId: 'herbs',
    quantity: 2,
    day: 1,
    time: '11:05',
    clientTxId: 'tx-sell-herbs-1',
  });
  assert.equal(sell.ok, true);
  const expectedPayout = herbListing.sellPrice * 2;
  assert.equal(econ.getPlayerInventory().gold, pBeforeSell.gold + expectedPayout);
  assert.equal(econ.getPlayerInventory().items.herbs, pBeforeSell.items.herbs - 2);
  assert.equal(econ.getTreasuryGold(), tBeforeSell - expectedPayout);

  // Cannot buy more than merchant has or more than player gold allows
  const tooMany = econ.buyFromMerchant({
    merchantId: 'merchant_mira',
    resourceId: 'bread',
    quantity: 99,
    day: 1,
    time: '11:06',
  });
  assert.equal(tooMany.ok, false);
});

// 8. Deterministic supply/demand price calculations
runTest('Deterministic supply/demand pricing rises under scarcity, drops on surplus, and stays bounded', () => {
  const base = RESOURCE_BY_ID.iron_tools.baseValue;
  const scarce = computeDeterministicPrice(base, 0, 40, 0, 14);
  const balanced = computeDeterministicPrice(base, 20, 40, 7, 14);
  const abundant = computeDeterministicPrice(base, 40, 40, 14, 14);

  assert.ok(scarce.demandMultiplier >= 0.65 && scarce.demandMultiplier <= 1.75);
  assert.ok(abundant.demandMultiplier >= 0.65 && abundant.demandMultiplier <= 1.75);
  assert.ok(scarce.buyPrice > balanced.buyPrice);
  assert.ok(balanced.buyPrice > abundant.buyPrice);
  assert.ok(scarce.sellPrice < scarce.buyPrice);
  assert.ok(abundant.sellPrice >= 1);

  // Exact repeatability
  const repeat = computeDeterministicPrice(base, 20, 40, 7, 14);
  assert.deepEqual(repeat, balanced);
});

// 9 & 10. Construction resource requirements + World Owner approval enforcement + single deduction
runTest('Construction checks real resources, enforces World Owner approval, reserves & deducts once', () => {
  const econ = new VillageEconomyEngine();
  const coordinator = new VillageTaskCoordinator();
  const state = { ...DEFAULT_VILLAGE_DYNAMIC_STATE };

  const wsCost = getConstructionCostForAction('build_workshop')!;
  const goldBefore = econ.getTreasuryGold();
  const woodBefore = econ.getQuantity('wood');

  // 1) Submitted WITHOUT World Owner approval -> stays pending_approval and reserves NOTHING
  const proposal = coordinator.submitTask({
    leader: 'mayor',
    actionId: 'build_workshop',
    title: 'Build Oakridge Craft Workshop',
    description: 'Construct workshop',
    villageState: state,
    day: 1,
    time: '12:00',
    ownerApproved: false,
    economy: econ,
  });
  assert.equal(proposal.ok, true);
  assert.equal(proposal.task?.status, 'pending_approval');
  assert.equal(econ.getReservedGold(), 0);
  assert.equal(econ.getReservedQuantity('wood'), 0);

  // 2) World Owner approves -> reserves exact workshop materials & gold without deducting yet
  const taskId = proposal.task!.id;
  const approved = coordinator.approveTask(taskId, state, 1, '12:02', econ);
  assert.equal(approved.ok, true);
  assert.equal(econ.getReservedGold(), wsCost.gold);
  assert.equal(econ.getReservedQuantity('wood'), wsCost.resources.wood);
  assert.equal(econ.getTreasuryGold(), goldBefore, 'Gold is reserved until completion, not prematurely lost');
  assert.equal(econ.getAvailableGold(), goldBefore - wsCost.gold);
  assert.equal(coordinator.getActiveEconomicConstructionSite(), 'workshop');

  // 3) Workers physically complete the workshop -> deducts ONCE and activates workshopBuilt
  const activeTask = coordinator.getActiveTasks()[0];
  const completeTick = coordinator.update(
    25,
    {
      villager_builder_1: { x: activeTask.targetX, z: activeTask.targetZ },
      villager_blacksmith_1: { x: activeTask.targetX, z: activeTask.targetZ },
    },
    state,
    'sunny',
    1,
    '12:20',
    80,
    econ
  );
  assert.equal(completeTick.completedTasks.length, 1);
  assert.equal(econ.isWorkshopBuilt(), true);
  assert.equal(econ.getTreasuryGold(), goldBefore - wsCost.gold);
  assert.equal(econ.getQuantity('wood'), woodBefore - (wsCost.resources.wood ?? 0));
  assert.equal(econ.getReservedGold(), 0);

  // 4) Duplicate finalization attempt is strictly blocked
  const duplicateFinalize = econ.finalizeTaskReservation(taskId, 'Build Oakridge Craft Workshop', 1, '12:21');
  assert.equal(duplicateFinalize, false);
  assert.equal(econ.getTreasuryGold(), goldBefore - wsCost.gold);

  // 5) Insufficient resources block approval cleanly without starting construction
  const drainWood = econ.getAvailableQuantity('wood');
  econ.consumeFromWarehouse('wood', drainWood);
  const annexProposal = coordinator.submitTask({
    leader: 'mayor',
    actionId: 'build_storage_annex',
    title: 'Build Warehouse Storage Annex',
    description: 'Expand warehouse',
    villageState: state,
    day: 1,
    time: '12:30',
    ownerApproved: false,
    economy: econ,
  });
  assert.equal(annexProposal.ok, true);
  const blockedApproval = coordinator.approveTask(annexProposal.task!.id, state, 1, '12:31', econ);
  assert.equal(blockedApproval.ok, false);
  assert.match(blockedApproval.summary, /Wood/i);

  // Rejecting releases cleanly
  const rejected = coordinator.rejectTask(annexProposal.task!.id, 1, '12:32', econ);
  assert.equal(rejected.ok, true);
});

// 11, 12 & 13. Save migration (v2/v3 -> v4), reload persistence, & duplicate transaction prevention
runTest('v2/v3->v4 save migration, reload persistence, and duplicate txId prevention all hold', () => {
  // Legacy v3 save migrates cleanly to v4 with workshopBuilt/storageAnnexBuilt defaulting to false
  const legacyV3 = JSON.stringify({
    version: 3,
    regionId: 'village',
    playerX: 2,
    playerZ: 8,
    playerYaw: 0,
    health: 100,
    discoveredRelicIds: ['relic_alpha'],
    activatedInteractableIds: ['dungeon_exit_door'],
    dungeonExitOpen: true,
    worldTimeMinutes: 1125,
    worldDayCount: 4,
    weatherType: 'cloudy',
    weatherAutoCycle: true,
    villageState: {
      builtHouses: 1,
      marketplaceUpgraded: false,
      guardPost: 'south_gate',
      stormWatchActive: true,
    },
    savedAt: 1710000000000,
  });
  const upgraded = parseWorldProgressJson(legacyV3);
  assert.ok(upgraded);
  assert.equal(upgraded.version, 4);
  assert.equal(upgraded.villageState.builtHouses, 1);
  assert.equal(upgraded.villageState.guardPost, 'south_gate');
  assert.equal(upgraded.villageState.workshopBuilt, false);
  assert.equal(upgraded.villageState.storageAnnexBuilt, false);

  // Live economy mutations -> exportState -> v4 JSON -> parseWorldProgressJson -> restoreState
  const econA = new VillageEconomyEngine();
  econA.applyWorkshopBuilt();
  econA.applyStorageAnnexUpgrade();
  const buy = econA.buyFromMerchant({
    merchantId: 'merchant_oren',
    resourceId: 'wood',
    quantity: 3,
    day: 2,
    time: '09:00',
    clientTxId: 'tx-persist-idempotent-1',
  });
  assert.equal(buy.ok, true);

  // Reserve a task and keep it active across reload
  const reserve = econA.reserveForTask(
    'task-reload-house-1',
    'build_houses',
    BASE_CONSTRUCTION_COSTS.build_houses,
    2,
    '09:10'
  );
  assert.equal(reserve.ok, true);

  const exported = econA.exportState();
  const v4Json = JSON.stringify({
    version: 4,
    regionId: 'village',
    playerX: 0,
    playerZ: 6,
    playerYaw: 0,
    health: 100,
    discoveredRelicIds: [],
    activatedInteractableIds: [],
    dungeonExitOpen: true,
    worldTimeMinutes: 550,
    worldDayCount: 2,
    weatherType: 'sunny',
    weatherAutoCycle: true,
    villageState: {
      ...DEFAULT_VILLAGE_DYNAMIC_STATE,
      workshopBuilt: true,
      storageAnnexBuilt: true,
    },
    economyState: exported,
    savedAt: Date.now(),
  });

  const parsedV4 = parseWorldProgressJson(v4Json);
  assert.ok(parsedV4?.economyState);

  const econB = new VillageEconomyEngine();
  econB.restoreState(parsedV4!.economyState);

  assert.equal(econB.getTreasuryGold(), econA.getTreasuryGold());
  assert.equal(econB.isWorkshopBuilt(), true);
  assert.equal(econB.isStorageAnnexBuilt(), true);
  assert.equal(econB.getCapacity('wood'), econA.getCapacity('wood'));
  assert.equal(econB.getPlayerInventory().gold, econA.getPlayerInventory().gold);
  assert.equal(econB.getPlayerInventory().items.wood, econA.getPlayerInventory().items.wood);
  assert.equal(econB.getReservedGold(), BASE_CONSTRUCTION_COSTS.build_houses.gold);

  // Replaying same clientTxId after reload is rejected cleanly!
  const replay = econB.buyFromMerchant({
    merchantId: 'merchant_oren',
    resourceId: 'wood',
    quantity: 3,
    day: 2,
    time: '09:01',
    clientTxId: 'tx-persist-idempotent-1',
  });
  assert.equal(replay.ok, false);
  assert.match(replay.summary, /Duplicate/i);

  // Finalizing restored reservation deducts once and refuses second call
  const goldBeforeFin = econB.getTreasuryGold();
  assert.equal(econB.finalizeTaskReservation('task-reload-house-1', 'New Cottage', 2, '09:30'), true);
  assert.equal(econB.getTreasuryGold(), goldBeforeFin - BASE_CONSTRUCTION_COSTS.build_houses.gold);
  assert.equal(econB.finalizeTaskReservation('task-reload-house-1', 'New Cottage', 2, '09:31'), false);
  assert.equal(econB.getTreasuryGold(), goldBeforeFin - BASE_CONSTRUCTION_COSTS.build_houses.gold);
});

// 14. Mayor Aldric economic order parsing & live prompt grounding
runTest('Mayor Aldric detects Workshop & Storage Annex orders with real costs and grounded prompt data', () => {
  const econ = new VillageEconomyEngine();

  const wsOrder = analyzeWorldOwnerOrder('mayor', 'Mayor, build a craft workshop for Doran.');
  assert.equal(wsOrder.proposal?.actionId, 'build_workshop');
  assert.equal(wsOrder.proposal?.resourceCost?.gold, BASE_CONSTRUCTION_COSTS.build_workshop.gold);

  const annexOrder = analyzeWorldOwnerOrder('mayor', 'Mayor, expand the village warehouse storage annex.');
  assert.equal(annexOrder.proposal?.actionId, 'build_storage_annex');
  assert.equal(annexOrder.proposal?.resourceCost?.gold, BASE_CONSTRUCTION_COSTS.build_storage_annex.gold);

  const stateLine = buildVillageActionsStateLine(
    DEFAULT_VILLAGE_DYNAMIC_STATE,
    undefined,
    econ.getSnapshot()
  );
  assert.match(stateLine, /LIVE VILLAGE ECONOMY \(AUTHORITATIVE\)/);
  assert.match(stateLine, /Treasury 165 Gold/);
  assert.match(stateLine, /Craft Workshop/);
  assert.match(stateLine, /Storage Annex/);
  assert.match(stateLine, /Marketplace Stalls:/);
});

console.log('\nALL PHASE 7 LIVING ECONOMY TESTS PASSED.');
