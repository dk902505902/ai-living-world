import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import { GraphicsQuality } from '../rendering/GraphicsConfig';
import { InteractableSceneObject } from '../world/DungeonBuilder';
import { VILLAGER_STATIONS } from '../world/regions/VillageMapData';
import { CharacterAnimState, CharacterRigBase, CharacterRigStyle } from './CharacterRigBase';

export type VillagerRole =
  | 'farmer'
  | 'merchant'
  | 'blacksmith'
  | 'guard'
  | 'builder'
  | 'villager';

export interface VillagerBlueprint {
  id: string;
  name: string;
  role: VillagerRole;
  roleLabel: string;
  route: string[];
  workState: CharacterAnimState;
  greetings: string[];
  style: CharacterRigStyle;
}

export interface VillagePopulationSummary {
  totalVillagers: number;
  activeVillagers: number;
  roleCounts: Record<VillagerRole, number>;
  mayorLocation: string;
  commanderLocation: string;
  recentActivity: string;
}

const ACTIVE_COUNT_BY_QUALITY: Record<GraphicsQuality, number> = {
  high: 10,
  balanced: 7,
  performance: 5,
};

const VILLAGER_BLUEPRINTS: VillagerBlueprint[] = [
  {
    id: 'villager_farmer_1',
    name: 'Bram',
    role: 'farmer',
    roleLabel: 'Farmer',
    route: ['farm_plot', 'marketplace_south', 'gathering_well'],
    workState: 'work',
    greetings: [
      'Good soil this season! Bring word to Mayor Aldric if you need larger grain stores.',
      'Morning! The road from the Whispering Forest has been quiet today.',
    ],
    style: {
      bodyType: 'male',
      skinColor: 0xdca984,
      hairColor: 0x5c3e28,
      tunicColor: 0x5d7244,
      accentColor: 0x9b794a,
      pantsColor: 0x45392e,
      bootColor: 0x3a281d,
      hatType: 'straw',
    },
  },
  {
    id: 'villager_farmer_2',
    name: 'Tessa',
    role: 'farmer',
    roleLabel: 'Farmer',
    route: ['farm_plot', 'town_square', 'gathering_well'],
    workState: 'work',
    greetings: [
      'Fresh turnips and herbs straight from the south garden!',
      'Rain helps the crops, though we hurry indoors when thunder rolls.',
    ],
    style: {
      bodyType: 'female',
      skinColor: 0xe6bc9c,
      hairColor: 0x875534,
      tunicColor: 0x6f7f48,
      accentColor: 0xb99a5f,
      pantsColor: 0x4a3d33,
      bootColor: 0x3b2a20,
      hairStyle: 'bun',
    },
  },
  {
    id: 'villager_merchant_1',
    name: 'Oren',
    role: 'merchant',
    roleLabel: 'Merchant',
    route: ['marketplace_west', 'marketplace_south', 'town_square'],
    workState: 'talk',
    greetings: [
      'Welcome to Oakridge Marketplace! Fine spices, cloth, and travel lanterns.',
      'Trade is steady when the forest road stays clear of trouble.',
    ],
    style: {
      bodyType: 'male',
      skinColor: 0xd8a682,
      hairColor: 0x3d2e28,
      tunicColor: 0x8a3d36,
      accentColor: 0xd4a448,
      pantsColor: 0x352c2b,
      bootColor: 0x2f2119,
      hatType: 'cap',
    },
  },
  {
    id: 'villager_merchant_2',
    name: 'Mira',
    role: 'merchant',
    roleLabel: 'Merchant',
    route: ['marketplace_south', 'town_hall_steps', 'marketplace_west'],
    workState: 'talk',
    greetings: [
      'I just delivered our weekly ledger to Mayor Aldric at Town Hall.',
      'Looking for supplies? The market stalls are open from dawn till dusk.',
    ],
    style: {
      bodyType: 'female',
      skinColor: 0xe4ba99,
      hairColor: 0x2d2424,
      tunicColor: 0x36646e,
      accentColor: 0xd5b162,
      pantsColor: 0x302c32,
      bootColor: 0x33241c,
      hairStyle: 'bun',
    },
  },
  {
    id: 'villager_blacksmith_1',
    name: 'Doran',
    role: 'blacksmith',
    roleLabel: 'Blacksmith',
    route: ['blacksmith_forge', 'town_square', 'blacksmith_forge'],
    workState: 'work',
    greetings: [
      'The forge burns hot! Keeping Commander Lyra’s spears sharp and hinges oiled.',
      'Nothing beats good ironwork when winter frost creeps into the valley.',
    ],
    style: {
      bodyType: 'male',
      heightScale: 1.06,
      skinColor: 0xd4a17e,
      hairColor: 0x2c2624,
      tunicColor: 0x4b423f,
      accentColor: 0x7c5a3e,
      pantsColor: 0x2d2a2d,
      bootColor: 0x261c17,
      hasBeard: true,
      heldProp: 'hammer',
    },
  },
  {
    id: 'villager_guard_1',
    name: 'Guard Henrik',
    role: 'guard',
    roleLabel: 'Village Guard',
    route: ['south_gate_watch', 'town_square', 'commander_post'],
    workState: 'idle',
    greetings: [
      'South Gate is secure, World Owner. All travelers from Whispering Forest accounted for.',
      'Commander Lyra keeps our watch rotations disciplined and alert.',
    ],
    style: {
      bodyType: 'male',
      skinColor: 0xdfb28f,
      hairColor: 0x4d3a2c,
      tunicColor: 0x6c242c,
      accentColor: 0xc29848,
      pantsColor: 0x2c303a,
      bootColor: 0x2b1f1a,
      armorMetalColor: 0x8d97a6,
      hatType: 'helm',
      heldProp: 'spear',
    },
  },
  {
    id: 'villager_guard_2',
    name: 'Guard Freya',
    role: 'guard',
    roleLabel: 'Village Guard',
    route: ['north_gate_watch', 'town_hall_steps', 'commander_post'],
    workState: 'idle',
    greetings: [
      'Northern perimeter is clear. Report to Commander Lyra if you want new patrol priorities.',
      'Stay warm if the snow rolls in—the lanterns stay lit all night.',
    ],
    style: {
      bodyType: 'female',
      skinColor: 0xe6be9e,
      hairColor: 0x7c4f2b,
      tunicColor: 0x6c242c,
      accentColor: 0xc29848,
      pantsColor: 0x2c303a,
      bootColor: 0x2b1f1a,
      armorMetalColor: 0x8d97a6,
      hatType: 'helm',
      heldProp: 'spear',
    },
  },
  {
    id: 'villager_builder_1',
    name: 'Garrick',
    role: 'builder',
    roleLabel: 'Builder',
    route: ['builder_yard', 'town_hall_steps', 'blacksmith_forge'],
    workState: 'work',
    greetings: [
      'Seasoned oak beams stacked and ready whenever Mayor Aldric plans new cottages.',
      'We patched the Town Hall roof just before the last storm.',
    ],
    style: {
      bodyType: 'male',
      skinColor: 0xd9a784,
      hairColor: 0x5c4635,
      tunicColor: 0x7c5d3f,
      accentColor: 0xb18c53,
      pantsColor: 0x3b3532,
      bootColor: 0x35261c,
      heldProp: 'hammer',
    },
  },
  {
    id: 'villager_citizen_1',
    name: 'Elara',
    role: 'villager',
    roleLabel: 'Villager',
    route: ['gathering_well', 'town_square', 'marketplace_west'],
    workState: 'talk',
    greetings: [
      'It feels safer knowing the ancient dungeon road is watched and Oakridge is growing.',
      'The town square fountain looks wonderful at sunset.',
    ],
    style: {
      bodyType: 'female',
      skinColor: 0xe9c3a4,
      hairColor: 0x4b3326,
      tunicColor: 0x4f6488,
      accentColor: 0xc7a76c,
      pantsColor: 0x3c3742,
      bootColor: 0x34261e,
      hairStyle: 'bun',
    },
  },
  {
    id: 'villager_citizen_2',
    name: 'Rowan',
    role: 'villager',
    roleLabel: 'Villager',
    route: ['town_square', 'gathering_well', 'town_hall_steps'],
    workState: 'idle',
    greetings: [
      'Greetings! Oakridge is small now, but everyone pitches in to keep it lively.',
      'Have you spoken with Mayor Aldric and Commander Lyra yet?',
    ],
    style: {
      bodyType: 'male',
      skinColor: 0xe1b593,
      hairColor: 0x6b4f34,
      tunicColor: 0x546858,
      accentColor: 0xb4965b,
      pantsColor: 0x383330,
      bootColor: 0x33241b,
    },
  },
];

