import { VillageOrderActionId } from '../future-ai/actions/VillageActionTypes';
import { ScheduleBlock, VillagerOccupation } from '../future-civilization/VillageCivilizationTypes';
import {
  EconomySnapshot,
  EconomyTradeResult,
  MarketTransaction,
  MerchantId,
  MerchantListing,
  MerchantStallSnapshot,
  PlayerInventoryState,
  ProductionStepFeedback,
  ResourceCostBundle,
  ResourceId,
  ResourceReservation,
  ResourceStockEntry,
  SavedEconomyState,
  WarehouseDeliveryRecord,
} from './EconomyTypes';
import {
  ALL_RESOURCE_IDS,
  BASE_CONSTRUCTION_COSTS,
  computeDeterministicPrice,
  FOOD_RESOURCE_IDS,
  MERCHANT_SPECS,
  RESOURCE_BY_ID,
  RESOURCE_CATALOG,
} from './ResourceCatalog';

const STORAGE_ANNEX_CAPACITY_BONUS = 40;
const INITIAL_VILLAGE_TREASURY = 165;
const INITIAL_PLAYER_GOLD = 95;

interface RateEvent {
  elapsedSec: number;
  amount: number;
}

function createZeroItemMap(): Record<ResourceId, number> {
  const map = {} as Record<ResourceId, number>;
  for (const id of ALL_RESOURCE_IDS) {
    map[id] = 0;
  }
  return map;
}

function createInitialPlayerInventory(): PlayerInventoryState {
  const items = createZeroItemMap();
  // Modest adventurer starting pack so players can immediately test both buying and selling
  items.herbs = 4;
  items.iron_ore = 3;
  items.bread = 2;
  items.wood = 4;
  return {
    gold: INITIAL_PLAYER_GOLD,
    items,
  };
}

/**
 * Authoritative deterministic Phase 7 Village Economy Engine.
 * Manages real warehouse stock & capacities, occupation-linked production & consumption,
 * supply/demand marketplace trading, construction resource reservations, and v4 save persistence.
 * Zero external API calls; lightweight for 4 GB Android RAM.
 */
export class VillageEconomyEngine {
  private treasuryGold = INITIAL_VILLAGE_TREASURY;
  private warehouseLevel = 1;
  private workshopBuilt = false;
  private storageAnnexBuilt = false;

  private readonly quantities: Record<ResourceId, number> = createZeroItemMap();
  private readonly capacities: Record<ResourceId, number> = createZeroItemMap();
  private readonly merchantStocks: Record<MerchantId, Record<ResourceId, number>> = {
    merchant_oren: createZeroItemMap(),
    merchant_mira: createZeroItemMap(),
    merchant_doran: createZeroItemMap(),
  };

  private readonly productionEvents: Record<ResourceId, RateEvent[]> = {} as Record<
    ResourceId,
    RateEvent[]
  >;
  private readonly consumptionEvents: Record<ResourceId, RateEvent[]> = {} as Record<
    ResourceId,
    RateEvent[]
  >;

  private productionProgressByNpc: Record<string, number> = {};
  private deliveries: WarehouseDeliveryRecord[] = [];
  private transactions: MarketTransaction[] = [];
  private reservations: ResourceReservation[] = [];
  private processedTxIds: Set<string> = new Set();
  private playerInventory: PlayerInventoryState = createInitialPlayerInventory();

  private simElapsedSec = 0;
  private foodConsumptionAccum = 0;
  private merchantRestockAccum = 0;
  private autonomousSaleAccum = 0;
  private eventSeq = 1;

  constructor() {
    for (const def of RESOURCE_CATALOG) {
      this.quantities[def.id] = def.initialQuantity;
      this.capacities[def.id] = def.defaultCapacity;
      this.productionEvents[def.id] = [];
      this.consumptionEvents[def.id] = [];
    }
    for (const spec of MERCHANT_SPECS) {
      for (const good of spec.goods) {
        this.merchantStocks[spec.id][good.resourceId] = good.initialStock;
      }
    }
  }

  getTreasuryGold(): number {
    return this.treasuryGold;
  }

  getReservedGold(): number {
    let sum = 0;
    for (const r of this.reservations) {
      if (!r.consumed) sum += r.gold;
    }
    return sum;
  }

  getAvailableGold(): number {
    return Math.max(0, this.treasuryGold - this.getReservedGold());
  }

  getQuantity(id: ResourceId): number {
    return this.quantities[id] ?? 0;
  }

  getCapacity(id: ResourceId): number {
    return this.capacities[id] ?? RESOURCE_BY_ID[id].defaultCapacity;
  }

  getReservedQuantity(id: ResourceId): number {
    let sum = 0;
    for (const r of this.reservations) {
      if (!r.consumed) {
        sum += r.resources[id] ?? 0;
      }
    }
    return sum;
  }

  getAvailableQuantity(id: ResourceId): number {
    return Math.max(0, this.getQuantity(id) - this.getReservedQuantity(id));
  }

  isWorkshopBuilt(): boolean {
    return this.workshopBuilt;
  }

  isStorageAnnexBuilt(): boolean {
    return this.storageAnnexBuilt;
  }

