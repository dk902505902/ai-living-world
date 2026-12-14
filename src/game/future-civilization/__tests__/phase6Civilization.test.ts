import assert from 'node:assert/strict';
import { parseWorldProgressJson } from '../../../services/worldSaveStorage';
import { ResourceTracker } from '../../core/ResourceTracker';
import { analyzeWorldOwnerOrder } from '../../future-ai/actions/VillageActionRegistry';
import { CommanderCharacter } from '../../npc/CommanderCharacter';
import { DummyVillagerSystem } from '../../npc/DummyVillagerSystem';
import { MayorCharacter } from '../../npc/MayorCharacter';
import { DEFAULT_VILLAGE_DYNAMIC_STATE } from '../../world/regions/VillageMapData';
import {
  buildVillagerPlayerGreeting,
  generateNpcToNpcExchange,
} from '../LocalDialogueEngine';
import {
  createInitialVillagerNeeds,
  OAKRIDGE_VILLAGER_PROFILES,
  resolveScheduledRoutine,
  resolveScheduleBlock,
  stepVillagerNeeds,
} from '../VillagerScheduleEngine';
import { VillageTaskCoordinator } from '../VillageTaskCoordinator';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Daily schedules respond to world clock & weather across all 6 occupations
runTest('Daily schedules adapt to Morning, Afternoon, Evening, Night & Thunderstorm', () => {
  assert.equal(resolveScheduleBlock(8.5), 'morning');
  assert.equal(resolveScheduleBlock(14.0), 'afternoon');
  assert.equal(resolveScheduleBlock(18.75), 'evening');
  assert.equal(resolveScheduleBlock(23.0), 'night');

  const farmer = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'farmer')!;
  const merchant = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'merchant')!;
  const blacksmith = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'blacksmith')!;
  const builder = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'builder')!;
  const guard = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'guard')!;

  const morningFarmer = resolveScheduledRoutine(farmer, 8.5, 'sunny', 'standard', false, 0);
  assert.equal(morningFarmer.isResting, false);
  assert.equal(morningFarmer.stationId, 'farm_plot');

  const nightFarmer = resolveScheduledRoutine(farmer, 23.0, 'sunny', 'standard', false, 0);
  assert.equal(nightFarmer.isResting, true);

  const nightGuard = resolveScheduledRoutine(guard, 23.0, 'sunny', 'north_gate', false, 0);
  assert.equal(nightGuard.isResting, false);
  assert.match(nightGuard.activityLabel, /North Watch Gate/);

  const stormBuilder = resolveScheduledRoutine(builder, 14.0, 'thunderstorm', 'standard', true, 0);
  assert.equal(stormBuilder.isSheltering, true);

  const stormGuard = resolveScheduledRoutine(guard, 14.0, 'thunderstorm', 'standard', true, 0);
  assert.equal(stormGuard.isSheltering, false);
  assert.match(stormGuard.activityLabel, /Storm Watch/);

  // Ensure all 6 occupations are present
  const roles = new Set(OAKRIDGE_VILLAGER_PROFILES.map((p) => p.role));
  assert.equal(roles.size, 6);
  assert.ok(merchant && blacksmith);
});

// 2. Local NPC-to-NPC dialogue (zero external API) + needs evolution
runTest('LocalDialogueEngine generates role-aware NPC exchanges and evolves needs', () => {
  const farmer = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'farmer')!;
  const merchant = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'merchant')!;
  const smith = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'blacksmith')!;
  const guard = OAKRIDGE_VILLAGER_PROFILES.find((p) => p.role === 'guard')!;

  const tradeTalk = generateNpcToNpcExchange(farmer, merchant, 'afternoon', 'sunny', 1);
  assert.ok(tradeTalk.speakerALine.length > 10);
  assert.ok(tradeTalk.speakerBLine.length > 10);
  assert.match(tradeTalk.topic, /Produce|Grain|Market/);

  const armoryTalk = generateNpcToNpcExchange(smith, guard, 'morning', 'sunny', 0);
  assert.match(armoryTalk.topic, /Garrison|Gate/);

  const greeting = buildVillagerPlayerGreeting(
    farmer,
    'Tending village garden beds',
    'morning',
    'sunny',
    null
  );
  assert.match(greeting.title, /Bram/);

  const initialNeeds = createInitialVillagerNeeds(0);
  const workedNeeds = stepVillagerNeeds(initialNeeds, 'working', 24);
  assert.ok(workedNeeds.energy < initialNeeds.energy);
  assert.ok(workedNeeds.workSatisfaction > initialNeeds.workSatisfaction);

  const restedNeeds = stepVillagerNeeds(workedNeeds, 'resting', 36);
  assert.ok(restedNeeds.energy > workedNeeds.energy);
});

