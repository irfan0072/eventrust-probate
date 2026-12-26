/** All money is integer cents; all shares are integer basis points (10000 = 100%). */
export type Cents = number;
export type Bps = number;
export type Role = 'attorney' | 'executor' | 'beneficiary' | 'admin';

export const STAGES = ['Intake', 'Inventory and appraisal', 'Creditor review', 'Distribution review', 'Completed'] as const;
export type Stage = (typeof STAGES)[number];

export interface Estate {
  id: string; caseId: string; name: string; decedent: string; dateOfDeath: string; jurisdiction: string; court: string;
  executor: string; attorney: string; stage: Stage; notes: string; createdAt: string; updatedAt: string;
}
export type Inclusion = 'included' | 'excluded' | 'unresolved';
export const ASSET_CATEGORIES = ['Real property', 'Investments', 'Cash and savings', 'Vehicle', 'Personal property', 'Business interest', 'Insurance', 'Other'] as const;
export interface Asset {
  id: string; estateId: string; name: string; category: string; valueCents: Cents; liquid: boolean; inclusion: Inclusion;
  verified: boolean; evidenceIds: string[]; account: string; note: string;
}
export type ObligationKind = 'liability' | 'expense' | 'reserve';
export interface Obligation {
  id: string; estateId: string; name: string; kind: ObligationKind; category: string; amountCents: Cents;
  status: 'confirmed' | 'pending' | 'disputed' | 'settled'; verified: boolean; evidenceIds: string[]; creditor: string; note: string;
}
export interface Beneficiary {
  id: string; estateId: string; name: string; relationship: string; shareBps: Bps; email: string;
  preference: 'Email' | 'Post' | 'Telephone' | 'Portal'; verified: boolean; instructionDocId: string; instruction: string;
}
export interface DocSection { heading: string; text: string }
export type FieldType = 'name' | 'date' | 'money' | 'percent' | 'category';
export interface ExtractedField {
  id: string; type: FieldType; label: string; value: string; cents?: Cents; bps?: Bps; evidence: string; section: number;
  confidence: 'high' | 'medium' | 'low'; status: 'pending' | 'accepted' | 'rejected'; appliedTo?: string;
}
export interface Doc {
  id: string; estateId: string; title: string; category: string; version: number; date: string; source: string;
  status: 'missing' | 'received' | 'reviewed'; required: boolean; sections: DocSection[]; fields: ExtractedField[];
  /** Valuations this document supports, linked to asset ids. Drives conflict detection. */
  valuations: { assetId: string; cents: Cents; section: number }[]; synthetic: boolean; contentHash?: string;
}
export type Priority = 'low' | 'medium' | 'high' | 'critical';
export interface Task {
  id: string; estateId: string; title: string; owner: string; priority: Priority; due: string;
  status: 'open' | 'in progress' | 'blocked' | 'done'; dependsOn: string[]; evidenceIds: string[]; ruleKey?: string; note: string; completedAt?: string;
}
export const FILING_STAGES = ['Preparation', 'Internal review', 'Ready to file', 'Recorded as filed', 'Acknowledgement recorded'] as const;
export interface Filing {
  id: string; estateId: string; title: string; court: string; stage: number; due: string; reference: string; ackReference: string; history: { at: string; note: string }[];
}
export type Tone = 'Warm' | 'Formal' | 'Concise';
export interface Message {
  id: string; estateId: string; beneficiaryId: string; to: string; subject: string; body: string; tone: Tone;
  status: 'draft' | 'in review' | 'simulated outbox'; createdAt: string; updatedAt: string; origin: string; submittedById?: string; approvedBy?: string; approvedById?: string;
}
export interface ScenarioAdjustments {
  assetValues: Record<string, Cents>; saleCostsCents: Cents; extraClaimsCents: Cents; extraExpensesCents: Cents; reserveDeltaCents: Cents; shares: Record<string, Bps>;
}
export interface Scenario {
  id: string; estateId: string; name: string; adjustments: ScenarioAdjustments; createdAt: string;
  baselineDistributable: Cents; simulatedDistributable: Cents; baselineDigest?: string;
}
export interface Approval {
  estateId: string; status: 'Draft' | 'Review requested' | 'Approved simulation'; fingerprint: string; distributableCents: Cents;
  requestedBy?: string; requestedById?: string; requestedAt?: string; approvedBy?: string; approvedById?: string; approvedAt?: string; note?: string; invalidatedReason?: string;
  /** The exact inputs the reviewer saw. The fingerprint is only a short label for it. */
  snapshot?: ApprovalSnapshot; history?: ApprovalEvent[];
}
export type SnapshotRecord = { label: string } & Record<string, string | number | boolean>;
export interface ApprovalSnapshot { v: number; policy: Pick<Settings['policy'], 'requireEvidence' | 'requireBeneficiaryVerification' | 'requireObligationVerification' | 'version'>; records: Record<string, SnapshotRecord> }
export interface ApprovalEvent { event: 'requested' | 'approved' | 'invalidated' | 'returned'; at: string; actor: string; actorId: string; reason: string; distributableCents: Cents }
export type AgentId = 'intake' | 'evidence' | 'timeline' | 'financial' | 'communication' | 'governance' | 'orchestrator';
export type Severity = 'critical' | 'warning' | 'info';
export type RefType = 'asset' | 'obligation' | 'beneficiary' | 'document' | 'task' | 'filing' | 'message' | 'estate' | 'knowledge' | 'memory';
export interface Ref { type: RefType; id: string; label: string; section?: number; quote?: string }
export interface Finding {
  id: string; estateId: string; key: string; agent: AgentId; severity: Severity; title: string; detail: string; refs: Ref[];
  recommendation: string; link: string; status: 'open' | 'accepted' | 'dismissed'; runId: string; at: string;
}
export interface TraceStep { agent: AgentId; name: string; status: 'completed' | 'skipped' | 'failed'; ms: number; refs: string[]; result: string }
export interface AgentRun { id: string; estateId: string; at: string; request: string; mode: 'Local Rules' | 'Live AI'; durationMs: number; trace: TraceStep[]; findings: number }
export interface MemoryFact { id: string; scope: 'case' | 'organization'; estateId?: string; fact: string; source: string; at: string; approved: boolean }
export interface KnowledgeArticle { id: string; estateId?: string; title: string; category: string; text: string; version: number; updatedAt: string }
export interface Draft { id: string; estateId: string; template: string; title: string; body: string; createdAt: string; updatedAt: string }
export interface RuleLog { id: string; key: string; ruleId: RuleId; estateId: string; trigger: string; action: string; result: string; at: string }
export type RuleId = 'intakeChecklist' | 'missingEvidence' | 'reminders' | 'overdueCritical' | 'valuationConflict' | 'recalculate' | 'invalidShares' | 'unlockDependents' | 'simulatedOutbox';
export interface AuditEvent {
  id: string; at: string; role: Role; actor: string; estateId: string; action: string; recordType: string; recordId: string; record: string;
  before: string; after: string; source: string; outcome: 'success' | 'blocked' | 'invalidated';
}
export interface Settings {
  reminderDays: number; rules: Record<RuleId, boolean>; agents: Record<Exclude<AgentId, 'orchestrator'>, boolean>;
  policy: { requireEvidence: boolean; requireBeneficiaryVerification: boolean; requireObligationVerification: boolean; requireMessageReview: boolean; version?: number };
  retentionDays: number; localOnly: boolean; externalConsent: boolean; organization: string;
}
export interface AppState {
  version: number; seededAt: string; role: Role; estateId: string;
  estates: Estate[]; assets: Asset[]; obligations: Obligation[]; beneficiaries: Beneficiary[]; documents: Doc[]; tasks: Task[]; filings: Filing[];
  messages: Message[]; scenarios: Scenario[]; approvals: Approval[]; findings: Finding[]; runs: AgentRun[]; memory: MemoryFact[]; knowledge: KnowledgeArticle[];
  drafts: Draft[]; ruleLog: RuleLog[]; audit: AuditEvent[]; settings: Settings;
}
