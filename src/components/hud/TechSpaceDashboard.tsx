import React, { useState } from 'react';
import {
  AlertTriangle,
  Atom,
  Check,
  CheckCircle2,
  Cpu,
  Crown,
  Factory,
  FlaskConical,
  Lock,
  MessageSquare,
  Rocket,
  Shield,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { EconomySnapshot } from '../../game/economy/EconomyTypes';
import { formatResourceCostBundle, RESOURCE_BY_ID } from '../../game/economy/ResourceCatalog';
import {
  VillageActionExecutionResult,
  VillageOrderActionId,
  VillageOrderParams,
} from '../../game/future-ai/actions/VillageActionTypes';
import { LeadershipCharacterId } from '../../game/future-ai/types/LeadershipAITypes';
import {
  FACILITY_COSTS,
  getSpaceshipStageSpec,
  MANUFACTURING_RECIPES,
  SPACE_FACILITY_REQUIRED_TECHS,
  SPACESHIP_STAGES,
  TECH_BY_ID,
  TECHNOLOGY_CATALOG,
} from '../../game/technology/TechnologyCatalog';
import {
  TechCategory,
  TechId,
  TechSpaceActionResult,
  TechSpaceSnapshot,
} from '../../game/technology/TechnologyTypes';

export interface LeadershipCouncilOutcome {
  ok: boolean;
  reason?: string;
  mayorNote?: string;
  mayorProvider?: string;
  commanderReply?: string;
  commanderProvider?: string;
}

interface TechSpaceDashboardProps {
  view: 'research' | 'spaceport';
  techSpace: TechSpaceSnapshot;
  economy: EconomySnapshot;
  busyId: string | null;
  onFeedback: (msg: string) => void;
  onDispatchQuickTask: (options: {
    leader: LeadershipCharacterId;
    actionId: VillageOrderActionId;
    title: string;
    description: string;
    params?: VillageOrderParams;
  }) => Promise<VillageActionExecutionResult>;
  onStartResearch: (techId: TechId) => Promise<TechSpaceActionResult>;
  onStartManufacturing: (recipeId: string) => Promise<TechSpaceActionResult>;
  onRecruitTechStaff: () => Promise<TechSpaceActionResult>;
  onApproveSpaceProgramme: () => Promise<TechSpaceActionResult>;
  onApproveNextSpaceshipStage: () => Promise<TechSpaceActionResult>;
  onAuthorizeLaunch: () => Promise<TechSpaceActionResult>;
  onRunLeadershipCouncil: (topic: string) => Promise<LeadershipCouncilOutcome>;
}

const TECH_CATEGORIES: Array<{ id: TechCategory; label: string }> = [
  { id: 'material_science', label: 'Materials' },
  { id: 'energy', label: 'Energy' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'propulsion', label: 'Propulsion' },
  { id: 'space_science', label: 'Space' },
];

export const TechSpaceDashboard: React.FC<TechSpaceDashboardProps> = ({
  view,
  techSpace,
  economy,
  busyId,
  onFeedback,
  onDispatchQuickTask,
  onStartResearch,
  onStartManufacturing,
  onRecruitTechStaff,
  onApproveSpaceProgramme,
  onApproveNextSpaceshipStage,
  onAuthorizeLaunch,
  onRunLeadershipCouncil,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<TechCategory>('material_science');
  const [localBusy, setLocalBusy] = useState<string | null>(null);
  const [councilLoading, setCouncilLoading] = useState(false);
  const [councilResult, setCouncilResult] = useState<LeadershipCouncilOutcome | null>(null);

  const isBusy = busyId !== null || localBusy !== null;
  const unlockedSet = new Set<TechId>(techSpace.unlockedTechIds);
  const byResId = new Map(economy.resources.map((r) => [r.id, r]));

  const runAction = async (key: string, fn: () => Promise<{ ok: boolean; summary: string }>) => {
    setLocalBusy(key);
    try {
      const res = await fn();
      onFeedback(res.summary);
    } finally {
      setLocalBusy(null);
    }
  };

  const handleConveneCouncil = async () => {
    setCouncilLoading(true);
    try {
      const topic = !techSpace.scienceCentreBuilt
        ? 'Establishing the Science & Research Centre'
        : !techSpace.spaceFacilityBuilt
          ? 'Advancing Technology Toward the Space Research Facility'
          : techSpace.spaceshipStage < 8
            ? `Spaceship Stage ${techSpace.spaceshipStage + 1} Assembly & Launch Site Security`
            : 'Final Launch Inspection & First Space Launch Readiness';
      const result = await onRunLeadershipCouncil(topic);
      setCouncilResult(result);
    } finally {
      setCouncilLoading(false);
    }
  };

  const missingSpaceFacilityTechs = SPACE_FACILITY_REQUIRED_TECHS.filter(
    (id) => !unlockedSet.has(id)
  ).map((id) => TECH_BY_ID[id].name);

  if (view === 'research') {
    const categoryTechs = TECHNOLOGY_CATALOG.filter((t) => t.category === selectedCategory);
    const activeTechDef = techSpace.activeResearch
      ? TECH_BY_ID[techSpace.activeResearch.techId]
      : null;

    return (
      <div className="space-y-3">
        {/* Live Science Centre Metrics Strip */}
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-xl bg-[#111830] border border-cyan-300/35 p-2">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Atom className="w-3 h-3 text-cyan-300" />
              Research Pts
            </div>
            <div className="font-mono-num text-sm font-semibold text-cyan-200 mt-0.5">
              {Math.floor(techSpace.researchPoints)}/{techSpace.researchPointsCap}
            </div>
            <div className="text-[9.5px] font-mono-num text-cyan-300/80">
              +{techSpace.rpRatePerMin} RP/m
            </div>
          </div>

          <div className="rounded-xl bg-[#111830] border border-sky-300/25 p-2">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <FlaskConical className="w-3 h-3 text-sky-300" />
              Tech Staff
            </div>
            <div className="font-mono-num text-sm font-semibold text-sky-200 mt-0.5">
              {techSpace.activeScientistsWorking}/{techSpace.totalTechStaff} active
            </div>
            <div className="text-[9.5px] text-slate-400">{techSpace.totalTechStaff}/5 recruited</div>
          </div>

          <div className="rounded-xl bg-[#111830] border border-amber-300/25 p-2">
            <div className="text-[10px] text-slate-400 flex items-center gap-1">
              <Cpu className="w-3 h-3 text-amber-300" />
              Tech Tree
            </div>
            <div className="font-mono-num text-sm font-semibold text-amber-200 mt-0.5">
              {techSpace.unlockedTechIds.length}/{techSpace.totalTechCount}
            </div>
            <div className="text-[9.5px] text-slate-400">5 sciences</div>
          </div>
        </div>

        {/* Science & Aerospace Facilities + Recruitment */}
        <section className="space-y-1.5">
          <h3 className="text-[11px] uppercase tracking-wider font-semibold text-cyan-300">
            Research Facilities & Specialists
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {!techSpace.scienceCentreBuilt ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction('build_sc', () =>
                    onDispatchQuickTask({
                      leader: 'mayor',
                      actionId: 'build_science_centre',
                      title: 'Build Science & Research Centre',
                      description:
                        'Garrick and Doran build the 3D Science & Research Centre on the Northern Plateau.',
                    })
                  )
                }
                className="col-span-2 min-h-[46px] rounded-xl bg-cyan-500/18 hover:bg-cyan-500/28 border border-cyan-300/50 px-3 py-2 text-left text-xs text-cyan-100 disabled:opacity-45"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  Approve: Build Science & Research Centre
                </div>
                <div className="text-[10px] font-mono-num text-cyan-200/80 mt-0.5">
                  Cost: {formatResourceCostBundle(FACILITY_COSTS.build_science_centre)}
                </div>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isBusy || techSpace.scienceCentreExpanded}
                  onClick={() =>
                    void runAction('expand_sc', () =>
                      onDispatchQuickTask({
                        leader: 'mayor',
                        actionId: 'expand_science_centre',
                        title: 'Expand Science & Research Centre',
                        description:
                          'Add laboratory wing (+45% RP generation and higher RP cap).',
                      })
                    )
                  }
                  className="min-h-[44px] rounded-lg bg-[#141c35] hover:bg-[#1b2648] border border-cyan-300/35 px-2.5 py-1.5 text-left text-[11px] text-cyan-100 disabled:opacity-45"
                >
                  <div className="font-semibold truncate">
                    {techSpace.scienceCentreExpanded ? 'Lab Expanded' : 'Expand Lab (+45%)'}
                  </div>
                  <div className="text-[9.5px] font-mono-num text-slate-400 truncate">
                    {techSpace.scienceCentreExpanded
                      ? 'Wing Active'
                      : formatResourceCostBundle(FACILITY_COSTS.expand_science_centre)}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isBusy || techSpace.totalTechStaff >= 5}
                  onClick={() => void runAction('recruit', () => onRecruitTechStaff())}
                  className="min-h-[44px] rounded-lg bg-[#141c35] hover:bg-[#1b2648] border border-sky-300/35 px-2.5 py-1.5 text-left text-[11px] text-sky-100 disabled:opacity-45"
                >
                  <div className="font-semibold flex items-center gap-1 truncate">
                    <UserPlus className="w-3 h-3 text-sky-300 shrink-0" />
                    {techSpace.totalTechStaff >= 5
                      ? 'All 5 Recruited'
                      : `Recruit Staff (${techSpace.totalTechStaff}/5)`}
                  </div>
                  <div className="text-[9.5px] font-mono-num text-slate-400 truncate">
                    {techSpace.totalTechStaff >= 5
                      ? 'Full Team'
                      : formatResourceCostBundle(FACILITY_COSTS.recruit_tech_staff)}
                  </div>
                </button>
              </>
            )}

            {techSpace.scienceCentreBuilt && !techSpace.spaceFacilityBuilt && (
              <button
                type="button"
                disabled={isBusy || missingSpaceFacilityTechs.length > 0}
                onClick={() =>
                  void runAction('build_sf', () =>
                    onDispatchQuickTask({
                      leader: 'mayor',
                      actionId: 'build_space_facility',
                      title: 'Build Space Research Facility',
                      description:
                        'Construct the 3D Space Research Facility (hangar & telemetry dish) on the Northern Aerospace Plateau.',
                    })
                  )
                }
                className="col-span-2 min-h-[46px] rounded-xl bg-indigo-500/18 hover:bg-indigo-500/28 border border-indigo-300/45 px-3 py-2 text-left text-xs text-indigo-100 disabled:opacity-45"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Rocket className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                  Approve: Build Space Research Facility
                </div>
                <div className="text-[10px] font-mono-num text-indigo-200/80 mt-0.5">
                  {missingSpaceFacilityTechs.length > 0
                    ? `Requires techs: ${missingSpaceFacilityTechs.join(', ')}`
                    : `Cost: ${formatResourceCostBundle(FACILITY_COSTS.build_space_facility)}`}
                </div>
              </button>
            )}
          </div>
        </section>

        {/* Active Research Card */}
        {techSpace.activeResearch && activeTechDef && (
          <div className="rounded-xl bg-[#111c36] border border-cyan-300/45 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-cyan-100 truncate">
                Researching: {activeTechDef.name}
              </span>
              <span className="font-mono-num text-cyan-200 shrink-0">
                {Math.round(techSpace.activeResearch.progress * 100)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-sky-300 transition-[width] duration-200"
                style={{ width: `${Math.max(4, Math.round(techSpace.activeResearch.progress * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-300">
              <span>
                RP Funded: {Math.floor(techSpace.activeResearch.rpInvested)}/
                {techSpace.activeResearch.rpRequired}
              </span>
              <span>{techSpace.activeScientistsWorking} scientists working</span>
            </div>
            {techSpace.activeResearch.pausedReason && (
              <p className="text-[10.5px] text-amber-300 leading-snug">
                {techSpace.activeResearch.pausedReason}
              </p>
            )}
          </div>
        )}

        {/* 5-Category Technology Tree */}
        <section className="space-y-2">
          <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-200">
            Technology Tree
          </h3>
          <div className="grid grid-cols-5 gap-1">
            {TECH_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[30px] rounded-lg border px-1 text-[10px] font-medium truncate ${
                  selectedCategory === cat.id
                    ? 'bg-cyan-500/22 border-cyan-300/60 text-cyan-100'
                    : 'bg-[#12172c] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {categoryTechs.map((tech) => {
              const unlocked = unlockedSet.has(tech.id);
              const isActive = techSpace.activeResearch?.techId === tech.id;
              const missingPrereqs = tech.prerequisites.filter((p) => !unlockedSet.has(p));
              const needsSpaceFac = Boolean(tech.requiresSpaceFacility && !techSpace.spaceFacilityBuilt);
              const locked = !techSpace.scienceCentreBuilt || missingPrereqs.length > 0 || needsSpaceFac;

              return (
                <div
                  key={tech.id}
                  className={`rounded-xl border p-2.5 space-y-1 ${
                    unlocked
                      ? 'bg-emerald-500/10 border-emerald-400/35'
                      : isActive
                        ? 'bg-cyan-500/12 border-cyan-300/50'
                        : 'bg-[#12172c] border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                        {unlocked ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : locked ? (
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        )}
                        <span className="truncate">{tech.name}</span>
                      </div>
                      <p className="text-[10.5px] text-slate-300 leading-snug mt-0.5">
                        {tech.description}
                      </p>
                    </div>
                    {!unlocked && !isActive && (
                      <button
                        type="button"
                        disabled={isBusy || locked || Boolean(techSpace.activeResearch)}
                        onClick={() => void runAction(`tech-${tech.id}`, () => onStartResearch(tech.id))}
                        className="min-h-[30px] px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[#090d18] text-[10.5px] font-semibold shrink-0 disabled:opacity-35"
                      >
                        Research
                      </button>
                    )}
                  </div>

                  <div className="text-[10px] font-mono-num text-slate-400 flex flex-wrap gap-x-2 gap-y-0.5">
                    <span className="text-cyan-300">{tech.requiredRP} RP</span>
                    <span>{formatResourceCostBundle(tech.resourceCost)}</span>
                  </div>
                  {missingPrereqs.length > 0 && (
                    <div className="text-[10px] text-amber-300/90">
                      Requires: {missingPrereqs.map((p) => TECH_BY_ID[p].name).join(', ')}
                    </div>
                  )}
                  {needsSpaceFac && (
                    <div className="text-[10px] text-indigo-300">
                      Requires Space Research Facility
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Advanced Manufacturing Bench */}
        <section className="space-y-1.5">
          <h3 className="text-[11px] uppercase tracking-wider font-semibold text-orange-300 flex items-center gap-1.5">
            <Factory className="w-3.5 h-3.5" />
            Advanced Manufacturing ({techSpace.manufacturingQueue.length} queued)
          </h3>

          {techSpace.manufacturingQueue.length > 0 && (
            <div className="rounded-xl bg-[#151b31] border border-orange-300/35 p-2 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-orange-100">
                <span>
                  Fabricating +{techSpace.manufacturingQueue[0].outputQuantity}{' '}
                  {techSpace.manufacturingQueue[0].outputName}
                </span>
                <span className="font-mono-num">
                  {Math.round(techSpace.manufacturingQueue[0].progress * 100)}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-orange-400 to-amber-300"
                  style={{
                    width: `${Math.max(5, Math.round(techSpace.manufacturingQueue[0].progress * 100))}%`,
                  }}
                />
              </div>
              {techSpace.manufacturingQueue[0].pausedReason && (
                <p className="text-[10px] text-amber-300">
                  {techSpace.manufacturingQueue[0].pausedReason}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            {MANUFACTURING_RECIPES.map((rec) => {
              const missingTech = rec.requiredTechIds.filter((t) => !unlockedSet.has(t));
              const needsSpace = Boolean(rec.requiresSpaceFacility && !techSpace.spaceFacilityBuilt);
              const locked = !techSpace.scienceCentreBuilt || missingTech.length > 0 || needsSpace;
              const stock = byResId.get(rec.outputResourceId);
              const inputText = Object.entries(rec.inputs)
                .map(([id, qty]) => `${qty} ${RESOURCE_BY_ID[id as keyof typeof RESOURCE_BY_ID]?.name ?? id}`)
                .join(', ');

              return (
                <div
                  key={rec.id}
                  className="rounded-xl bg-[#12172c] border border-white/10 p-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold text-slate-100 truncate">
                      {rec.outputName}{' '}
                      <span className="font-mono-num text-[10px] text-emerald-300">
                        ({stock?.quantity ?? 0}/{stock?.capacity ?? 60})
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {locked
                        ? missingTech.length > 0
                          ? `Unlock: ${missingTech.map((t) => TECH_BY_ID[t].name).join(', ')}`
                          : 'Requires Science/Space Facility'
                        : `Uses: ${inputText}, ${rec.goldCost}g -> +${rec.outputQuantity}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy || locked}
                    onClick={() => void runAction(`mfg-${rec.id}`, () => onStartManufacturing(rec.id))}
                    className="min-h-[30px] px-2.5 rounded-lg bg-orange-500/85 hover:bg-orange-400 text-[#0b0d17] text-[10.5px] font-semibold shrink-0 disabled:opacity-35"
                  >
                    Craft
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // --- SPACEPORT, 8-STAGE SPACESHIP CONSTRUCTION, LEADERSHIP COUNCIL & LAUNCH TAB ---
  const nextStageNum = techSpace.spaceshipStage < 8 ? techSpace.spaceshipStage + 1 : null;
  const nextStageSpec = nextStageNum ? getSpaceshipStageSpec(nextStageNum) : undefined;
  const isLaunching =
    techSpace.launchPhase === 'countdown' ||
    techSpace.launchPhase === 'ignition' ||
    techSpace.launchPhase === 'liftoff';

  return (
    <div className="space-y-3">
      {/* Space Programme Authorization Banner */}
      <div className="rounded-xl bg-[#111933] border border-indigo-300/40 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-indigo-100 flex items-center gap-1.5">
            <Rocket className="w-4 h-4 text-cyan-300 shrink-0" />
            Oakridge Space Programme
          </span>
          <span className="font-mono-num text-[11px] text-cyan-200">
            Stage {techSpace.spaceshipStage}/8
          </span>
        </div>

        {!techSpace.spaceFacilityBuilt ? (
          <p className="text-[11px] text-slate-300 leading-snug">
            Construct the Science & Research Centre, research required sciences, and build the 3D
            Space Research Facility in the <strong className="text-cyan-200">Lab</strong> tab first.
          </p>
        ) : !techSpace.spaceProgrammeApproved ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void runAction('approve_sp', () => onApproveSpaceProgramme())}
            className="w-full min-h-[38px] rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Crown className="w-3.5 h-3.5" />
            World Owner: Authorize Space Programme
          </button>
        ) : (
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 transition-[width] duration-300"
              style={{ width: `${Math.round((techSpace.spaceshipStage / 8) * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Active Spaceship Stage Assembly */}
      {techSpace.activeStageBuild && (
        <div className="rounded-xl bg-cyan-500/12 border border-cyan-300/45 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-cyan-100">
            <span>{techSpace.activeStageBuild.name}</span>
            <span className="font-mono-num">
              {Math.round(techSpace.activeStageBuild.progress * 100)}%
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-amber-300"
              style={{
                width: `${Math.max(5, Math.round(techSpace.activeStageBuild.progress * 100))}%`,
              }}
            />
          </div>
          <p className="text-[10.5px] text-slate-200">
            {techSpace.activeStageBuild.workersOnSite > 0
              ? `${techSpace.activeStageBuild.workersOnSite} engineers/builders actively assembling on the Launch Pad`
              : techSpace.activeStageBuild.pausedReason}
          </p>
        </div>
      )}

      {/* Next Spaceship Construction Stage (World Owner Approval) */}
      {techSpace.spaceProgrammeApproved && nextStageSpec && !techSpace.activeStageBuild && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-300/40 p-2.5 space-y-1.5">
          <div className="text-xs font-semibold text-amber-100">
            Next: {nextStageSpec.name}
          </div>
          <p className="text-[11px] text-slate-300 leading-snug">{nextStageSpec.description}</p>
          <div className="text-[10px] font-mono-num text-amber-200">
            Materials: {formatResourceCostBundle(nextStageSpec.cost)}
          </div>
          {nextStageSpec.requiredTechIds.length > 0 && (
            <div className="text-[10px] text-cyan-200">
              Techs:{' '}
              {nextStageSpec.requiredTechIds.map((id) => TECH_BY_ID[id].name).join(', ')}
            </div>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void runAction('next_stage', () => onApproveNextSpaceshipStage())}
            className="w-full min-h-[36px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            <Check className="w-3.5 h-3.5" />
            Approve Stage {nextStageSpec.stage} Construction
          </button>
        </div>
      )}

      {/* 8-Stage Spacecraft Build Checklist */}
      <div className="grid grid-cols-2 gap-1">
        {SPACESHIP_STAGES.map((st) => {
          const done = techSpace.spaceshipStage >= st.stage;
          const active = techSpace.activeStageBuild?.stage === st.stage;
          return (
            <div
              key={st.stage}
              className={`rounded-lg border px-2 py-1 text-[10.5px] flex items-center gap-1.5 ${
                done
                  ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-100'
                  : active
                    ? 'bg-cyan-500/15 border-cyan-300/45 text-cyan-100'
                    : 'bg-[#12172c] border-white/10 text-slate-400'
              }`}
            >
              {done ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              ) : (
                <span className="font-mono-num text-[9.5px] text-slate-400 shrink-0">
                  S{st.stage}
                </span>
              )}
              <span className="truncate">{st.shortLabel}</span>
            </div>
          );
        })}
      </div>

      {/* Commander Lyra Aerospace Perimeter Security */}
      <section className="space-y-1.5">
        <h3 className="text-[11px] uppercase tracking-wider font-semibold text-rose-300 flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5" />
          Commander Lyra · Facility Security
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isBusy || techSpace.researchSecurityActive}
            onClick={() =>
              void runAction('sec_lab', () =>
                onDispatchQuickTask({
                  leader: 'commander',
                  actionId: 'secure_research_centre',
                  title: 'Secure Science & Research Centre',
                  description:
                    'Deploy security pylons and assign Guard Henrik & Guard Freya to protect the Science Centre.',
                })
              )
            }
            className="min-h-[38px] rounded-lg bg-[#151c33] hover:bg-[#1e2644] border border-rose-400/35 px-2.5 py-1.5 text-[11px] text-rose-100 font-medium disabled:opacity-45"
          >
            {techSpace.researchSecurityActive ? 'Lab Secured' : 'Secure Research Lab'}
          </button>
          <button
            type="button"
            disabled={isBusy || techSpace.launchSiteSecured}
            onClick={() =>
              void runAction('sec_pad', () =>
                onDispatchQuickTask({
                  leader: 'commander',
                  actionId: 'secure_launch_site',
                  title: 'Secure Launch Site Perimeter',
                  description:
                    'Activate Launch Site security floodlight towers and post guards around the launch pad.',
                })
              )
            }
            className="min-h-[38px] rounded-lg bg-[#151c33] hover:bg-[#1e2644] border border-rose-400/35 px-2.5 py-1.5 text-[11px] text-rose-100 font-medium disabled:opacity-45"
          >
            {techSpace.launchSiteSecured ? 'Launch Pad Secured' : 'Secure Launch Pad'}
          </button>
        </div>
      </section>

      {/* Joint Leadership Council (Real AI Cooperation on Demand) */}
      <section className="rounded-xl bg-[#11172d] border border-amber-300/30 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-200 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
            Joint Leadership Council
          </h3>
          <button
            type="button"
            disabled={councilLoading}
            onClick={() => void handleConveneCouncil()}
            className="min-h-[30px] px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/45 text-[10.5px] font-semibold text-amber-100 disabled:opacity-50"
          >
            {councilLoading ? 'Consulting AI...' : 'Convene Council'}
          </button>
        </div>
        <p className="text-[10.5px] text-slate-400 leading-snug">
          On-demand cooperation: calls Mayor Aldric&apos;s and Commander Lyra&apos;s own real AI
          providers separately while keeping private memories isolated.
        </p>
        {councilResult && !councilResult.ok && (
          <p className="text-[11px] text-amber-300 leading-snug">{councilResult.reason}</p>
        )}
        {councilResult && councilResult.ok && (
          <div className="space-y-1.5 text-[11px]">
            <div className="rounded-lg bg-amber-500/10 border border-amber-300/25 p-2">
              <div className="text-[10px] font-semibold text-amber-200">
                Mayor Aldric · {councilResult.mayorProvider}
              </div>
              <p className="text-slate-100 mt-0.5 leading-snug">{councilResult.mayorNote}</p>
            </div>
            <div className="rounded-lg bg-rose-500/10 border border-rose-400/25 p-2">
              <div className="text-[10px] font-semibold text-rose-200">
                Commander Lyra · {councilResult.commanderProvider}
              </div>
              <p className="text-slate-100 mt-0.5 leading-snug">{councilResult.commanderReply}</p>
            </div>
          </div>
        )}
      </section>

      {/* Final Launch Inspection Checklist & World Owner Launch Authorization */}
      <section className="rounded-xl bg-[#10162b] border border-cyan-300/35 p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] uppercase tracking-wider font-semibold text-cyan-200">
            Final Launch Inspection
          </h3>
          <span
            className={`font-mono-num text-[11px] font-semibold ${
              techSpace.inspection.readyForLaunch ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {techSpace.inspection.passedCount}/{techSpace.inspection.totalChecks} Passed
          </span>
        </div>

        <ul className="space-y-1">
          {techSpace.inspection.checks.map((chk) => (
            <li
              key={chk.id}
              className="flex items-start gap-1.5 text-[10.5px] leading-snug"
            >
              {chk.passed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div>
                <span className={chk.passed ? 'text-emerald-100 font-medium' : 'text-slate-200'}>
                  {chk.label}:
                </span>{' '}
                <span className="text-slate-400">{chk.detail}</span>
              </div>
            </li>
          ))}
        </ul>

        <button
          type="button"
          disabled={isBusy || isLaunching || !techSpace.inspection.readyForLaunch}
          onClick={() => void runAction('launch', () => onAuthorizeLaunch())}
          className={`w-full min-h-[42px] rounded-xl text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-colors ${
            techSpace.inspection.readyForLaunch && !isLaunching
              ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-[#070b14]'
              : 'bg-slate-800 text-slate-400 border border-white/10 cursor-not-allowed'
          }`}
        >
          <Rocket className="w-4 h-4" />
          {isLaunching
            ? techSpace.launchPhase === 'countdown'
              ? `T-MINUS ${techSpace.launchCountdownSec.toFixed(1)}s`
              : techSpace.launchPhase === 'ignition'
                ? 'MAIN ENGINES IGNITING...'
                : 'LIFTOFF — ASCENDING TO ORBIT!'
            : techSpace.inspection.readyForLaunch
              ? 'AUTHORIZE FIRST SPACE LAUNCH'
              : 'LAUNCH BLOCKED — COMPLETE INSPECTION'}
        </button>
      </section>
    </div>
  );
};