// 3. World Owner Authority & cross-domain separation enforcement
runTest('World Owner authority prevents unauthorized major projects and cross-domain overreach', () => {
  const coordinator = new VillageTaskCoordinator();
  const state = { ...DEFAULT_VILLAGE_DYNAMIC_STATE };

  // Cross-domain rejection: Mayor cannot deploy guards
  const invalidMayor = coordinator.submitTask({
    leader: 'mayor',
    actionId: 'assign_guards',
    title: 'Unauthorized Guard Redeploy',
    description: 'Mayor attempting military command',
    params: { guardPost: 'north_gate' },
    villageState: state,
    day: 1,
    time: '10:00',
    ownerApproved: true,
  });
  assert.equal(invalidMayor.ok, false);

  // Cross-domain rejection: Commander cannot construct houses
  const invalidCommander = coordinator.submitTask({
    leader: 'commander',
    actionId: 'build_houses',
    title: 'Unauthorized Cottage',
    description: 'Commander attempting civic build',
    params: { addHouses: 1 },
    villageState: state,
    day: 1,
    time: '10:05',
    ownerApproved: true,
  });
  assert.equal(invalidCommander.ok, false);

  // Major construction submitted by Mayor WITHOUT World Owner approval stays pending_approval
  const proposal = coordinator.submitTask({
    leader: 'mayor',
    actionId: 'build_houses',
    title: 'Build North Meadow Cottage',
    description: 'Build 1 cottage on expansion plot 1',
    params: { addHouses: 1, targetBuiltHouses: 1 },
    villageState: state,
    day: 1,
    time: '10:15',
    ownerApproved: false,
  });
  assert.equal(proposal.ok, true);
  assert.equal(proposal.task?.status, 'pending_approval');

  // Even if Garrick stands on top of the plot, an unapproved task NEVER advances or completes
  const task = proposal.task!;
  const unapprovedTick = coordinator.update(
    20,
    { villager_builder_1: { x: task.targetX, z: task.targetZ } },
    state,
    'sunny',
    1,
    '10:20'
  );
  assert.equal(unapprovedTick.completedTasks.length, 0);
  const stillPending = coordinator.getPendingProposals().find((p) => p.id === task.id);
  assert.ok(stillPending);
  assert.equal(stillPending.progress, 0);

  // World Owner rejection cancels cleanly
  const rejectRes = coordinator.rejectTask(task.id, 1, '10:25');
  assert.equal(rejectRes.ok, true);
  assert.equal(
    coordinator.getPendingProposals().some((p) => p.id === task.id),
    false
  );
  assert.equal(coordinator.getActiveTasks().length, 0);
});

// 4. Real physical task execution lifecycle (assigned -> in_progress -> completed)
runTest('Approved tasks progress only when assigned NPC reaches site and complete realistically', () => {
  const coordinator = new VillageTaskCoordinator();
  const state = { ...DEFAULT_VILLAGE_DYNAMIC_STATE };

  const submitted = coordinator.submitTask({
    leader: 'mayor',
    actionId: 'build_houses',
    title: 'Build North Meadow Cottage',
    description: 'Construct expansion cottage 1',
    params: { addHouses: 1, targetBuiltHouses: 1 },
    villageState: state,
    day: 1,
    time: '11:00',
    ownerApproved: false,
  });
  const taskId = submitted.task!.id;

  // World Owner approves the proposal
  const approved = coordinator.approveTask(taskId, state, 1, '11:02');
  assert.equal(approved.ok, true);
  assert.equal(coordinator.getActiveTasks()[0].status, 'assigned');
  assert.equal(coordinator.getActiveConstructionPlotIndex(), 0);

  const active = coordinator.getActiveTasks()[0];

  // While Garrick is far away (walking), progress stays 0
  coordinator.update(
    5,
    { villager_builder_1: { x: active.targetX + 20, z: active.targetZ + 20 } },
    state,
    'sunny',
    1,
    '11:04'
  );
  assert.equal(coordinator.getActiveTasks()[0].status, 'assigned');
  assert.equal(coordinator.getActiveTasks()[0].progress, 0);

  // Once Garrick reaches site, task enters in_progress and advances partially
  coordinator.update(
    6,
    { villager_builder_1: { x: active.targetX + 0.5, z: active.targetZ + 0.5 } },
    state,
    'sunny',
    1,
    '11:06'
  );
  const midTask = coordinator.getActiveTasks()[0];
  assert.equal(midTask.status, 'in_progress');
  assert.ok(midTask.progress > 0.25 && midTask.progress < 1);

  // Continue work on-site until finished
  const finishRes = coordinator.update(
    12,
    { villager_builder_1: { x: active.targetX, z: active.targetZ } },
    state,
    'sunny',
    1,
    '11:10'
  );
  assert.equal(finishRes.completedTasks.length, 1);
  assert.equal(finishRes.completedTasks[0].status, 'completed');
  assert.equal(coordinator.getActiveTasks().length, 0);
  assert.equal(coordinator.getActiveConstructionPlotIndex(), null);
  assert.equal(coordinator.getCompletedTasks().length, 1);
});