  getPlayerInventory(): PlayerInventoryState {
    return {
      gold: this.playerInventory.gold,
      items: { ...this.playerInventory.items },
    };
  }

  /**
   * Adds real stock to the Village Warehouse, strictly respecting storage capacity.
   * Never silently creates unlimited goods beyond capacity.
   */
  addToWarehouse(
    resourceId: ResourceId,
    amount: number,
    delivery?: { npcName: string; occupation: VillagerOccupation; day: number; time: string; note: string }
  ): { added: number; overflow: number; storageFull: boolean } {
    const cleanAmt = Math.max(0, Math.floor(amount));
    if (cleanAmt <= 0) return { added: 0, overflow: 0, storageFull: false };

    const cap = this.getCapacity(resourceId);
    const current = this.getQuantity(resourceId);
    const freeSpace = Math.max(0, cap - current);
    const added = Math.min(cleanAmt, freeSpace);
    const overflow = cleanAmt - added;

    if (added > 0) {
      this.quantities[resourceId] = current + added;
      this.recordRateEvent(this.productionEvents[resourceId], added);
      if (delivery) {
        this.deliveries.push({
          id: `del-${Date.now()}-${this.eventSeq++}`,
          npcName: delivery.npcName,
          occupation: delivery.occupation,
          resourceId,
          resourceName: RESOURCE_BY_ID[resourceId].name,
          amount: added,
          day: delivery.day,
          time: delivery.time,
          note: delivery.note,
        });
        if (this.deliveries.length > 24) {
          this.deliveries = this.deliveries.slice(-24);
        }
      }
    }

    return {
      added,
      overflow,
      storageFull: freeSpace <= 0 || this.quantities[resourceId] >= cap,
    };
  }

  /**
   * Consumes available (unreserved) stock from the Village Warehouse.
   * Returns false without modifying stock if insufficient resources are available.
   */
  consumeFromWarehouse(resourceId: ResourceId, amount: number): boolean {
    const cleanAmt = Math.max(0, Math.floor(amount));
    if (cleanAmt <= 0) return true;
    if (this.getAvailableQuantity(resourceId) < cleanAmt) {
      return false;
    }
    this.quantities[resourceId] -= cleanAmt;
    this.recordRateEvent(this.consumptionEvents[resourceId], cleanAmt);
    return true;
  }

  /**
   * Idempotently spends gold and warehouse resources immediately (used for research,
   * advanced manufacturing inputs, and specialist recruitment stipends).
   */
  spendBundleImmediately(
    clientTxId: string,
    cost: ResourceCostBundle,
    summaryLabel: string,
    day: number,
    time: string
  ): { ok: boolean; summary: string } {
    if (this.processedTxIds.has(clientTxId)) {
      return { ok: true, summary: `${summaryLabel} already paid.` };
    }
    const check = this.canAffordCost(cost);
    if (!check.ok) {
      return {
        ok: false,
        summary: `Insufficient village resources. Needed: ${check.missing.join(', ')}.`,
      };
    }

    this.treasuryGold = Math.max(0, this.treasuryGold - cost.gold);
    for (const [id, req] of Object.entries(cost.resources)) {
      const amt = Math.max(0, Math.floor(req ?? 0));
      if (amt <= 0) continue;
      const rId = id as ResourceId;
      this.quantities[rId] = Math.max(0, this.quantities[rId] - amt);
      this.recordRateEvent(this.consumptionEvents[rId], amt);
    }

    this.logTransaction({
      clientTxId,
      kind: 'construction_cost',
      quantity: 1,
      unitPrice: cost.gold,
      totalGold: cost.gold,
      day,
      time,
      summary: `${summaryLabel} (${cost.gold}g + materials).`,
    });

    return { ok: true, summary: `${summaryLabel} funded from Oakridge Warehouse & Treasury.` };
  }

  /**
   * Checks whether unreserved Village Warehouse stock & Treasury Gold can cover a cost bundle.
   */
  canAffordCost(cost: ResourceCostBundle): { ok: boolean; missing: string[] } {
    const missing: string[] = [];
    if (this.getAvailableGold() < cost.gold) {
      missing.push(`${cost.gold - this.getAvailableGold()} Gold`);
    }
    for (const [id, req] of Object.entries(cost.resources)) {
      const needed = req ?? 0;
      if (needed <= 0) continue;
      const avail = this.getAvailableQuantity(id as ResourceId);
      if (avail < needed) {
        const def = RESOURCE_BY_ID[id as ResourceId];
        missing.push(`${needed - avail} ${def?.name ?? id}`);
      }
    }
    return { ok: missing.length === 0, missing };
  }