interface VillagerAgent {
  blueprint: VillagerBlueprint;
  rig: CharacterRigBase;
  interactable: InteractableSceneObject;
  x: number;
  z: number;
  yaw: number;
  routeIndex: number;
  state: 'walk' | 'work' | 'talk' | 'rest';
  stateTimer: number;
  speed: number;
  greetingIndex: number;
  active: boolean;
}

/**
 * Lightweight zero-API-cost autonomous village population system.
 * Villagers walk between Oakridge landmarks, perform role animations, rest,
 * and deliver quick predefined greetings when the player interacts with them.
 */
export class DummyVillagerSystem {
  readonly root = new THREE.Group();
  readonly interactables: InteractableSceneObject[] = [];
  private readonly agents: VillagerAgent[] = [];
  private activeCount = 7;

  constructor(tracker: ResourceTracker, initialQuality: GraphicsQuality) {
    this.root.name = 'OakridgeDummyVillagers';

    VILLAGER_BLUEPRINTS.forEach((bp, idx) => {
      const rig = new CharacterRigBase(bp.style, tracker);
      const startStation = VILLAGER_STATIONS[bp.route[0]] ?? VILLAGER_STATIONS.town_square;
      const offsetAngle = idx * 1.15;
      const startX = startStation.x + Math.cos(offsetAngle) * 1.1;
      const startZ = startStation.z + Math.sin(offsetAngle) * 1.1;

      rig.root.name = `Villager_${bp.id}`;
      rig.root.position.set(startX, 0, startZ);
      rig.root.rotation.y = startStation.facingYaw;
      this.root.add(rig.root);

      const interactable: InteractableSceneObject = {
        def: {
          id: bp.id,
          type: 'npc',
          title: `${bp.name} (${bp.roleLabel})`,
          actionLabel: 'Greet',
          discoveredText: bp.greetings[0],
          x: startX,
          z: startZ,
          radius: 0.45,
          interactRange: 2.8,
          isRelic: false,
        },
        group: rig.root,
        activated: false,
      };
      this.interactables.push(interactable);

      this.agents.push({
        blueprint: bp,
        rig,
        interactable,
        x: startX,
        z: startZ,
        yaw: startStation.facingYaw,
        routeIndex: 0,
        state: idx % 2 === 0 ? 'work' : 'walk',
        stateTimer: 3.5 + (idx % 4) * 2.2,
        speed: 1.45 + (idx % 3) * 0.18,
        greetingIndex: 0,
        active: true,
      });
    });

    this.applyQuality(initialQuality);
  }

