import React, { useState } from 'react';
import {
  Check,
  ClipboardList,
  Crown,
  Hammer,
  MessageCircle,
  Shield,
  Sparkles,
  Users,
  Wheat,
  X,
} from 'lucide-react';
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
  civilization?: VillageCivilizationSnapshot;
  villageState?: VillageDynamicState;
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
  onOpenLeaderChat: (leader: LeadershipCharacterId) => void;
  onClose: () => void;
}

type InspectorTab = 'tasks' | 'villagers' | 'chronicle';

const ROLE_LABELS: Record<string, string> = {
  farmer: 'Farmer',
  merchant: 'Merchant',
  blacksmith: 'Blacksmith',
  builder: 'Builder',
  guard: 'Guard',
  villager: 'Villager',
};

/**
 * Compact mobile-landscape Village Activity & World Owner Governance drawer.
 * Displays live Oakridge schedules, villager needs, active physical task progress,
 * pending Mayor/Commander proposals requiring World Owner approval, and social events.
 */
export const VillageActivityPanel: React.FC<VillageActivityPanelProps> = ({
  open,
  civilization,
  villageState,
  visualHeight,
  visualOffsetTop,
  compactLandscape,
  onApproveTask,
  onRejectTask,
  onDispatchQuickTask,
  onOpenLeaderChat,
  onClose,
}) => {
  const [tab, setTab] = useState<InspectorTab>('tasks');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const builtHouses = villageState?.builtHouses ?? 0;
  const maxHouses = VILLAGE_EXPANSION_PLOTS.length;
  const canBuildMore = builtHouses < maxHouses;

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

  return (
    <aside
      aria-label="Oakridge Village Activity and Governance"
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
      className="fixed right-0 z-30 flex flex-col w-[min(430px,95vw)] sm:w-[420px] bg-[#0b0e1d]/96 border-l border-amber-300/35 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/10 bg-[#12172c] shrink-0 ${
          compactLandscape ? 'px-3 py-2' : 'px-3.5 py-2.5'
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-amber-100 truncate">
            Oakridge Living Village
          </h2>
          <p className="text-[11px] text-slate-300/85 truncate">
            {civilization
              ? `${formatScheduleBlockLabel(civilization.scheduleBlock)} · ${civilization.villagers.length} active citizens`
              : 'Enter Oakridge Village to inspect live simulation'}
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
            aria-label="Close village activity panel"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Village Metrics Strip */}
      {civilization && (
        <div className="grid grid-cols-5 gap-1.5 px-3 py-2 border-b border-white/10 bg-[#0e1326] shrink-0 text-center">
          {[
            { label: 'Food', val: civilization.resources.foodStores, color: 'bg-emerald-400' },
            { label: 'Timber', val: civilization.resources.timberStock, color: 'bg-amber-400' },
            { label: 'Trade', val: civilization.resources.tradeProsperity, color: 'bg-yellow-300' },
            { label: 'Defense', val: civilization.resources.securityRating, color: 'bg-rose-400' },
            { label: 'Morale', val: civilization.resources.morale, color: 'bg-sky-400' },
          ].map((m) => (
            <div key={m.label} className="space-y-0.5">
              <div className="text-[10px] text-slate-400">{m.label}</div>
              <div className="font-mono-num text-[11px] font-semibold text-amber-50">{m.val}</div>
              <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className={`h-full ${m.color}`} style={{ width: `${m.val}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 px-3 py-2 border-b border-white/10 bg-[#0d1122] shrink-0">
        {(
          [
            {
              id: 'tasks',
              label: `Orders${
                civilization && civilization.pendingProposals.length > 0
                  ? ` (${civilization.pendingProposals.length})`
                  : ''
              }`,
              icon: ClipboardList,
            },
            { id: 'villagers', label: 'Villagers', icon: Users },
            { id: 'chronicle', label: 'Chronicle', icon: MessageCircle },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[34px] rounded-lg border px-2 py-1 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                active
                  ? 'bg-amber-500/20 border-amber-300/60 text-amber-100'
                  : 'bg-[#12172c] border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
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

        {!civilization ? (
          <p className="text-xs text-slate-300 leading-relaxed">
            Travel north from Whispering Forest into Oakridge Village to observe autonomous
            villager schedules, social interactions, and leadership projects.
          </p>
        ) : tab === 'tasks' ? (
          <>
            {/* Pending World Owner Approvals */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-300">
                  World Owner Approvals ({civilization.pendingProposals.length})
                </h3>
              </div>

              {civilization.pendingProposals.length === 0 ? (
                <p className="text-[11.5px] text-slate-400">
                  No major proposals waiting right now. Leaders never execute major projects without
                  your approval.
                </p>
              ) : (
                civilization.pendingProposals.map((proposal) => (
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
                    <p className="text-[10.5px] text-slate-400">
                      Assigned workers: {proposal.assignedNpcNames.join(' & ')}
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
                ))
              )}
            </section>

            {/* Active NPC Work In Progress */}
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-wider font-semibold text-cyan-300">
                Active NPC Work ({civilization.activeTasks.length})
              </h3>
              {civilization.activeTasks.length === 0 ? (
                <p className="text-[11.5px] text-slate-400">
                  Citizens are following their daily schedules. Assign a directive below or speak
                  with Mayor Aldric / Commander Lyra.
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

            {/* Direct World Owner Task Dispatch */}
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
                      description: 'Bram and Tessa harvest extra crops and deliver crates to market.',
                    })
                  }
                  className="min-h-[40px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-emerald-400/30 px-2.5 py-1.5 text-left text-[11px] text-emerald-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Wheat className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>Boost Harvest</span>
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
                  className="min-h-[40px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-amber-300/30 px-2.5 py-1.5 text-left text-[11px] text-amber-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Trade Fair</span>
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
                  className="min-h-[40px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-amber-300/30 px-2.5 py-1.5 text-left text-[11px] text-amber-100 flex items-center gap-1.5 disabled:opacity-45"
                >
                  <Hammer className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    Build Cottage ({builtHouses}/{maxHouses})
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
                  className="min-h-[40px] rounded-lg bg-[#151c33] hover:bg-[#1c2544] border border-rose-400/30 px-2.5 py-1.5 text-left text-[11px] text-rose-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Shield className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span>Security Sweep</span>
                </button>
              </div>
            </section>

            {/* Completed Tasks */}
            {civilization.completedTasks.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-emerald-300">
                  Completed Village Works ({civilization.completedTasks.length})
                </h3>
                <ul className="space-y-1.5">
                  {civilization.completedTasks
                    .slice(-5)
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
                  Villagers will chat naturally as they meet at the Marketplace, Garden, Forge, and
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