  /**
   * Idempotently reserves gold & materials for a World Owner-approved construction project.
   * Prevents duplicate deductions across retries or reloads.
   */
  reserveForTask(
    taskId: string,
    actionId: VillageOrderActionId,
    cost: ResourceCostBundle,
    day: number,
    time: string
  ): { ok: boolean; summary: string; reservation?: ResourceReservation } {
    const existing = this.reservations.find((r) => r.taskId === taskId);
    if (existing) {
      return {
        ok: true,
        summary: 'Construction resources already reserved for this task.',
        reservation: { ...existing, resources: { ...existing.resources } },
      };
    }

    const check = this.canAffordCost(cost);
    if (!check.ok) {
      return {
        ok: false,
        summary: `Insufficient village resources. Still needed: ${check.missing.join(', ')}.`,
      };
    }

    const reservation: ResourceReservation = {
      reservationId: `res-${taskId}`,
      taskId,
      actionId,
      gold: cost.gold,
      resources: { ...cost.resources },
      createdAtDay: day,
      createdAtTime: time,
      consumed: false,
    };
    this.reservations.push(reservation);
    return {
      ok: true,
      summary: 'Required resources reserved from Oakridge Warehouse and Treasury.',
      reservation: { ...reservation, resources: { ...reservation.resources } },
    };
  }

  /**
   * Idempotently finalizes a task's resource reservation when construction completes.
   * Deducts actual stock & gold once, logs the transaction, and activates economic buildings.
   */
  finalizeTaskReservation(
    taskId: string,
    title: string,
    day: number,
    time: string
  ): boolean {
    const res = this.reservations.find((r) => r.taskId === taskId);
    if (!res || res.consumed) {
      return false;
    }

    this.treasuryGold = Math.max(0, this.treasuryGold - res.gold);
    for (const [id, qty] of Object.entries(res.resources)) {
      const amt = qty ?? 0;
      if (amt <= 0) continue;
      const rId = id as ResourceId;
      this.quantities[rId] = Math.max(0, this.quantities[rId] - amt);
      this.recordRateEvent(this.consumptionEvents[rId], amt);
    }
    res.consumed = true;

    this.logTransaction({
      clientTxId: `tx-build-${taskId}`,
      kind: 'construction_cost',
      quantity: 1,
      unitPrice: res.gold,
      totalGold: res.gold,
      day,
      time,
      summary: `Spent ${res.gold}g and reserved materials to complete ${title}.`,
    });

    if (res.actionId === 'build_workshop') {
      this.workshopBuilt = true;
    } else if (res.actionId === 'build_storage_annex') {
      this.applyStorageAnnexUpgrade();
    }

    // Trim old consumed reservations while keeping IDs for duplicate prevention
    if (this.reservations.length > 36) {
      const active = this.reservations.filter((r) => !r.consumed);
      const consumed = this.reservations.filter((r) => r.consumed).slice(-20);
      this.reservations = [...consumed, ...active];
    }
    return true;
  }

  /**
   * Releases an unconsumed reservation (e.g. if a project is cancelled).
   */
  releaseTaskReservation(taskId: string): boolean {
    const idx = this.reservations.findIndex((r) => r.taskId === taskId && !r.consumed);
    if (idx === -1) return false;
    this.reservations.splice(idx, 1);
    return true;
  }

  applyWorkshopBuilt(): void {
    this.workshopBuilt = true;
  }

  applyStorageAnnexUpgrade(): void {
    if (this.storageAnnexBuilt) return;
    this.storageAnnexBuilt = true;
    this.warehouseLevel = 2;
    for (const id of ALL_RESOURCE_IDS) {
      this.capacities[id] += STORAGE_ANNEX_CAPACITY_BONUS;
    }
  }