  applyQuality(quality: GraphicsQuality): void {
    this.activeCount = ACTIVE_COUNT_BY_QUALITY[quality];
    this.agents.forEach((agent, idx) => {
      agent.active = idx < this.activeCount;
      agent.rig.root.visible = agent.active;
      // Push inactive villagers out of interaction reach cleanly
      if (!agent.active) {
        agent.interactable.def.x = 9999;
        agent.interactable.def.z = 9999;
      } else {
        agent.interactable.def.x = agent.x;
        agent.interactable.def.z = agent.z;
      }
    });
  }

  triggerVillagerGreeting(villagerId: string): { title: string; message: string } | null {
    const agent = this.agents.find((a) => a.blueprint.id === villagerId && a.active);
    if (!agent) return null;
    const greetings = agent.blueprint.greetings;
    const msg = greetings[agent.greetingIndex % greetings.length];
    agent.greetingIndex += 1;
    agent.state = 'talk';
    agent.stateTimer = 4.2;
    return {
      title: `${agent.blueprint.name} · ${agent.blueprint.roleLabel}`,
      message: msg,
    };
  }

  getPopulationSummary(mayorLocation: string, commanderLocation: string): VillagePopulationSummary {
    const roleCounts: Record<VillagerRole, number> = {
      farmer: 0,
      merchant: 0,
      blacksmith: 0,
      guard: 0,
      builder: 0,
      villager: 0,
    };

    let walking = 0;
    let working = 0;
    for (const agent of this.agents) {
      if (!agent.active) continue;
      roleCounts[agent.blueprint.role] += 1;
      if (agent.state === 'walk') walking += 1;
      else if (agent.state === 'work') working += 1;
    }

    return {
      totalVillagers: this.agents.length,
      activeVillagers: this.activeCount,
      roleCounts,
      mayorLocation,
      commanderLocation,
      recentActivity: `${working} working at stations, ${walking} walking village lanes`,
    };
  }

