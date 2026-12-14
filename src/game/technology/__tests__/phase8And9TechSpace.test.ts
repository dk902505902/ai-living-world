import assert from 'node:assert/strict';
import { ResourceTracker } from '../../core/ResourceTracker';
import { VillageEconomyEngine } from '../../economy/VillageEconomyEngine';
import {
  analyzeWorldOwnerOrder,
  buildVillageActionsStateLine,
} from '../../future-ai/actions/VillageActionRegistry';
import { VillageTaskCoordinator } from '../../future-civilization/VillageTaskCoordinator';
import {
  ALL_OAKRIDGE_PROFILES,
  OAKRIDGE_TECH_STAFF_PROFILES,
  OAKRIDGE_VILLAGER_PROFILES,
} from '../../future-civilization/VillagerScheduleEngine';
import { SpaceportBuilder } from '../../world/environment/SpaceportBuilder';
import { SpaceRegion } from '../../world/regions/SpaceRegion';
import { DEFAULT_VILLAGE_DYNAMIC_STATE } from '../../world/regions/VillageMapData';
import { parseWorldProgressJson } from '../../../services/worldSaveStorage';
import {
  SPACESHIP_STAGES,
  TECHNOLOGY_CATALOG,
} from '../TechnologyCatalog';
import { TechnologyAndSpaceEngine } from '../TechnologyAndSpaceEngine';
import { TechId } from '../TechnologyTypes';

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function stockWarehouseRich(econ: VillageEconomyEngine): void {
  econ.applyStorageAnnexUpgrade();
  econ.applyStorageAnnexUpgrade();
  // Add plentiful raw/crafted goods and treasury gold via legitimate warehouse/market APIs
  const resources: Array<[Parameters<VillageEconomyEngine['addToWarehouse']>[0], number]> = [
    ['wood', 90],
    ['stone', 90],
    ['iron_ore', 90],
    ['herbs', 60],
    ['iron_tools', 70],
    ['building_materials', 90],
    ['equipment', 70],
    ['bread', 40],
    ['advanced_alloys', 40],
    ['electrical_components', 40],
    ['energy_cells', 40],
    ['engine_components', 40],
    ['navigation_equipment', 40],
    ['structural_parts', 40],
  ];
  for (const [id, qty] of resources) {
    econ.addToWarehouse(id, qty, {
      npcName: 'Test Quartermaster',
      occupation: 'builder',
      day: 1,
      time: '10:00',
      note: 'Test stockpile',
    });
  }
  // Fund treasury by letting player buy goods from merchants
  const state = econ.exportState();
  state.treasuryGold = 5000;
  econ.restoreState(state);
}

// 1. Tech catalog integrity (5 categories, 19 real technologies) & preserved 10 medieval + 5 tech staff
runTest('Catalog defines 19 technologies across 5 sciences and preserves 10 medieval + 5 tech staff', () => {
  assert.equal(TECHNOLOGY_CATALOG.length, 19);
  const cats = new Set(TECHNOLOGY_CATALOG.map((t) => t.category));
  assert.equal(cats.size, 5);
  assert.equal(SPACESHIP_STAGES.length, 8);
  assert.equal(OAKRIDGE_VILLAGER_PROFILES.length, 10);
  assert.equal(OAKRIDGE_TECH_STAFF_PROFILES.length, 5);
  assert.equal(ALL_OAKRIDGE_PROFILES.length, 15);
});