  /**
   * Advances deterministic occupation-linked production for an actively working villager.
   * Tied strictly to real work time, schedule (not resting), warehouse capacity, and input availability.
   */
  stepNpcProduction(params: {
    npcId: string;
    npcName: string;
    role: VillagerOccupation;
    scheduleBlock: ScheduleBlock;
    isWorking: boolean;
    dtSec: number;
    harvestBoostActive: boolean;
    day: number;
    time: string;
  }): ProductionStepFeedback {
    const { npcId, npcName, role, scheduleBlock, isWorking, dtSec, harvestBoostActive, day, time } =
      params;
    if (
      !isWorking ||
      scheduleBlock === 'night' ||
      role === 'guard' ||
      role === 'merchant' ||
      role === 'scientist' ||
      role === 'researcher' ||
      role === 'engineer' ||
      role === 'inventor' ||
      role === 'technician'
    ) {
      return {};
    }

    const cycleSec =
      role === 'farmer'
        ? harvestBoostActive
          ? 12
          : 16
        : role === 'blacksmith'
          ? this.workshopBuilt
            ? 14
            : 19
          : role === 'builder'
            ? this.workshopBuilt
              ? 15
              : 20
            : 18;

    const prev = this.productionProgressByNpc[npcId] ?? 0;
    const next = prev + dtSec / cycleSec;
    if (next < 1) {
      this.productionProgressByNpc[npcId] = next;
      return {};
    }
    this.productionProgressByNpc[npcId] = next - 1;

    // 1. Farmers (Bram & Tessa): Produce Wheat, Vegetables, Herbs, occasional Meat
    if (role === 'farmer') {
      const isBram = npcId === 'villager_farmer_1';
      let target: ResourceId;
      let amount: number;
      if (isBram) {
        const wheatLow = this.getQuantity('wheat') <= this.getQuantity('vegetables') + 6;
        target = wheatLow ? 'wheat' : 'meat';
        amount = target === 'wheat' ? (harvestBoostActive ? 4 : 3) : 1;
      } else {
        const vegLow = this.getQuantity('vegetables') <= this.getQuantity('herbs') + 6;
        target = vegLow ? 'vegetables' : 'herbs';
        amount = target === 'vegetables' ? (harvestBoostActive ? 3 : 2) : 2;
      }
      const res = this.addToWarehouse(target, amount, {
        npcName,
        occupation: role,
        day,
        time,
        note: `Harvested from Oakridge gardens`,
      });
      if (res.added === 0 && res.storageFull) {
        return {
          storageFull: {
            resourceId: target,
            resourceName: RESOURCE_BY_ID[target].name,
            npcName,
          },
        };
      }
      return {
        produced: {
          resourceId: target,
          resourceName: RESOURCE_BY_ID[target].name,
          amount: res.added,
          npcName,
        },
      };
    }

    // 2. Blacksmith (Doran): Consumes Iron Ore + Wood -> crafts Iron Tools, Weapons, or Equipment
    if (role === 'blacksmith') {
      const target: ResourceId =
        this.getQuantity('iron_tools') <= this.getQuantity('weapons') + 2
          ? 'iron_tools'
          : this.getQuantity('weapons') < 10
            ? 'weapons'
            : 'equipment';

      // Check capacity before consuming raw ore!
      if (this.getQuantity(target) >= this.getCapacity(target)) {
        return {
          storageFull: {
            resourceId: target,
            resourceName: RESOURCE_BY_ID[target].name,
            npcName,
          },
        };
      }

      if (this.getAvailableQuantity('iron_ore') < 2) {
        return {
          shortage: {
            resourceId: 'iron_ore',
            resourceName: RESOURCE_BY_ID.iron_ore.name,
            npcName,
          },
        };
      }
      if (this.getAvailableQuantity('wood') < 1) {
        return {
          shortage: {
            resourceId: 'wood',
            resourceName: RESOURCE_BY_ID.wood.name,
            npcName,
          },
        };
      }

      this.consumeFromWarehouse('iron_ore', 2);
      this.consumeFromWarehouse('wood', 1);
      const craftedQty = this.workshopBuilt ? 2 : 1;
      const res = this.addToWarehouse(target, craftedQty, {
        npcName,
        occupation: role,
        day,
        time,
        note: `Forged from 2 Iron Ore & 1 Wood`,
      });
      return {
        produced: {
          resourceId: target,
          resourceName: RESOURCE_BY_ID[target].name,
          amount: res.added,
          npcName,
        },
      };
    }

    // 3. Builder (Garrick): Processes Wood + Stone into Building Materials when not on a construction task
    if (role === 'builder') {
      if (this.getQuantity('building_materials') >= this.getCapacity('building_materials')) {
        return {
          storageFull: {
            resourceId: 'building_materials',
            resourceName: RESOURCE_BY_ID.building_materials.name,
            npcName,
          },
        };
      }
      if (this.getAvailableQuantity('wood') < 2) {
        return {
          shortage: { resourceId: 'wood', resourceName: 'Wood', npcName },
        };
      }
      if (this.getAvailableQuantity('stone') < 2) {
        return {
          shortage: { resourceId: 'stone', resourceName: 'Stone', npcName },
        };
      }

      this.consumeFromWarehouse('wood', 2);
      this.consumeFromWarehouse('stone', 2);
      const res = this.addToWarehouse('building_materials', this.workshopBuilt ? 3 : 2, {
        npcName,
        occupation: role,
        day,
        time,
        note: 'Milled timber beams & dressed stone',
      });
      return {
        produced: {
          resourceId: 'building_materials',
          resourceName: 'Building Materials',
          amount: res.added,
          npcName,
        },
      };
    }

    // 4. General Villagers (Elara bakes Bread from Wheat; Rowan gathers Wood / Stone / Iron Ore)
    if (npcId === 'villager_citizen_1') {
      if (this.getQuantity('bread') >= this.getCapacity('bread')) {
        return {
          storageFull: { resourceId: 'bread', resourceName: 'Bread', npcName },
        };
      }
      if (this.getAvailableQuantity('wheat') >= 2) {
        this.consumeFromWarehouse('wheat', 2);
        const res = this.addToWarehouse('bread', 2, {
          npcName,
          occupation: role,
          day,
          time,
          note: 'Baked fresh loaves from 2 Wheat',
        });
        return {
          produced: { resourceId: 'bread', resourceName: 'Bread', amount: res.added, npcName },
        };
      }
      return { shortage: { resourceId: 'wheat', resourceName: 'Wheat', npcName } };
    }

    // Rowan (villager_citizen_2): Gathers scarce raw material (Wood, Stone, or Iron Ore)
    const rawOrder: ResourceId[] = ['wood', 'stone', 'iron_ore'];
    rawOrder.sort(
      (a, b) =>
        this.getQuantity(a) / Math.max(1, this.getCapacity(a)) -
        this.getQuantity(b) / Math.max(1, this.getCapacity(b))
    );
    const chosenRaw = rawOrder[0];
    const gatherAmt = chosenRaw === 'iron_ore' ? 2 : 3;
    const res = this.addToWarehouse(chosenRaw, gatherAmt, {
      npcName,
      occupation: role,
      day,
      time,
      note: 'Gathered from Oakridge timber & quarry edge',
    });
    if (res.added === 0 && res.storageFull) {
      return {
        storageFull: {
          resourceId: chosenRaw,
          resourceName: RESOURCE_BY_ID[chosenRaw].name,
          npcName,
        },
      };
    }
    return {
      produced: {
        resourceId: chosenRaw,
        resourceName: RESOURCE_BY_ID[chosenRaw].name,
        amount: res.added,
        npcName,
      },
    };
  }