// 5. Phase 6 Order Registry & backward-compatible World Save v3 serialization
runTest('Phase 6 order parser & v2->v3 save migration preserve all world and civilization data', () => {
  const harvestOrder = analyzeWorldOwnerOrder('mayor', 'Mayor, boost our village food harvest.');
  assert.equal(harvestOrder.proposal?.actionId, 'boost_food_harvest');

  const tradeOrder = analyzeWorldOwnerOrder('mayor', 'Mayor, prepare a marketplace trade event.');
  assert.equal(tradeOrder.proposal?.actionId, 'prepare_trade_event');

  const sweepOrder = analyzeWorldOwnerOrder(
    'commander',
    'Commander, run a perimeter security sweep.'
  );
  assert.equal(sweepOrder.proposal?.actionId, 'security_response_sweep');

  // Backward-compatible v2 save parsing
  const legacyV2 = JSON.stringify({
    version: 2,
    regionId: 'village',
    playerX: 1.5,
    playerZ: 6.0,
    playerYaw: 0,
    health: 95,
    discoveredRelicIds: ['relic_1'],
    activatedInteractableIds: ['dungeon_exit_door'],
    dungeonExitOpen: true,
    worldTimeMinutes: 900,
    worldDayCount: 3,
    weatherType: 'rain',
    weatherAutoCycle: true,
    villageState: {
      builtHouses: 2,
      marketplaceUpgraded: true,
      guardPost: 'north_gate',
      stormWatchActive: false,
    },
    savedAt: 1700000000000,
  });
  const upgraded = parseWorldProgressJson(legacyV2);
  assert.ok(upgraded);
  assert.equal(upgraded.version, 4);
  assert.equal(upgraded.villageState.builtHouses, 2);
  assert.equal(upgraded.villageState.guardPost, 'north_gate');

  // Full v3 civilization save/restore roundtrip
  const coordA = new VillageTaskCoordinator();
  coordA.submitTask({
    leader: 'mayor',
    actionId: 'boost_food_harvest',
    title: 'Boost Village Food Harvest',
    description: 'Harvest food',
    villageState: DEFAULT_VILLAGE_DYNAMIC_STATE,
    day: 2,
    time: '09:15',
    ownerApproved: true,
  });
  const exported = coordA.exportState([
    {
      id: 'villager_farmer_1',
      x: -11.5,
      z: 25.5,
      needs: { energy: 82, workSatisfaction: 79, social: 74 },
      currentActivity: 'Harvesting crops',
    },
  ]);

  const v3Json = JSON.stringify({
    version: 3,
    regionId: 'village',
    playerX: 0,
    playerZ: 4,
    playerYaw: 0,
    health: 100,
    discoveredRelicIds: [],
    activatedInteractableIds: [],
    dungeonExitOpen: true,
    worldTimeMinutes: 555,
    worldDayCount: 2,
    weatherType: 'sunny',
    weatherAutoCycle: true,
    villageState: DEFAULT_VILLAGE_DYNAMIC_STATE,
    civilizationState: exported,
    savedAt: Date.now(),
  });

  const parsedV3 = parseWorldProgressJson(v3Json);
  assert.ok(parsedV3?.civilizationState);
  const coordB = new VillageTaskCoordinator();
  coordB.restoreState(parsedV3!.civilizationState);
  assert.equal(coordB.getActiveTasks().length, 1);
  assert.equal(coordB.getActiveTasks()[0].actionId, 'boost_food_harvest');
});

// 6. Headless 3D NPC rigs & visible leaders verification
runTest('Mayor Aldric, Commander Lyra, and 10 autonomous villagers initialize cleanly in 3D', () => {
  const tracker = new ResourceTracker();
  const mayor = new MayorCharacter(tracker);
  const commander = new CommanderCharacter(tracker);
  const villagers = new DummyVillagerSystem(tracker, 'high');
  const coordinator = new VillageTaskCoordinator();

  assert.equal(mayor.root.visible, true);
  assert.equal(commander.root.visible, true);
  assert.equal(villagers.interactables.length, 10);

  // Simulate several ticks at evening dusk + night
  for (let i = 0; i < 20; i++) {
    mayor.update(0.05, 0, 4);
    commander.update(0.05, 0, 4);
    villagers.update(0.05, 0, 4, 0.35, 18.75, 'sunny', '18:45', coordinator);
  }

  const snaps = villagers.getVillagerSnapshots();
  assert.equal(snaps.length, 10);
  for (const s of snaps) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z));
  }

  // Quality scaling preserves core roles on performance preset
  villagers.applyQuality('performance');
  const perfSnaps = villagers.getVillagerSnapshots();
  assert.equal(perfSnaps.length, 6);
  const perfRoles = new Set(perfSnaps.map((s) => s.role));
  assert.ok(perfRoles.has('farmer'));
  assert.ok(perfRoles.has('merchant'));
  assert.ok(perfRoles.has('blacksmith'));
  assert.ok(perfRoles.has('builder'));
  assert.ok(perfRoles.has('guard'));

  tracker.disposeAll();
});

console.log('\nALL PHASE 6 LIVING CIVILIZATION TESTS PASSED.');
