import React, { useEffect, useState } from 'react';
import {
  Check,
  ClipboardList,
  Coins,
  Crown,
  FlaskConical,
  Hammer,
  MessageCircle,
  Package,
  Rocket,
  Shield,
  Sparkles,
  Store,
  Users,
  Warehouse,
  Wheat,
  X,
} from 'lucide-react';
import { VillagePanelTab } from '../../game/core/GameStateTypes';
import {
  TechId,
  TechSpaceActionResult,
  TechSpaceSnapshot,
} from '../../game/technology/TechnologyTypes';
import { LeadershipCouncilOutcome, TechSpaceDashboard } from './TechSpaceDashboard';
import {
  EconomySnapshot,
  EconomyTradeResult,
  MerchantId,
  ResourceCategory,
  ResourceId,
} from '../../game/economy/EconomyTypes';
import {
  BASE_CONSTRUCTION_COSTS,
  formatResourceCostBundle,
  getConstructionCostForAction,
  RESOURCE_BY_ID,
} from '../../game/economy/ResourceCatalog';
import {
  VillageActionExecutionResult,
  VillageOrderActionId,
  VillageOrderParams,
} from '../../game/future-ai/actions/VillageActionTypes';
import { LeadershipCharacterId } from '../../game/future-ai/types/LeadershipAITypes';
import { VillageCivilizationSnapshot } from '../../game/future-civilization/VillageCivilizationTypes';
import { formatScheduleBlockLabel } from '../../game/future-civilization/VillagerScheduleEngine';
import {
  VILLAGE_EXPANSION_PLOTS,
  VillageDynamicState,
} from '../../game/world/regions/VillageMapData';

interface VillageActivityPanelProps {
  open: boolean;
  initialTab?: VillagePanelTab;
  civilization?: VillageCivilizationSnapshot;
  villageState?: VillageDynamicState;
  economy?: EconomySnapshot;
  techSpace?: TechSpaceSnapshot;
  visualHeight: number;
  visualOffsetTop: number;
  compactLandscape: boolean;
  onApproveTask: (taskId: string) => Promise<VillageActionExecutionResult>;
  onRejectTask: (taskId: string) => Promise<VillageActionExecutionResult>;
  onDispatchQuickTask: (options: {
    leader: LeadershipCharacterId;
    actionId: VillageOrderActionId;
    title: string;
    description: string;
    params?: VillageOrderParams;
  }) => Promise<VillageActionExecutionResult>;
  onBuyItem: (
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity: number,
    clientTxId: string
  ) => Promise<EconomyTradeResult>;
  onSellItem: (
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity: number,
    clientTxId: string
  ) => Promise<EconomyTradeResult>;
  onStartResearch: (techId: TechId) => Promise<TechSpaceActionResult>;
  onStartManufacturing: (recipeId: string) => Promise<TechSpaceActionResult>;
  onRecruitTechStaff: () => Promise<TechSpaceActionResult>;
  onApproveSpaceProgramme: () => Promise<TechSpaceActionResult>;
  onApproveNextSpaceshipStage: () => Promise<TechSpaceActionResult>;
  onAuthorizeLaunch: () => Promise<TechSpaceActionResult>;
  onRunLeadershipCouncil: (topic: string) => Promise<LeadershipCouncilOutcome>;
  onOpenLeaderChat: (leader: LeadershipCharacterId) => void;
  onClose: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  farmer: 'Farmer',
  merchant: 'Merchant',
  blacksmith: 'Blacksmith',
  builder: 'Builder',
  guard: 'Guard',
  villager: 'Villager',
  scientist: 'Scientist',
  researcher: 'Researcher',
  engineer: 'Engineer',
  inventor: 'Inventor',
  technician: 'Technician',
};

const CATEGORY_ORDER: Array<{ id: ResourceCategory; label: string }> = [
  { id: 'food', label: 'Food Reserves' },
  { id: 'raw', label: 'Raw Materials' },
  { id: 'crafted', label: 'Crafted Goods' },
  { id: 'advanced', label: 'Advanced Tech Components' },
];

/**
 * Compact mobile-landscape Village Governance, Economy, Warehouse & Marketplace drawer.
 * Displays live Oakridge schedules, resource production/consumption, warehouse storage,
 * merchant trading stalls with dynamic pricing, and World Owner construction approvals.
 */