  update(dt: number, playerX: number, playerZ: number, nightFactor = 0): void {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.active) continue;

      const dxP = playerX - a.x;
      const dzP = playerZ - a.z;
      const distP = Math.hypot(dxP, dzP);

      // Pause politely when player stands right next to the villager
      if (distP < 2.25) {
        this.turnAgent(a, Math.atan2(dxP, dzP), dt);
        a.rig.updateAnimation(dt, 'talk', 0);
        continue;
      }

      if (a.state === 'walk') {
        const stationId = a.blueprint.route[a.routeIndex];
        const station = VILLAGER_STATIONS[stationId] ?? VILLAGER_STATIONS.town_square;
        // Slight per-agent spread around station so villagers don't stack
        const spreadAngle = i * 1.3;
        const targetX = station.x + Math.cos(spreadAngle) * 1.15;
        const targetZ = station.z + Math.sin(spreadAngle) * 1.15;

        const dx = targetX - a.x;
        const dz = targetZ - a.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.3) {
          a.state = nightFactor > 0.65 && a.blueprint.role !== 'guard' ? 'rest' : 'work';
          a.stateTimer = 5.0 + (i % 4) * 2.5;
          this.turnAgent(a, station.facingYaw, dt * 2);
        } else {
          const step = Math.min(dist, a.speed * dt);
          a.x += (dx / dist) * step;
          a.z += (dz / dist) * step;
          this.turnAgent(a, Math.atan2(dx, dz), dt);
          a.rig.root.position.set(a.x, 0, a.z);
          a.interactable.def.x = a.x;
          a.interactable.def.z = a.z;
        }
        a.rig.updateAnimation(dt, 'walk', 0.72);
      } else {
        a.stateTimer -= dt;
        if (a.stateTimer <= 0) {
          a.routeIndex = (a.routeIndex + 1) % a.blueprint.route.length;
          a.state = 'walk';
        }
        const anim: CharacterAnimState =
          a.state === 'work'
            ? a.blueprint.workState
            : a.state === 'talk'
              ? 'talk'
              : 'idle';
        a.rig.updateAnimation(dt, anim, 0);
      }
    }
  }

  private turnAgent(agent: VillagerAgent, desiredYaw: number, dt: number): void {
    let delta = desiredYaw - agent.yaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    agent.yaw += delta * Math.min(1, dt * 5.0);
    agent.rig.root.rotation.y = agent.yaw;
  }
}