  /**
   * Advances periodic village food consumption, merchant restocking from warehouse,
   * and autonomous local market sales into the village treasury.
   */
  updatePeriodicEconomy(
    dtSec: number,
    activeVillagerCount: number,
    tradeEventActive: boolean,
    day: number,
    time: string
  ): void {
    if (dtSec <= 0) return;
    this.simElapsedSec += dtSec;

    // 1. Periodic village food consumption (~every 32s)
    this.foodConsumptionAccum += dtSec;
    if (this.foodConsumptionAccum >= 32) {
      this.foodConsumptionAccum -= 32;
      const rations = Math.max(1, Math.round(activeVillagerCount / 5));
      const priority: ResourceId[] = ['bread', 'vegetables', 'meat', 'wheat'];
      let remaining = rations;
      for (const fId of priority) {
        if (remaining <= 0) break;
        const avail = this.getAvailableQuantity(fId);
        const take = Math.min(avail, remaining);
        if (take > 0) {
          this.consumeFromWarehouse(fId, take);
          remaining -= take;
        }
      }
    }

    // 2. Merchant restock from actual Warehouse stock (~every 22s)
    this.merchantRestockAccum += dtSec;
    if (this.merchantRestockAccum >= 22) {
      this.merchantRestockAccum -= 22;
      this.restockMerchantsFromWarehouse(day, time);
    }

    // 3. Autonomous village customer purchases at merchant stalls (~every 26s, faster during Trade Fair)
    const saleInterval = tradeEventActive ? 16 : 26;
    this.autonomousSaleAccum += dtSec;
    if (this.autonomousSaleAccum >= saleInterval) {
      this.autonomousSaleAccum -= saleInterval;
      this.simulateAutonomousMarketSale(day, time);
    }
  }

  /**
   * Transfers real stock from Village Warehouse into merchant stalls (never conjures free items).
   */
  restockMerchantsFromWarehouse(day: number, time: string): number {
    let totalMoved = 0;
    for (const spec of MERCHANT_SPECS) {
      for (const good of spec.goods) {
        const currentStall = this.merchantStocks[spec.id][good.resourceId] ?? 0;
        if (currentStall >= Math.ceil(good.maxStock * 0.65)) continue;

        // Leave a small safety buffer in Warehouse before stocking stalls
        const whAvail = this.getAvailableQuantity(good.resourceId);
        const buffer = 4;
        const transferable = Math.max(0, Math.min(3, good.maxStock - currentStall, whAvail - buffer));
        if (transferable > 0 && this.consumeFromWarehouse(good.resourceId, transferable)) {
          this.merchantStocks[spec.id][good.resourceId] = currentStall + transferable;
          totalMoved += transferable;
        }
      }
    }

    if (totalMoved > 0) {
      this.logTransaction({
        kind: 'merchant_restock',
        quantity: totalMoved,
        unitPrice: 0,
        totalGold: 0,
        day,
        time,
        summary: `Merchants restocked ${totalMoved} units from Oakridge Warehouse.`,
      });
    }
    return totalMoved;
  }

  private simulateAutonomousMarketSale(day: number, time: string): void {
    const candidates: Array<{ spec: (typeof MERCHANT_SPECS)[number]; resourceId: ResourceId }> = [];
    for (const spec of MERCHANT_SPECS) {
      for (const g of spec.goods) {
        if ((this.merchantStocks[spec.id][g.resourceId] ?? 0) >= 2) {
          candidates.push({ spec, resourceId: g.resourceId });
        }
      }
    }
    if (candidates.length === 0) return;

    const pick = candidates[this.eventSeq % candidates.length];
    const listing = this.getMerchantListing(pick.spec.id, pick.resourceId);
    if (!listing || listing.stock < 1) return;

    this.merchantStocks[pick.spec.id][pick.resourceId] -= 1;
    const revenue = listing.buyPrice;
    this.treasuryGold += revenue;

    this.logTransaction({
      kind: 'village_trade',
      merchantId: pick.spec.id,
      merchantName: pick.spec.name,
      resourceId: pick.resourceId,
      resourceName: listing.resourceName,
      quantity: 1,
      unitPrice: revenue,
      totalGold: revenue,
      day,
      time,
      summary: `${pick.spec.name} sold 1 ${listing.resourceName} to a traveler (+${revenue}g Treasury).`,
    });
  }

  getMerchantListing(merchantId: MerchantId, resourceId: ResourceId): MerchantListing | null {
    const spec = MERCHANT_SPECS.find((m) => m.id === merchantId);
    if (!spec) return null;
    const good = spec.goods.find((g) => g.resourceId === resourceId);
    if (!good) return null;

    const def = RESOURCE_BY_ID[resourceId];
    const stock = this.merchantStocks[merchantId][resourceId] ?? 0;
    const pricing = computeDeterministicPrice(
      def.baseValue,
      this.getQuantity(resourceId),
      this.getCapacity(resourceId),
      stock,
      good.maxStock
    );
    return {
      resourceId,
      resourceName: def.name,
      category: def.category,
      stock,
      maxStock: good.maxStock,
      buyPrice: pricing.buyPrice,
      sellPrice: pricing.sellPrice,
      demandMultiplier: pricing.demandMultiplier,
    };
  }