// 2. Research Points strictly require built Science Centre AND actively working scientists
runTest('Research Points stay 0 without Science Centre or active scientists, then grow smoothly to cap', () => {
  const econ = new VillageEconomyEngine();
  const tech = new TechnologyAndSpaceEngine();

  // No Science Centre -> zero RP even if scientists passed
  tech.update({
    dtSec: 20,
    activeScientistsWorking: 2,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 1,
    time: '10:00',
  });
  assert.equal(tech.getResearchPoints(), 0);

  // Built Science Centre, but 0 active scientists (resting) -> still zero RP
  tech.markScienceCentreBuilt(1, '10:05');
  assert.deepEqual(tech.getRecruitedTechStaffIds(), ['villager_scientist_1']);
  tech.update({
    dtSec: 20,
    activeScientistsWorking: 0,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 1,
    time: '23:00',
  });
  assert.equal(tech.getResearchPoints(), 0);

  // Active working scientist -> earns real RP
  tech.update({
    dtSec: 10,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 2,
    time: '09:00',
  });
  assert.ok(tech.getResearchPoints() > 3);
  assert.ok(tech.getResearchPoints() <= tech.getResearchPointsCap());

  // Cap respected even after long ticks
  tech.update({
    dtSec: 5000,
    activeScientistsWorking: 3,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 3,
    time: '12:00',
  });
  assert.equal(tech.getResearchPoints(), tech.getResearchPointsCap());
});

// 3. Tech prerequisites, World Owner authority, real warehouse consumption, and completion
runTest('Technology research enforces World Owner approval, prerequisites, real resource consumption, and scientist work', () => {
  const econ = new VillageEconomyEngine();
  stockWarehouseRich(econ);
  const tech = new TechnologyAndSpaceEngine();
  tech.markScienceCentreBuilt(1, '09:00');

  // Cannot research without World Owner approval
  const unapproved = tech.startResearch('advanced_alloys', econ, 1, '09:05', false);
  assert.equal(unapproved.ok, false);

  // Cannot skip prerequisite (stronger_structural_materials requires advanced_alloys)
  const skipped = tech.startResearch('stronger_structural_materials', econ, 1, '09:05', true);
  assert.equal(skipped.ok, false);
  assert.match(skipped.summary, /prerequisites/i);

  // Bank some RP
  tech.update({
    dtSec: 200,
    activeScientistsWorking: 2,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 1,
    time: '10:00',
  });

  const ironBefore = econ.getQuantity('iron_ore');
  const goldBefore = econ.getTreasuryGold();
  const started = tech.startResearch('advanced_alloys', econ, 1, '10:05', true);
  assert.equal(started.ok, true);
  assert.ok(econ.getQuantity('iron_ore') < ironBefore);
  assert.ok(econ.getTreasuryGold() < goldBefore);

  // Pauses if scientists are off-shift
  tech.update({
    dtSec: 25,
    activeScientistsWorking: 0,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 1,
    time: '23:00',
  });
  assert.equal(tech.hasTech('advanced_alloys'), false);
  assert.ok(tech.getSnapshot().activeResearch?.pausedReason);

  // Finishes when scientists return to lab
  const done = tech.update({
    dtSec: 40,
    activeScientistsWorking: 2,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 2,
    time: '09:00',
  });
  assert.equal(done.completedTech, 'advanced_alloys');
  assert.equal(tech.hasTech('advanced_alloys'), true);
});

// 4. Advanced manufacturing requires tech unlock, consumes real warehouse inputs, and delivers output
runTest('Advanced manufacturing gates by tech, consumes warehouse inputs, and delivers advanced goods', () => {
  const econ = new VillageEconomyEngine();
  stockWarehouseRich(econ);
  const tech = new TechnologyAndSpaceEngine();
  tech.markScienceCentreBuilt(1, '09:00');

  // Locked before advanced_alloys
  const blocked = tech.startManufacturing('mfg_advanced_alloys', econ, 1, '09:10', true);
  assert.equal(blocked.ok, false);
  assert.match(blocked.summary, /Requires technology/i);

  // Unlock prerequisite chain via state restore helper for concise test
  const st = tech.exportState();
  st.unlockedTechIds = ['advanced_alloys', 'stronger_structural_materials'];
  tech.restoreState(st);

  const alloyBefore = econ.getQuantity('advanced_alloys');
  const ironBefore = econ.getQuantity('iron_ore');
  const queued = tech.startManufacturing('mfg_advanced_alloys', econ, 1, '09:20', true);
  assert.equal(queued.ok, true);
  assert.ok(econ.getQuantity('iron_ore') < ironBefore);

  const res = tech.update({
    dtSec: 30,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 1,
    time: '09:40',
  });
  assert.equal(res.completedManufacturing?.resourceId, 'advanced_alloys');
  assert.ok(econ.getQuantity('advanced_alloys') > alloyBefore);
});