export const VillageActivityPanel: React.FC<VillageActivityPanelProps> = ({
  open,
  initialTab = 'tasks',
  civilization,
  villageState,
  economy,
  techSpace,
  visualHeight,
  visualOffsetTop,
  compactLandscape,
  onApproveTask,
  onRejectTask,
  onDispatchQuickTask,
  onBuyItem,
  onSellItem,
  onStartResearch,
  onStartManufacturing,
  onRecruitTechStaff,
  onApproveSpaceProgramme,
  onApproveNextSpaceshipStage,
  onAuthorizeLaunch,
  onRunLeadershipCouncil,
  onOpenLeaderChat,
  onClose,
}) => {
  const [tab, setTab] = useState<VillagePanelTab>(initialTab);
  const [selectedMerchantId, setSelectedMerchantId] = useState<MerchantId>('merchant_oren');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const builtHouses = villageState?.builtHouses ?? 0;
  const maxHouses = VILLAGE_EXPANSION_PLOTS.length;
  const canBuildMore = builtHouses < maxHouses;
  const workshopBuilt = Boolean(villageState?.workshopBuilt || economy?.workshopBuilt);
  const storageAnnexBuilt = Boolean(villageState?.storageAnnexBuilt || economy?.storageAnnexBuilt);

  const handleApprove = async (taskId: string) => {
    setBusyId(taskId);
    const res = await onApproveTask(taskId);
    setFeedback(res.summary);
    setBusyId(null);
  };

  const handleReject = async (taskId: string) => {
    setBusyId(taskId);
    const res = await onRejectTask(taskId);
    setFeedback(res.summary);
    setBusyId(null);
  };

  const handleQuickOrder = async (
    key: string,
    options: {
      leader: LeadershipCharacterId;
      actionId: VillageOrderActionId;
      title: string;
      description: string;
      params?: VillageOrderParams;
    }
  ) => {
    setBusyId(key);
    const res = await onDispatchQuickTask(options);
    setFeedback(res.summary);
    setBusyId(null);
  };

  const handleTrade = async (
    side: 'buy' | 'sell',
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity = 1
  ) => {
    const txId = `${side}-${merchantId}-${resourceId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBusyId(`${side}-${resourceId}`);
    const res =
      side === 'buy'
        ? await onBuyItem(merchantId, resourceId, quantity, txId)
        : await onSellItem(merchantId, resourceId, quantity, txId);
    setFeedback(res.summary);
    setBusyId(null);
  };

  const activeMerchant =
    economy?.merchants.find((m) => m.id === selectedMerchantId) ?? economy?.merchants[0];

  const playerHeldEntries = economy
    ? (Object.entries(economy.playerInventory.items) as Array<[ResourceId, number]>).filter(
        ([, qty]) => qty > 0
      )
    : [];

  return (
    <aside
      aria-label="Oakridge Village Economy and Governance"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
      onKeyUp={(e) => e.stopPropagation()}
      style={{
        top: `${Math.max(0, visualOffsetTop)}px`,
        height: `${Math.max(220, visualHeight)}px`,
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      className="fixed right-0 z-30 flex flex-col w-[min(450px,96vw)] sm:w-[440px] bg-[#0b0e1d]/96 border-l border-amber-300/35 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/10 bg-[#12172c] shrink-0 ${
          compactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-amber-100 truncate">
            Oakridge Living Village
          </h2>
          <p className="text-[11px] text-slate-300/85 truncate">
            {civilization && economy
              ? `${formatScheduleBlockLabel(civilization.scheduleBlock)} · Treasury ${economy.treasuryGold}g · You ${economy.playerInventory.gold}g`
              : civilization
                ? `${formatScheduleBlockLabel(civilization.scheduleBlock)} · ${civilization.villagers.length} active citizens`
                : 'Enter Oakridge Village to inspect live economy'}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onOpenLeaderChat('mayor')}
            title="Speak to Mayor Aldric"
            className="h-9 px-2 rounded-lg bg-amber-500/15 border border-amber-300/35 text-amber-200 text-[11px] font-medium flex items-center gap-1 hover:bg-amber-500/25"
          >
            <Crown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mayor</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenLeaderChat('commander')}
            title="Speak to Commander Lyra"
            className="h-9 px-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 text-[11px] font-medium flex items-center gap-1 hover:bg-rose-500/25"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cmdr</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close village panel"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Navigation Tabs (Compact 7-Tab Bar for Landscape Mobile) */}
      <div className="grid grid-cols-7 gap-1 px-2 py-1.5 border-b border-white/10 bg-[#0d1122] shrink-0">
        {(
          [
            {
              id: 'tasks',
              label:
                civilization && civilization.pendingProposals.length > 0
                  ? `Ord(${civilization.pendingProposals.length})`
                  : 'Orders',
              icon: ClipboardList,
            },
            { id: 'economy', label: 'Depot', icon: Warehouse },
            { id: 'market', label: 'Market', icon: Store },
            { id: 'research', label: 'Lab', icon: FlaskConical },
            { id: 'spaceport', label: 'Space', icon: Rocket },
            { id: 'villagers', label: 'Folk', icon: Users },
            { id: 'chronicle', label: 'Log', icon: MessageCircle },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[34px] rounded-lg border px-0.5 py-1 text-[10px] font-medium flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? item.id === 'research' || item.id === 'spaceport'
                    ? 'bg-cyan-500/22 border-cyan-300/60 text-cyan-100'
                    : 'bg-amber-500/20 border-amber-300/60 text-amber-100'
                  : 'bg-[#12172c] border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-full leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-3">
        {feedback && (
          <div className="rounded-lg bg-cyan-500/12 border border-cyan-300/35 px-3 py-2 text-[11.5px] text-cyan-100 flex items-start justify-between gap-2">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-cyan-200 hover:text-white shrink-0"
              aria-label="Dismiss status"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!civilization || !economy ? (
          <p className="text-xs text-slate-300 leading-relaxed">
            Travel north from Whispering Forest into Oakridge Village to inspect the Village
            Warehouse, trade at Marketplace stalls, and approve construction projects.
          </p>
        ) : tab === 'tasks' ? (
          <>
            {/* Pending World Owner Approvals */}
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-300">
                World Owner Approvals ({civilization.pendingProposals.length})
              </h3>

              {civilization.pendingProposals.length === 0 ? (
                <p className="text-[11.5px] text-slate-400">
                  No major proposals waiting right now. Leaders require your explicit approval and
                  sufficient warehouse materials before building.
                </p>
              ) : (
                civilization.pendingProposals.map((proposal) => {
                  const cost = getConstructionCostForAction(
                    proposal.actionId,
                    proposal.params.addHouses ?? 1
                  );
                  return (
                    <div
                      key={proposal.id}
                      className="rounded-xl bg-amber-500/10 border border-amber-300/40 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-amber-50">{proposal.title}</span>
                        <span className="text-[10px] uppercase tracking-wider text-amber-300 shrink-0">
                          {proposal.assignedBy === 'mayor' ? 'Mayor Aldric' : 'Cmdr Lyra'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-200 leading-snug">{proposal.description}</p>
                      {cost && (
                        <p className="text-[10.5px] font-mono-num text-amber-200">
                          Required: {formatResourceCostBundle(cost)}
                        </p>
                      )}
                      <p className="text-[10.5px] text-slate-400">
                        Workers: {proposal.assignedNpcNames.join(' & ')}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === proposal.id}
                          onClick={() => void handleApprove(proposal.id)}
                          className="min-h-[34px] flex-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === proposal.id}
                          onClick={() => void handleReject(proposal.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-[#161c33] hover:bg-[#1e2645] border border-white/15 text-xs text-slate-200 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>

            {/* Active NPC Work In Progress */}
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-cyan-300">
                Active NPC Work ({civilization.activeTasks.length})
              </h3>
              {civilization.activeTasks.length === 0 ? (
                <p className="text-[11.5px] text-slate-400">
                  Citizens are producing resources and tending stalls on their daily schedules.
                </p>
              ) : (
                civilization.activeTasks.map((task) => {
                  const pct = Math.round(task.progress * 100);
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl bg-[#131a30] border border-cyan-300/30 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{task.title}</span>
                        <span className="font-mono-num text-[11px] text-cyan-200">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 to-amber-300 transition-[width] duration-200"
                          style={{ width: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-300">
                        {task.status === 'assigned'
                          ? `${task.assignedNpcNames.join(' & ')} walking to work site...`
                          : `${task.assignedNpcNames.join(' & ')} actively working on site`}
                      </p>
                    </div>
                  );
                })
              )}
            </section>

            {/* Direct World Owner Construction & Village Orders */}
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-slate-300">
                World Owner Quick Orders
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() =>
                    void handleQuickOrder('food', {
                      leader: 'mayor',
                      actionId: 'boost_food_harvest',
                      title: 'Boost Village Food Harvest',
                      description:
                        'Bram and Tessa harvest extra crops and deliver grain & vegetables to Warehouse.',
                    })
                  }
                  className="min-h-[42px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-emerald-400/30 px-2.5 py-1.5 text-left text-[11px] text-emerald-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Wheat className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="leading-tight">Boost Harvest</span>
                </button>

                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() =>
                    void handleQuickOrder('trade', {
                      leader: 'mayor',
                      actionId: 'prepare_trade_event',
                      title: 'Host Oakridge Trade Fair',
                      description: 'Oren and Mira decorate the marketplace for a village trade event.',
                    })
                  }
                  className="min-h-[42px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-amber-300/30 px-2.5 py-1.5 text-left text-[11px] text-amber-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="leading-tight">Trade Fair</span>
                </button>

                <button
                  type="button"
                  disabled={busyId !== null || !canBuildMore}
                  onClick={() =>
                    void handleQuickOrder('build', {
                      leader: 'mayor',
                      actionId: 'build_houses',
                      title: `Build ${VILLAGE_EXPANSION_PLOTS[builtHouses]?.name ?? 'New Cottage'}`,
                      description: 'Garrick frames and builds a new village cottage on an open plot.',
                      params: { addHouses: 1, targetBuiltHouses: builtHouses + 1 },
                    })
                  }
                  className="min-h-[46px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-amber-300/30 px-2.5 py-1.5 text-left text-[11px] text-amber-100 flex flex-col justify-center disabled:opacity-45"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <Hammer className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    Cottage ({builtHouses}/{maxHouses})
                  </span>
                  <span className="text-[9.5px] font-mono-num text-slate-400 truncate mt-0.5">
                    {formatResourceCostBundle(BASE_CONSTRUCTION_COSTS.build_houses)}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busyId !== null || workshopBuilt}
                  onClick={() =>
                    void handleQuickOrder('workshop', {
                      leader: 'mayor',
                      actionId: 'build_workshop',
                      title: 'Build Oakridge Craft Workshop',
                      description:
                        'Garrick and Doran build a Craft Workshop boosting smithy and milling output.',
                    })
                  }
                  className="min-h-[46px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-orange-300/35 px-2.5 py-1.5 text-left text-[11px] text-orange-100 flex flex-col justify-center disabled:opacity-45"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <Hammer className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                    {workshopBuilt ? 'Workshop Built' : 'Craft Workshop'}
                  </span>
                  <span className="text-[9.5px] font-mono-num text-slate-400 truncate mt-0.5">
                    {workshopBuilt
                      ? '+Boosted Crafting'
                      : formatResourceCostBundle(BASE_CONSTRUCTION_COSTS.build_workshop)}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busyId !== null || storageAnnexBuilt}
                  onClick={() =>
                    void handleQuickOrder('annex', {
                      leader: 'mayor',
                      actionId: 'build_storage_annex',
                      title: 'Build Warehouse Storage Annex',
                      description:
                        'Garrick expands Oakridge Warehouse storage by +40 units per resource.',
                    })
                  }
                  className="min-h-[46px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-sky-300/35 px-2.5 py-1.5 text-left text-[11px] text-sky-100 flex flex-col justify-center disabled:opacity-45"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <Warehouse className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    {storageAnnexBuilt ? 'Annex Built' : 'Storage Annex'}
                  </span>
                  <span className="text-[9.5px] font-mono-num text-slate-400 truncate mt-0.5">
                    {storageAnnexBuilt
                      ? '+40 Capacity Active'
                      : formatResourceCostBundle(BASE_CONSTRUCTION_COSTS.build_storage_annex)}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() =>
                    void handleQuickOrder('sweep', {
                      leader: 'commander',
                      actionId: 'security_response_sweep',
                      title: 'Perimeter Security Sweep',
                      description: 'Guard Henrik and Guard Freya inspect gates and perimeter readiness.',
                    })
                  }
                  className="min-h-[46px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-rose-400/30 px-2.5 py-1.5 text-left text-[11px] text-rose-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Shield className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span className="leading-tight">Security Sweep</span>
                </button>
              </div>
            </section>

            {/* Completed Tasks */}
            {civilization.completedTasks.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-emerald-300">
                  Completed Works ({civilization.completedTasks.length})
                </h3>
                <ul className="space-y-1.5">
                  {civilization.completedTasks
                    .slice(-4)
                    .reverse()
                    .map((t) => (
                      <li
                        key={t.id}
                        className="rounded-lg bg-[#11162a] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <div className="font-semibold text-emerald-200">{t.title}</div>
                        {t.resultSummary && (
                          <div className="text-slate-400 leading-snug mt-0.5">{t.resultSummary}</div>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            )}
          </>
        ) : tab === 'economy' ? (
          <div className="space-y-3">
            {/* Treasury & Warehouse Capacity Header */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-xl bg-[#121830] border border-amber-300/30 p-2">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Coins className="w-3 h-3 text-amber-300" />
                  Treasury
                </div>
                <div className="font-mono-num text-sm font-semibold text-amber-200 mt-0.5">
                  {economy.treasuryGold}g
                </div>
                {economy.reservedGold > 0 && (
                  <div className="text-[9.5px] text-amber-300/80 font-mono-num">
                    {economy.availableGold}g free
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#121830] border border-emerald-300/25 p-2">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Wheat className="w-3 h-3 text-emerald-300" />
                  Total Food
                </div>
                <div className="font-mono-num text-sm font-semibold text-emerald-200 mt-0.5">
                  {economy.totalFoodUnits}
                </div>
                <div className="text-[9.5px] text-slate-400">4 food goods</div>
              </div>

              <div className="rounded-xl bg-[#121830] border border-sky-300/25 p-2">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Warehouse className="w-3 h-3 text-sky-300" />
                  Depot Lv.{economy.warehouseLevel}
                </div>
                <div className="font-mono-num text-sm font-semibold text-sky-200 mt-0.5">
                  {economy.totalStoredUnits}/{economy.totalStorageCapacity}
                </div>
                <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-1">
                  <div
                    className="h-full bg-sky-400"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (economy.totalStoredUnits / Math.max(1, economy.totalStorageCapacity)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Shortage / Full Storage Alerts */}
            {(economy.lowResourceNames.length > 0 || economy.fullResourceNames.length > 0) && (
              <div className="rounded-lg bg-[#141a31] border border-white/10 px-2.5 py-2 text-[11px] space-y-1">
                {economy.lowResourceNames.length > 0 && (
                  <p className="text-rose-300">
                    Low supply: <span className="text-rose-100">{economy.lowResourceNames.join(', ')}</span>
                  </p>
                )}
                {economy.fullResourceNames.length > 0 && (
                  <p className="text-amber-300">
                    Storage full:{' '}
                    <span className="text-amber-100">{economy.fullResourceNames.join(', ')}</span>
                  </p>
                )}
              </div>
            )}

            {/* Categorized 12-Resource Warehouse Stock */}
            {CATEGORY_ORDER.map((cat) => {
              const items = economy.resources.filter((r) => r.category === cat.id);
              return (
                <section key={cat.id} className="space-y-1.5">
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-200/90">
                    {cat.label}
                  </h3>
                  <div className="space-y-1">
                    {items.map((r) => {
                      const pct = Math.min(100, Math.round((r.quantity / Math.max(1, r.capacity)) * 100));
                      return (
                        <div
                          key={r.id}
                          className="rounded-lg bg-[#11162b] border border-white/10 px-2.5 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-medium text-slate-100 truncate">
                              {r.name}
                              {r.reserved > 0 && (
                                <span className="ml-1 text-[10px] text-amber-300">
                                  ({r.reserved} rsv)
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 font-mono-num text-[11px]">
                              <span
                                className={
                                  r.quantity >= r.capacity
                                    ? 'text-amber-300 font-semibold'
                                    : r.available <= 6
                                      ? 'text-rose-300 font-semibold'
                                      : 'text-emerald-200'
                                }
                              >
                                {r.quantity}/{r.capacity}
                              </span>
                              <span className="text-slate-400">{r.marketPrice}g</span>
                            </div>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="h-1 flex-1 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full ${
                                  r.quantity >= r.capacity
                                    ? 'bg-amber-400'
                                    : r.available <= 6
                                      ? 'bg-rose-400'
                                      : 'bg-emerald-400'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-[9.5px] text-slate-400 whitespace-nowrap">
                              +{r.productionRatePerMin}/m · -{r.consumptionRatePerMin}/m
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            {/* Recent Citizen Deliveries */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-cyan-300">
                Recent Warehouse Deliveries
              </h3>
              {economy.recentDeliveries.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Farmers, Doran, Garrick, Elara, and Rowan will deliver produced goods here as they work.
                </p>
              ) : (
                <ul className="space-y-1">
                  {economy.recentDeliveries
                    .slice(-6)
                    .reverse()
                    .map((d) => (
                      <li
                        key={d.id}
                        className="rounded-lg bg-[#11162b] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          <strong className="text-amber-200">{d.npcName}</strong> +{d.amount}{' '}
                          {d.resourceName}
                        </span>
                        <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                          {d.time}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          </div>
        ) : tab === 'market' ? (
          <div className="space-y-3">
            {/* Player Purse & Pack Strip */}
            <div className="rounded-xl bg-[#121830] border border-amber-300/35 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-100 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-amber-300" />
                  Your Pack & Purse
                </span>
                <span className="font-mono-num font-semibold text-amber-300">
                  {economy.playerInventory.gold} Gold
                </span>
              </div>
              {playerHeldEntries.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Your pack has no trade goods yet. Buy items from a merchant below.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {playerHeldEntries.map(([id, qty]) => (
                    <span
                      key={id}
                      className="rounded-md bg-[#192242] border border-white/10 px-2 py-0.5 text-[10.5px] text-slate-200 font-mono-num"
                    >
                      {RESOURCE_BY_ID[id]?.name ?? id}: {qty}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Merchant Stall Selector */}
            <div className="grid grid-cols-3 gap-1.5">
              {economy.merchants.map((m) => {
                const active = activeMerchant?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMerchantId(m.id)}
                    className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      active
                        ? 'bg-amber-500/20 border-amber-300/60 text-amber-100'
                        : 'bg-[#12172c] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{m.name}</div>
                    <div className="text-[9.5px] text-slate-400 truncate">{m.title}</div>
                  </button>
                );
              })}
            </div>

            {/* Active Merchant Stall Listings */}
            {activeMerchant && (
              <section className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-300">
                    {activeMerchant.name} · {activeMerchant.specialty}
                  </h3>
                  <span className="font-mono-num text-[10px] text-slate-400">
                    Treasury {economy.availableGold}g
                  </span>
                </div>

                <div className="space-y-1.5">
                  {activeMerchant.listings.map((item) => {
                    const playerOwned = economy.playerInventory.items[item.resourceId] ?? 0;
                    const canBuy =
                      item.stock >= 1 &&
                      economy.playerInventory.gold >= item.buyPrice &&
                      busyId === null;
                    const canSell =
                      playerOwned >= 1 &&
                      economy.availableGold >= item.sellPrice &&
                      busyId === null;

                    return (
                      <div
                        key={item.resourceId}
                        className="rounded-xl bg-[#12172c] border border-white/10 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-amber-50 truncate">
                            {item.resourceName}
                          </div>
                          <div className="text-[10.5px] text-slate-400 font-mono-num">
                            Stall {item.stock}/{item.maxStock} · You {playerOwned}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!canBuy}
                            onClick={() =>
                              void handleTrade('buy', activeMerchant.id, item.resourceId, 1)
                            }
                            className="min-h-[34px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-[11px] font-semibold font-mono-num disabled:opacity-40"
                          >
                            Buy {item.buyPrice}g
                          </button>
                          <button
                            type="button"
                            disabled={!canSell}
                            onClick={() =>
                              void handleTrade('sell', activeMerchant.id, item.resourceId, 1)
                            }
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#1a2342] hover:bg-[#232f57] border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold font-mono-num disabled:opacity-35"
                          >
                            Sell {item.sellPrice}g
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Recent Market Transactions */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-sky-300">
                Recent Transactions
              </h3>
              {economy.recentTransactions.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Completed trades, restocks, and construction expenditures appear here.
                </p>
              ) : (
                <ul className="space-y-1">
                  {economy.recentTransactions
                    .slice(-6)
                    .reverse()
                    .map((tx) => (
                      <li
                        key={tx.id}
                        className="rounded-lg bg-[#11162b] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <span className="font-mono-num text-amber-300/90">{tx.time}</span> ·{' '}
                        {tx.summary}
                      </li>
                    ))}
                </ul>
              )}
            </section>
          </div>
        ) : (tab === 'research' || tab === 'spaceport') && techSpace ? (
          <TechSpaceDashboard
            view={tab}
            techSpace={techSpace}
            economy={economy}
            busyId={busyId}
            onFeedback={setFeedback}
            onDispatchQuickTask={onDispatchQuickTask}
            onStartResearch={onStartResearch}
            onStartManufacturing={onStartManufacturing}
            onRecruitTechStaff={onRecruitTechStaff}
            onApproveSpaceProgramme={onApproveSpaceProgramme}
            onApproveNextSpaceshipStage={onApproveNextSpaceshipStage}
            onAuthorizeLaunch={onAuthorizeLaunch}
            onRunLeadershipCouncil={onRunLeadershipCouncil}
          />
        ) : tab === 'villagers' ? (
          <div className="space-y-2">
            {civilization.villagers.map((v) => (
              <div
                key={v.id}
                className="rounded-xl bg-[#12172c] border border-white/10 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-amber-50">{v.name}</span>
                    <span className="ml-1.5 text-[10.5px] text-amber-300/90">
                      {ROLE_LABELS[v.role] ?? v.role}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 truncate">
                    {v.currentStationLabel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-200 leading-snug">{v.currentActivity}</p>
                <div className="grid grid-cols-3 gap-2 pt-0.5 text-[10px] text-slate-400">
                  <div>
                    <div className="flex justify-between">
                      <span>Rest</span>
                      <span className="font-mono-num text-slate-200">{v.needs.energy}</span>
                    </div>
                    <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${v.needs.energy}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>Work</span>
                      <span className="font-mono-num text-slate-200">
                        {v.needs.workSatisfaction}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${v.needs.workSatisfaction}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>Social</span>
                      <span className="font-mono-num text-slate-200">{v.needs.social}</span>
                    </div>
                    <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                      <div className="h-full bg-sky-400" style={{ width: `${v.needs.social}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <section className="space-y-1.5">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-sky-300">
                Recent Villager Conversations
              </h3>
              {civilization.recentSocialEvents.length === 0 ? (
                <p className="text-[11.5px] text-slate-400">
                  Villagers chat naturally as they meet at the Marketplace, Warehouse, Forge, and
                  Town Square.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {civilization.recentSocialEvents
                    .slice()
                    .reverse()
                    .map((ev) => (
                      <li
                        key={ev.id}
                        className="rounded-lg bg-[#12172c] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <span className="font-mono-num text-amber-300/90">{ev.time}</span> ·{' '}
                        {ev.summary}
                      </li>
                    ))}
                </ul>
              )}
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-300">
                Leadership & Owner Decisions
              </h3>
              {civilization.recentDecisions.length === 0 ? (
                <p className="text-[11.5px] text-slate-400">
                  Approved orders, rejections, and completed village tasks will be recorded here.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {civilization.recentDecisions
                    .slice()
                    .reverse()
                    .map((d) => (
                      <li
                        key={d.id}
                        className="rounded-lg bg-[#12172c] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-amber-100">{d.title}</span>
                          <span className="font-mono-num text-[10px] text-slate-400">
                            Day {d.day} {d.time}
                          </span>
                        </div>
                        <p className="text-slate-300 mt-0.5 leading-snug">{d.summary}</p>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
};