  getMerchantSnapshots(): MerchantStallSnapshot[] {
    return MERCHANT_SPECS.map((spec) => ({
      id: spec.id,
      npcId: spec.npcId,
      name: spec.name,
      title: spec.title,
      specialty: spec.specialty,
      listings: spec.goods
        .map((g) => this.getMerchantListing(spec.id, g.resourceId))
        .filter((l): l is MerchantListing => l !== null),
    }));
  }

  /**
   * Player purchases real stock from a specific merchant stall.
   * Updates player gold/inventory, merchant stock, and village treasury atomically.
   * Rejects duplicate clientTxId, insufficient gold, or out-of-stock requests.
   */
  buyFromMerchant(params: {
    merchantId: MerchantId;
    resourceId: ResourceId;
    quantity: number;
    day: number;
    time: string;
    clientTxId?: string;
  }): EconomyTradeResult {
    const { merchantId, resourceId, day, time, clientTxId } = params;
    const qty = Math.floor(params.quantity);
    if (qty <= 0) {
      return { ok: false, summary: 'Purchase quantity must be at least 1.' };
    }
    if (clientTxId && this.processedTxIds.has(clientTxId)) {
      return { ok: false, summary: 'Duplicate transaction ignored.' };
    }

    const spec = MERCHANT_SPECS.find((m) => m.id === merchantId);
    const listing = this.getMerchantListing(merchantId, resourceId);
    if (!spec || !listing) {
      return { ok: false, summary: 'That merchant does not trade this item.' };
    }
    if (listing.stock < qty) {
      return {
        ok: false,
        summary: `${spec.name} only has ${listing.stock} ${listing.resourceName} in stock.`,
      };
    }

    const totalGold = listing.buyPrice * qty;
    if (this.playerInventory.gold < totalGold) {
      return {
        ok: false,
        summary: `Need ${totalGold} Gold (you have ${this.playerInventory.gold} Gold).`,
      };
    }

    this.playerInventory.gold -= totalGold;
    this.playerInventory.items[resourceId] = (this.playerInventory.items[resourceId] ?? 0) + qty;
    this.merchantStocks[merchantId][resourceId] -= qty;
    this.treasuryGold += totalGold;

    const tx = this.logTransaction({
      clientTxId,
      kind: 'player_buy',
      merchantId,
      merchantName: spec.name,
      resourceId,
      resourceName: listing.resourceName,
      quantity: qty,
      unitPrice: listing.buyPrice,
      totalGold,
      day,
      time,
      summary: `Bought ${qty} ${listing.resourceName} from ${spec.name} for ${totalGold}g.`,
    });

    return { ok: true, summary: tx.summary, transaction: tx };
  }

  /**
   * Player sells real inventory items to a merchant stall.
   * Updates player inventory/gold, village treasury, and merchant/warehouse stock atomically.
   */
  sellToMerchant(params: {
    merchantId: MerchantId;
    resourceId: ResourceId;
    quantity: number;
    day: number;
    time: string;
    clientTxId?: string;
  }): EconomyTradeResult {
    const { merchantId, resourceId, day, time, clientTxId } = params;
    const qty = Math.floor(params.quantity);
    if (qty <= 0) {
      return { ok: false, summary: 'Sale quantity must be at least 1.' };
    }
    if (clientTxId && this.processedTxIds.has(clientTxId)) {
      return { ok: false, summary: 'Duplicate transaction ignored.' };
    }

    const spec = MERCHANT_SPECS.find((m) => m.id === merchantId);
    const listing = this.getMerchantListing(merchantId, resourceId);
    if (!spec || !listing) {
      return { ok: false, summary: `${spec?.name ?? 'Merchant'} does not buy this item.` };
    }

    const owned = this.playerInventory.items[resourceId] ?? 0;
    if (owned < qty) {
      return {
        ok: false,
        summary: `You only have ${owned} ${listing.resourceName} to sell.`,
      };
    }

    const totalGold = listing.sellPrice * qty;
    if (this.getAvailableGold() < totalGold) {
      return {
        ok: false,
        summary: `Village treasury only has ${this.getAvailableGold()} unreserved Gold available.`,
      };
    }

    // Check combined stall + warehouse space so items are never silently lost
    const stallFree = Math.max(0, listing.maxStock - listing.stock);
    const whFree = Math.max(0, this.getCapacity(resourceId) - this.getQuantity(resourceId));
    if (stallFree + whFree < qty) {
      return {
        ok: false,
        summary: `${spec.name}'s stall and Oakridge Warehouse have no storage space left for ${listing.resourceName}.`,
      };
    }

    this.playerInventory.items[resourceId] -= qty;
    this.playerInventory.gold += totalGold;
    this.treasuryGold -= totalGold;

    const toStall = Math.min(qty, stallFree);
    if (toStall > 0) {
      this.merchantStocks[merchantId][resourceId] += toStall;
    }
    const toWarehouse = qty - toStall;
    if (toWarehouse > 0) {
      this.addToWarehouse(resourceId, toWarehouse, {
        npcName: spec.name,
        occupation: 'merchant',
        day,
        time,
        note: 'Purchased from World Owner',
      });
    }

    const tx = this.logTransaction({
      clientTxId,
      kind: 'player_sell',
      merchantId,
      merchantName: spec.name,
      resourceId,
      resourceName: listing.resourceName,
      quantity: qty,
      unitPrice: listing.sellPrice,
      totalGold,
      day,
      time,
      summary: `Sold ${qty} ${listing.resourceName} to ${spec.name} for +${totalGold}g.`,
    });

    return { ok: true, summary: tx.summary, transaction: tx };
  }