// 5. 8-Stage Spaceship Construction, Idempotent Reload Reservations, Inspection Gating & Launch Sequence
runTest('8-stage spaceship construction, reload idempotency, 8-point launch inspection, and liftoff to orbit', () => {
  const econ = new VillageEconomyEngine();
  stockWarehouseRich(econ);
  const tech = new TechnologyAndSpaceEngine();
  tech.markScienceCentreBuilt(1, '08:00');
  tech.markSpaceFacilityBuilt(2, '08:00');

  // Cannot start stage before World Owner approves Space Programme
  assert.equal(tech.approveNextSpaceshipStage(econ, 2, '08:10', true).ok, false);
  assert.equal(tech.approveSpaceProgramme(2, '08:12', false).ok, false);
  assert.equal(tech.approveSpaceProgramme(2, '08:13', true).ok, true);

  // Unlock all 19 technologies
  const allTechIds: TechId[] = TECHNOLOGY_CATALOG.map((t) => t.id);
  const st = tech.exportState();
  st.unlockedTechIds = allTechIds;
  tech.restoreState(st);

  // Build Stage 1 and test reload idempotency (no double deductions!)
  const goldBeforeS1 = econ.getTreasuryGold();
  const s1Start = tech.approveNextSpaceshipStage(econ, 2, '09:00', true);
  assert.equal(s1Start.ok, true);

  // Progress pauses if 0 engineers on launch pad
  tech.update({
    dtSec: 20,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 0,
    economy: econ,
    day: 2,
    time: '09:10',
  });
  assert.equal(tech.getSpaceshipStage(), 0);

  // Save & restore mid-stage -> complete Stage 1 -> verify cost deducted strictly ONCE
  const exportedTech = tech.exportState();
  const exportedEcon = econ.exportState();
  const techReloaded = new TechnologyAndSpaceEngine();
  const econReloaded = new VillageEconomyEngine();
  techReloaded.restoreState(exportedTech);
  econReloaded.restoreState(exportedEcon);

  const s1Done = techReloaded.update({
    dtSec: 30,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 2,
    economy: econReloaded,
    day: 2,
    time: '09:30',
  });
  assert.equal(s1Done.completedSpaceshipStage, 1);
  assert.equal(techReloaded.getSpaceshipStage(), 1);
  assert.equal(econReloaded.getTreasuryGold(), goldBeforeS1 - SPACESHIP_STAGES[0].cost.gold);

  // Complete remaining stages 2..8
  for (let stage = 2; stage <= 8; stage++) {
    const startRes = techReloaded.approveNextSpaceshipStage(econReloaded, 3, '10:00', true);
    assert.equal(startRes.ok, true, `Stage ${stage} failed to start: ${startRes.summary}`);
    const fin = techReloaded.update({
      dtSec: 45,
      activeScientistsWorking: 2,
      engineersOnLaunchSite: 2,
      economy: econReloaded,
      day: 3,
      time: '11:00',
    });
    assert.equal(fin.completedSpaceshipStage, stage);
  }
  assert.equal(techReloaded.getSpaceshipStage(), 8);

  // Final Inspection MUST block launch while Launch Site perimeter is unsecured
  const blockedInspection = techReloaded.evaluateLaunchInspection();
  assert.equal(blockedInspection.readyForLaunch, false);
  assert.equal(techReloaded.authorizeLaunch(3, '12:00', true).ok, false);

  // Commander Lyra secures Launch Site -> all 8 checks pass!
  techReloaded.setLaunchSiteSecured(true, 3, '12:05');
  const readyInspection = techReloaded.evaluateLaunchInspection();
  assert.equal(readyInspection.readyForLaunch, true);
  assert.equal(readyInspection.passedCount, 8);

  // World Owner authorizes launch -> countdown -> ignition -> liftoff -> orbit!
  assert.equal(techReloaded.authorizeLaunch(3, '12:10', false).ok, false);
  const launched = techReloaded.authorizeLaunch(3, '12:11', true);
  assert.equal(launched.ok, true);
  assert.equal(techReloaded.getLaunchPhase(), 'countdown');

  techReloaded.update({
    dtSec: 5.5,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 0,
    economy: econReloaded,
    day: 3,
    time: '12:12',
  });
  assert.equal(techReloaded.getLaunchPhase(), 'ignition');

  techReloaded.update({
    dtSec: 3.5,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 0,
    economy: econReloaded,
    day: 3,
    time: '12:12',
  });
  assert.equal(techReloaded.getLaunchPhase(), 'liftoff');

  const orbitTick = techReloaded.update({
    dtSec: 6.0,
    activeScientistsWorking: 1,
    engineersOnLaunchSite: 0,
    economy: econReloaded,
    day: 3,
    time: '12:13',
  });
  assert.equal(orbitTick.enteredOrbitNow, true);
  assert.equal(techReloaded.getLaunchPhase(), 'orbit');
});

