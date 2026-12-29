export type BayId = 'litho' | 'etch' | 'dep' | 'metro' | 'wet' | 'immersion';
export type NodeId = 'n55' | 'n28' | 'n20';
export type StaffRoleId = 'pe' | 'mfg' | 'pie' | 'fac';
export type RfqAction = 'accept' | 'raise' | 'lta' | 'reject';
export type ScenarioId = 'fund' | 'grassroots' | 'embargo';
export type EventCategory = 'supply' | 'facility' | 'market' | 'hr' | 'policy' | 'tech';

export interface ScenarioConfig {
  id: ScenarioId;
  name: string;
  difficulty: string;
  tagline: string;
  description: string;
  initialCash: number;
  initialReputation: number;
  equityRounds: number;
  altCostMult: number;
  subsidyMult: number;
  altYieldBonus: number;
  banNewLitho: boolean;
  initialAllAlt: boolean;
}

export interface EventOption {
  label: string;
  hint: string;
  apply: (state: FabState) => void;
}

export interface FabEvent {
  id: string;
  category: EventCategory;
  title: string;
  desc: string;
  options: EventOption[];
}

export interface BayConfig {
  id: BayId;
  short: string;
  name: string;
  capPerUnit: number;
  maxSlots: number;
  newCost: number;
  altCost: number;
  lead: number;
  altLabel: string;
  side: 'top' | 'bottom';
  col: number;
  special20nm?: boolean;
}

export interface NodeConfig {
  id: NodeId;
  name: string;
  tag: string;
  aspUsd: number;
  matCostPerW: number;
  rdCost: number;
  rdMonths: number;
  cycleBeta: number;
}

export interface ToolSlot {
  status: 'active' | 'building';
  isAlt: boolean;
  monthsLeft: number;
}

export interface PipelineTask {
  type: 'cleanroom' | 'node';
  key: string;
  name: string;
  monthsLeft: number;
}

export interface RfqOffer {
  id: number;
  clientName: string;
  clientTier: string;
  nodeKey: NodeId;
  wpm: number;
  offerUsd: number;
  minYield: number;
  months: number;
  expiresIn: number;
}

export interface ActiveContract {
  id: number;
  clientName: string;
  nodeKey: NodeId;
  wpm: number;
  priceUsd: number;
  minYield: number;
  monthsLeft: number;
  isLta: boolean;
}

export interface MonthlyPnl {
  revenue: number;
  contractRev: number;
  spotRev: number;
  penalty: number;
  matCost: number;
  powerMaint: number;
  laborCost: number;
  depreciation: number;
  rdCost: number;
  interest: number;
  totalCost: number;
  netProfit: number;
  cashflow: number;
  effectiveWpm: number;
  rawCap: number;
  utilPct: number;
}

export interface HistoryPoint {
  label: string;
  revenue: number;
  totalCost: number;
  effK: number;
  netProfit: number;
}

export interface FabCapMetrics {
  bayCaps: Record<BayId, number>;
  rawEquipCap: number;
  installedCap: number;
  bottleneckId: BayId;
  immersionCap: number;
}

export interface FabState {
  scenarioId: ScenarioId;
  month: number;
  cash: number;
  debt: number;
  reputation: number;
  equityRoundsLeft: number;
  cleanroomCap: number;
  fabAssetCost: number;
  equipAssetCost: number;
  slots: Record<BayId, (ToolSlot | null)[]>;
  stats: { newCount: number; altCount: number };
  nodes: Record<NodeId, { unlocked: boolean; researching: number }>;
  mix: Record<NodeId, number>;
  yieldPct: number;
  rdLevel: 0 | 1 | 2;
  staff: Record<StaffRoleId, number>;
  pipeline: PipelineTask[];
  rfqs: RfqOffer[];
  contracts: ActiveContract[];
  claimedSubsidies: Record<string, boolean>;
  seenEventIds: string[];
  pendingEventId: string | null;
  matCostMult: number;
  tempCapDebuffMonths: number;
  cycleBoostMonths: number;
  cycleBoostVal: number;
  profitStreak: number;
  won: boolean;
  lost: boolean;
  endless: boolean;
  nextOrderId: number;
  history: HistoryPoint[];
  logs: string[];
  lastPnl: MonthlyPnl;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
}