  private recordRateEvent(bucket: RateEvent[], amount: number): void {
    bucket.push({ elapsedSec: this.simElapsedSec, amount });
    const cutoff = this.simElapsedSec - 120;
    while (bucket.length > 0 && bucket[0].elapsedSec < cutoff) {
      bucket.shift();
    }
  }

  private computeRatePerMin(bucket: RateEvent[]): number {
    const cutoff = this.simElapsedSec - 120;
    let sum = 0;
    for (const ev of bucket) {
      if (ev.elapsedSec >= cutoff) {
        sum += ev.amount;
      }
    }
    const windowMin = Math.max(0.5, Math.min(2, Math.max(30, this.simElapsedSec) / 60));
    return Math.round((sum / windowMin) * 10) / 10;
  }

  private logTransaction(entry: Omit<MarketTransaction, 'id'>): MarketTransaction {
    if (entry.clientTxId) {
      this.processedTxIds.add(entry.clientTxId);
      if (this.processedTxIds.size > 120) {
        const keep = Array.from(this.processedTxIds).slice(-80);
        this.processedTxIds = new Set(keep);
      }
    }
    const tx: MarketTransaction = {
      id: `tx-${Date.now()}-${this.eventSeq++}`,
      ...entry,
    };
    this.transactions.push(tx);
    if (this.transactions.length > 36) {
      this.transactions = this.transactions.slice(-36);
    }
    return tx;
  }

  getSnapshot(): EconomySnapshot {
    const merchants = this.getMerchantSnapshots();
    const resources: ResourceStockEntry[] = [];
    const lowResources: ResourceId[] = [];
    const fullResources: ResourceId[] = [];
    let totalStoredUnits = 0;
    let totalStorageCapacity = 0;
    let totalFoodUnits = 0;

    for (const def of RESOURCE_CATALOG) {
      const qty = this.getQuantity(def.id);
      const resv = this.getReservedQuantity(def.id);
      const avail = Math.max(0, qty - resv);
      const cap = this.getCapacity(def.id);
      totalStoredUnits += qty;
      totalStorageCapacity += cap;
      if (FOOD_RESOURCE_IDS.includes(def.id)) {
        totalFoodUnits += qty;
      }
      if (def.category !== 'advanced' && avail <= Math.max(4, Math.floor(cap * 0.18))) {
        lowResources.push(def.id);
      }
      if (qty >= cap) {
        fullResources.push(def.id);
      }

      // Representative market buy price for this resource
      let marketPrice = def.baseValue;
      for (const m of merchants) {
        const l = m.listings.find((item) => item.resourceId === def.id);
        if (l) {
          marketPrice = l.buyPrice;
          break;
        }
      }

      resources.push({
        id: def.id,
        name: def.name,
        category: def.category,
        quantity: qty,
        reserved: resv,
        available: avail,
        capacity: cap,
        productionRatePerMin: this.computeRatePerMin(this.productionEvents[def.id]),
        consumptionRatePerMin: this.computeRatePerMin(this.consumptionEvents[def.id]),
        baseValue: def.baseValue,
        marketPrice,
      });
    }

    return {
      treasuryGold: this.treasuryGold,
      reservedGold: this.getReservedGold(),
      availableGold: this.getAvailableGold(),
      warehouseLevel: this.warehouseLevel,
      totalStoredUnits,
      totalStorageCapacity,
      totalFoodUnits,
      workshopBuilt: this.workshopBuilt,
      storageAnnexBuilt: this.storageAnnexBuilt,
      lowResources,
      fullResources,
      lowResourceNames: lowResources.map((id) => RESOURCE_BY_ID[id].name),
      fullResourceNames: fullResources.map((id) => RESOURCE_BY_ID[id].name),
      resources,
      recentDeliveries: this.deliveries.slice(-12),
      merchants,
      recentTransactions: this.transactions.slice(-16),
      activeReservations: this.reservations
        .filter((r) => !r.consumed)
        .map((r) => ({ ...r, resources: { ...r.resources } })),
      playerInventory: this.getPlayerInventory(),
      constructionCosts: {
        build_houses: {
          gold: BASE_CONSTRUCTION_COSTS.build_houses.gold,
          resources: { ...BASE_CONSTRUCTION_COSTS.build_houses.resources },
        },
        improve_marketplace: {
          gold: BASE_CONSTRUCTION_COSTS.improve_marketplace.gold,
          resources: { ...BASE_CONSTRUCTION_COSTS.improve_marketplace.resources },
        },
        build_workshop: {
          gold: BASE_CONSTRUCTION_COSTS.build_workshop.gold,
          resources: { ...BASE_CONSTRUCTION_COSTS.build_workshop.resources },
        },
        build_storage_annex: {
          gold: BASE_CONSTRUCTION_COSTS.build_storage_annex.gold,
          resources: { ...BASE_CONSTRUCTION_COSTS.build_storage_annex.resources },
        },
      },
    };
  }