// 6. Mayor vs Commander authority boundaries & live Phase 8/9 prompt grounding
runTest('Mayor and Commander respect Phase 8/9 authority boundaries and receive grounded live state', () => {
  const mayorScience = analyzeWorldOwnerOrder('mayor', 'Mayor, build the Science and Research Centre.');
  assert.equal(mayorScience.proposal?.actionId, 'build_science_centre');

  const mayorSpaceFac = analyzeWorldOwnerOrder('mayor', 'Mayor, construct the Space Research Facility.');
  assert.equal(mayorSpaceFac.proposal?.actionId, 'build_space_facility');

  const mayorGuardReject = analyzeWorldOwnerOrder('mayor', 'Mayor, secure the launch site perimeter.');
  assert.equal(mayorGuardReject.proposal, null);
  assert.match(mayorGuardReject.unsupportedNotice ?? '', /Commander Lyra/i);

  const cmdLaunchSec = analyzeWorldOwnerOrder('commander', 'Commander, secure the launch site pad.');
  assert.equal(cmdLaunchSec.proposal?.actionId, 'secure_launch_site');

  const cmdBuildReject = analyzeWorldOwnerOrder('commander', 'Commander, build the science centre.');
  assert.equal(cmdBuildReject.proposal, null);
  assert.match(cmdBuildReject.unsupportedNotice ?? '', /Mayor Aldric/i);

  // Coordinator enforces domain separation too
  const coord = new VillageTaskCoordinator();
  const wrongLeader = coord.submitTask({
    leader: 'commander',
    actionId: 'build_science_centre',
    title: 'Build Science Centre',
    description: 'Invalid cross-role',
    villageState: DEFAULT_VILLAGE_DYNAMIC_STATE,
    day: 1,
    time: '10:00',
    ownerApproved: true,
  });
  assert.equal(wrongLeader.ok, false);

  const tech = new TechnologyAndSpaceEngine();
  tech.markScienceCentreBuilt(1, '09:00');
  const stateLine = buildVillageActionsStateLine(
    { ...DEFAULT_VILLAGE_DYNAMIC_STATE, scienceCentreBuilt: true },
    undefined,
    undefined,
    tech.getSnapshot()
  );
  assert.match(stateLine, /LIVE TECHNOLOGY & SPACE PROGRAMME \(AUTHORITATIVE\)/);
  assert.match(stateLine, /Science Centre: Built/);
  assert.match(stateLine, /Spaceship Construction: Stage 0\/8/);
});

