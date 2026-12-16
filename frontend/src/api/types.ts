export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
  requestId?: string;
}

export interface AccountView {
  id: number;
  name: string;
  type: string;
  typeLabel: string;
  nature: 'ASSET' | 'LIABILITY';
  balance: string;
  lastSnapshotAt: string | null;
  pendingGapCount: number;
  sortOrder: number;
  institution: string | null;
  accountNoTail: string | null;
  startDate: string;
  status: 'ACTIVE' | 'ARCHIVED';
  version: number;
  remark: string | null;
}

export interface AccountDetail {
  account: AccountView;
  monthIn: string;
  monthOut: string;
}

export interface SnapshotView {
  id: number;
  snapshotAt: string;
  balance: string;
  source: string;
  remark: string | null;
  createdAt: string;
  initial: boolean;
}

export interface AttributionView {
  id: number;
  categoryId: number;
  categoryName: string;
  amount: string;
  note: string | null;
  createdAt: string;
}

export interface IntervalView {
  id: number;
  accountId: number;
  accountName: string;
  startAt: string;
  endAt: string;
  openingBalance: string;
  flowIn: string;
  flowOut: string;
  expectedBalance: string;
  closingBalance: string;
  gapAmount: string;
  gapType: 'UNKNOWN_IN' | 'UNKNOWN_OUT' | 'FLAT';
  status: 'OPEN' | 'PARTIAL' | 'EXPLAINED' | 'IGNORED' | 'ARCHIVED';
  ignored: boolean;
  attributedAmount: string;
  remainingAmount: string;
  transactionCount: number;
  attributions: AttributionView[];
  computedAt: string;
}

export interface SnapshotResult {
  snapshot: SnapshotView;
  accountBalance: string;
  reconciliation: IntervalView | null;
  affectedIntervals: IntervalView[];
}

export interface SnapshotPreview {
  previousBalance: string | null;
  previousAt: string | null;
  flowIn: string;
  flowOut: string;
  expectedBalance: string | null;
  gapAmount: string | null;
  gapType: string | null;
  scope: string;
}

export interface TransactionView {
  id: number;
  accountId: number;
  accountName: string;
  occurredAt: string;
  direction: 'IN' | 'OUT';
  amount: string;
  categoryId: number | null;
  categoryName: string | null;
  source: string;
  transferGroupId: number | null;
  transferPeer: string | null;
  installmentPeriodId: number | null;
  remark: string | null;
  editable: boolean;
  deletable: boolean;
  installmentLabel: string | null;
}

export interface CategoryView {
  id: number;
  name: string;
  direction: 'IN' | 'OUT';
  system: boolean;
  sortOrder: number;
}

export interface TimelineEntry {
  type: string;
  date: string;
  at: string | null;
  title: string;
  subtitle: string | null;
  amount: string | null;
  balance: string | null;
  direction: 'IN' | 'OUT' | null;
  accountId: number;
  accountName: string;
  categoryName: string | null;
  status: string | null;
  gapType: 'UNKNOWN_IN' | 'UNKNOWN_OUT' | null;
  reconciliationId: number | null;
  coverage: 'OK' | 'TIGHT' | 'SHORT' | null;
  pendingConfirm: boolean;
  seq: number | null;
  periods: number | null;
  installmentPeriodId: number | null;
  incomePlanPeriodId: number | null;
  sortWeight: number;
}

export interface PendingGap {
  count: number;
  totalAmount: string;
}

export interface ProjectionSummary {
  overdraftRisk: boolean;
  maxShortfall: string;
  riskDate: string | null;
  accountName: string | null;
  note: string;
}

export interface ProjectionPoint {
  date: string;
  balance: string;
  income: string;
  expense: string;
  risk: boolean;
}

export interface ProjectionView {
  accountId: number;
  accountName: string;
  startBalance: string;
  asOf: string | null;
  from: string;
  to: string;
  minBalance: string;
  minDate: string;
  overdraftRisk: boolean;
  maxShortfall: string;
  riskDate: string | null;
  note: string;
  points: ProjectionPoint[];
  riskPoints: ProjectionPoint[];
}

export interface TimelineView {
  today: string;
  granularity: string;
  from: string;
  to: string;
  future: TimelineEntry[];
  past: TimelineEntry[];
  pendingGap: PendingGap;
  futureDueTotal: string;
  futureIncomeTotal: string;
  pastInTotal: string;
  pastOutTotal: string;
  projection: ProjectionSummary;
}

export interface InstallmentPeriodView {
  id: number;
  planId: number;
  seq: number;
  dueDate: string;
  amount: string;
  status: 'PENDING' | 'PAID' | 'SKIPPED' | 'CANCELLED';
  coverage: 'OK' | 'TIGHT' | 'SHORT' | null;
  accountId: number;
  accountName: string;
  paidOn: string | null;
  overdue: boolean;
}

export interface InstallmentPlanView {
  id: number;
  name: string;
  totalAmount: string;
  periods: number;
  periodAmount: string;
  paidAmount: string;
  remainingAmount: string;
  feeAmount: string;
  feeMode: 'SHARE' | 'FIRST';
  dueDay: number;
  firstDueDate: string;
  nextDueDate: string | null;
  nextAmount: string | null;
  coverage: 'OK' | 'TIGHT' | 'SHORT' | null;
  accountId: number;
  accountName: string;
  status: 'ACTIVE' | 'FINISHED' | 'CANCELLED';
  remark: string | null;
  paidCount: number;
  pendingCount: number;
}

export interface InstallmentPlanDetail {
  plan: InstallmentPlanView;
  periods: InstallmentPeriodView[];
  projection: ProjectionView | null;
}

export interface UpcomingView {
  days: number;
  totalAmount: string;
  items: InstallmentPeriodView[];
}

export interface IncomePlanView {
  id: number;
  name: string;
  amount: string;
  periodDay: number;
  accountId: number;
  accountName: string;
  categoryId: number | null;
  categoryName: string | null;
  startMonth: string;
  endMonth: string | null;
  status: string;
  nextDate: string | null;
  nextAmount: string | null;
  receivedCount: number;
  totalCount: number;
  lastPeriodDate: string | null;
  remark: string | null;
}

export interface IncomePeriodView {
  id: number;
  planId: number;
  periodDate: string;
  plannedAmount: string;
  actualAmount: string | null;
  actualDate: string | null;
  status: 'PLANNED' | 'RECEIVED' | 'SKIPPED';
  planName: string;
  accountName: string;
  accountId: number;
  confirmable: boolean;
}

/** 单笔收入（非工资）：未来为预计，确认后为已到账 */
export interface IncomeRecordView {
  id: number;
  expectedDate: string;
  actualDate: string | null;
  amount: string;
  accountId: number;
  accountName: string;
  categoryId: number;
  categoryName: string;
  status: 'PLANNED' | 'RECEIVED';
  remark: string | null;
}

export interface IncomePlanDetail {
  plan: IncomePlanView;
  periods: IncomePeriodView[];
}

export interface Overview {
  netWorth: string;
  totalAssets: string;
  totalLiabilities: string;
  accountCount: number;
  oldestSnapshotAt: string | null;
  oldestSnapshotAccount: string | null;
  pendingGap: PendingGap;
  accounts: AccountView[];
  upcoming: UpcomingView;
  recent: TimelineEntry[];
  overdraftRisk: boolean;
  overdraftAmount: string;
  overdraftDate: string | null;
}