  exportState(): SavedEconomyState {
    const snap = this.getSnapshot();
    const marketPrices: Partial<Record<ResourceId, number>> = {};
    for (const r of snap.resources) {
      marketPrices[r.id] = r.marketPrice;
    }
    return {
      treasuryGold: this.treasuryGold,
      warehouseLevel: this.warehouseLevel,
      workshopBuilt: this.workshopBuilt,
      storageAnnexBuilt: this.storageAnnexBuilt,
      quantities: { ...this.quantities },
      capacities: { ...this.capacities },
      productionProgressByNpc: { ...this.productionProgressByNpc },
      merchantStocks: {
        merchant_oren: { ...this.merchantStocks.merchant_oren },
        merchant_mira: { ...this.merchantStocks.merchant_mira },
        merchant_doran: { ...this.merchantStocks.merchant_doran },
      },
      marketPrices,
      deliveries: this.deliveries.slice(-20).map((d) => ({ ...d })),
      transactions: this.transactions.slice(-30).map((t) => ({ ...t })),
      reservations: this.reservations
        .slice(-30)
        .map((r) => ({ ...r, resources: { ...r.resources } })),
      processedTxIds: Array.from(this.processedTxIds).slice(-100),
      playerInventory: this.getPlayerInventory(),
    };
  }

  restoreState(saved: SavedEconomyState | undefined): void {
    if (!saved) return;

    if (typeof saved.treasuryGold === 'number' && Number.isFinite(saved.treasuryGold)) {
      this.treasuryGold = Math.max(0, Math.floor(saved.treasuryGold));
    }
    this.warehouseLevel =
      typeof saved.warehouseLevel === 'number' && saved.warehouseLevel >= 1
        ? Math.floor(saved.warehouseLevel)
        : 1;
    this.workshopBuilt = Boolean(saved.workshopBuilt);
    this.storageAnnexBuilt = Boolean(saved.storageAnnexBuilt);

    for (const def of RESOURCE_CATALOG) {
      const savedCap = saved.capacities?.[def.id];
      const baseCap =
        this.storageAnnexBuilt
          ? def.defaultCapacity + STORAGE_ANNEX_CAPACITY_BONUS
          : def.defaultCapacity;
      this.capacities[def.id] =
        typeof savedCap === 'number' && Number.isFinite(savedCap) && savedCap >= def.defaultCapacity
          ? Math.floor(savedCap)
          : baseCap;

      const savedQty = saved.quantities?.[def.id];
      this.quantities[def.id] =
        typeof savedQty === 'number' && Number.isFinite(savedQty)
          ? Math.max(0, Math.min(this.capacities[def.id], Math.floor(savedQty)))
          : def.initialQuantity;
    }

    if (saved.productionProgressByNpc && typeof saved.productionProgressByNpc === 'object') {
      this.productionProgressByNpc = {};
      for (const [k, v] of Object.entries(saved.productionProgressByNpc)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          this.productionProgressByNpc[k] = Math.max(0, Math.min(0.99, v));
        }
      }
    }

    if (saved.merchantStocks) {
      for (const spec of MERCHANT_SPECS) {
        const mSaved = saved.merchantStocks[spec.id];
        for (const good of spec.goods) {
          const val = mSaved?.[good.resourceId];
          this.merchantStocks[spec.id][good.resourceId] =
            typeof val === 'number' && Number.isFinite(val)
              ? Math.max(0, Math.min(good.maxStock, Math.floor(val)))
              : good.initialStock;
        }
      }
    }

    if (Array.isArray(saved.deliveries)) {
      this.deliveries = saved.deliveries.slice(-20).map((d) => ({ ...d }));
    }
    if (Array.isArray(saved.transactions)) {
      this.transactions = saved.transactions.slice(-30).map((t) => ({ ...t }));
    }
    if (Array.isArray(saved.reservations)) {
      this.reservations = saved.reservations
        .slice(-30)
        .map((r) => ({ ...r, resources: { ...(r.resources ?? {}) } }));
    }
    this.processedTxIds = new Set(
      Array.isArray(saved.processedTxIds)
        ? saved.processedTxIds.filter((id): id is string => typeof id === 'string')
        : []
    );

    if (saved.playerInventory) {
      const items = createZeroItemMap();
      for (const id of ALL_RESOURCE_IDS) {
        const v = saved.playerInventory.items?.[id];
        items[id] = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
      }
      this.playerInventory = {
        gold:
          typeof saved.playerInventory.gold === 'number' &&
          Number.isFinite(saved.playerInventory.gold)
            ? Math.max(0, Math.floor(saved.playerInventory.gold))
            : INITIAL_PLAYER_GOLD,
        items,
      };
    }
  }
}