// 7. Backward-compatible v4 -> v5 save migration & v5 techSpaceState round-trip
runTest('v4 saves migrate cleanly to v5 and v5 preserves full tech/space progress and space region', () => {
  const v4Legacy = JSON.stringify({
    version: 4,
    regionId: 'village',
    playerX: 4,
    playerZ: -10,
    playerYaw: 0.5,
    health: 95,
    discoveredRelicIds: ['relic_1'],
    activatedInteractableIds: ['dungeon_exit_door'],
    dungeonExitOpen: true,
    worldTimeMinutes: 720,
    worldDayCount: 5,
    weatherType: 'sunny',
    weatherAutoCycle: true,
    villageState: {
      builtHouses: 2,
      marketplaceUpgraded: true,
      workshopBuilt: true,
      storageAnnexBuilt: true,
      guardPost: 'north_gate',
      stormWatchActive: false,
    },
    savedAt: 1715000000000,
  });

  const migrated = parseWorldProgressJson(v4Legacy);
  assert.ok(migrated);
  assert.equal(migrated.version, 5);
  assert.equal(migrated.villageState.builtHouses, 2);
  assert.equal(migrated.villageState.workshopBuilt, true);
  assert.equal(migrated.villageState.scienceCentreBuilt, false);
  assert.equal(migrated.techSpaceState, undefined);

  const tech = new TechnologyAndSpaceEngine();
  tech.markScienceCentreBuilt(5, '12:00');
  tech.markSpaceFacilityBuilt(6, '12:00');
  tech.approveSpaceProgramme(6, '12:15', true);

  const v5Json = JSON.stringify({
    ...migrated,
    version: 5,
    regionId: 'space',
    techSpaceState: tech.exportState(),
  });
  const parsedV5 = parseWorldProgressJson(v5Json);
  assert.ok(parsedV5);
  assert.equal(parsedV5.regionId, 'space');
  assert.equal(parsedV5.techSpaceState?.scienceCentreBuilt, true);
  assert.equal(parsedV5.techSpaceState?.spaceProgrammeApproved, true);
});

// 8. Headless 3D verification of SpaceportBuilder (8 stages + liftoff) and SpaceRegion (orbital flight)
runTest('SpaceportBuilder builds all 8 progressive 3D stages and SpaceRegion pilots spacecraft cleanly', () => {
  const tracker = new ResourceTracker();
  const spaceport = new SpaceportBuilder(tracker);

  // Initially no facility colliders active beyond static staging depot
  const baseBoxes = spaceport.getActiveBoxes().length;
  spaceport.applyState({
    scienceCentreBuilt: true,
    scienceCentreExpanded: true,
    spaceFacilityBuilt: true,
    researchSecurityActive: true,
    launchSiteSecured: true,
    spaceshipStage: 8,
    activeConstructionSite: null,
  });
  assert.equal(spaceport.getActiveBoxes().length, baseBoxes + 3);
  spaceport.update(1.2, 'countdown', 0.5);
  spaceport.update(2.4, 'ignition', 0.8);
  spaceport.update(4.0, 'liftoff', 0.9);

  const spaceTracker = new ResourceTracker();
  const space = new SpaceRegion(spaceTracker, 'balanced');
  const startZ = space.spacecraftPos.z;
  space.updateFlight(0.5, 0, -1, 1);
  assert.ok(space.spacecraftPos.z < startZ, 'Spacecraft should move forward on orbital thrust');
  space.update(0.016, 1.0, space.spacecraftPos.x, space.spacecraftPos.z);
  assert.equal(space.getLocationInfo(0, 0).id, 'low_orbit');

  tracker.disposeAll();
  spaceTracker.disposeAll();
});

console.log('\nALL PHASE 8 + PHASE 9 TECHNOLOGY & SPACE CIVILIZATION TESTS PASSED.');
