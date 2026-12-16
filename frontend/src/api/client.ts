import { appConfig } from '../config/env';
import type {
  AccountDetail,
  AccountView,
  ApiEnvelope,
  CategoryView,
  IncomePlanDetail,
  IncomePlanView,
  IncomeRecordView,
  InstallmentPlanDetail,
  InstallmentPlanView,
  IntervalView,
  Overview,
  ProjectionView,
  SnapshotPreview,
  SnapshotResult,
  SnapshotView,
  TimelineView,
  TransactionView,
  UpcomingView,
} from './types';

const AUTH_KEY = 'asset.auth';

export class ApiError extends Error {
  readonly code: number;
  readonly status: number;

  constructor(message: string, status: number, code: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getAuth(): string | null {
  return sessionStorage.getItem(AUTH_KEY);
}

export function setAuth(username: string, password: string): string {
  const token = btoa(`${username}:${password}`);
  sessionStorage.setItem(AUTH_KEY, token);
  return token;
}

export function clearAuth(): void {
  sessionStorage.removeItem(AUTH_KEY);
}

function buildUrl(path: string): string {
  const base = appConfig.apiBaseUrl.endsWith('/')
    ? appConfig.apiBaseUrl.slice(0, -1)
    : appConfig.apiBaseUrl;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = getAuth();
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(auth ? { Authorization: `Basic ${auth}` } : {}),
      ...init.headers,
    },
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.code !== 0)) {
    const message = payload?.message ?? `请求失败：${response.status}`;
    const code = payload?.code ?? response.status;
    throw new ApiError(message, response.status, code);
  }
  return (payload as ApiEnvelope<T>).data;
}

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export interface AccountFormPayload {
  name: string;
  type: string;
  nature: string;
  balance: string;
  startDate: string;
  institution?: string;
  accountNoTail?: string;
  remark?: string;
}

export interface FlowPayload {
  occurredOn: string;
  direction: 'IN' | 'OUT';
  amount: string;
  categoryId: number;
  remark?: string;
  occurredAt?: string;
}

export const api = {
  session: () =>
    request<{ authRequired: boolean; authenticated: boolean; username: string | null }>('/v1/auth/session'),

  overview: () => request<Overview>('/v1/dashboard/overview'),
  projection: (accountId: number, horizonDays = 90) =>
    request<ProjectionView>(`/v1/dashboard/projection${qs({ accountId, horizonDays })}`),

  accounts: (status?: string) => request<AccountView[]>(`/v1/accounts${qs({ status })}`),
  account: (id: number) => request<AccountDetail>(`/v1/accounts/${id}`),
  createAccount: (body: AccountFormPayload) =>
    request<AccountDetail>('/v1/accounts', { method: 'POST', body: JSON.stringify(body) }),
  updateAccount: (id: number, body: Partial<AccountFormPayload>) =>
    request<AccountView>(`/v1/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  archiveAccount: (id: number) => request<AccountView>(`/v1/accounts/${id}:archive`, { method: 'POST' }),
  restoreAccount: (id: number) => request<AccountView>(`/v1/accounts/${id}:restore`, { method: 'POST' }),

  snapshots: (accountId: number) => request<SnapshotView[]>(`/v1/accounts/${accountId}/snapshots`),
  createSnapshot: (
    accountId: number,
    body: { snapshotAt: string; balance: string; remark?: string; overwrite?: boolean; version?: number; flows?: FlowPayload[] },
  ) => request<SnapshotResult>(`/v1/accounts/${accountId}/snapshots`, { method: 'POST', body: JSON.stringify(body) }),
  previewSnapshot: (
    accountId: number,
    body: { snapshotAt: string; balance: string; flows?: FlowPayload[] },
  ) =>
    request<SnapshotPreview>(`/v1/accounts/${accountId}/snapshots:preview`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSnapshot: (id: number, body: { balance?: string; snapshotAt?: string; remark?: string }) =>
    request<SnapshotResult>(`/v1/snapshots/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteSnapshot: (id: number) => request<void>(`/v1/snapshots/${id}`, { method: 'DELETE' }),

  intervals: (accountId: number, status?: string) =>
    request<IntervalView[]>(`/v1/accounts/${accountId}/reconciliations${qs({ status })}`),
  interval: (id: number) => request<IntervalView>(`/v1/reconciliations/${id}`),
  attribute: (id: number, items: { categoryId: number; amount: string; note?: string }[]) =>
    request<IntervalView>(`/v1/reconciliations/${id}/attributions`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  revokeAttribution: (id: number) => request<IntervalView>(`/v1/attributions/${id}`, { method: 'DELETE' }),
  ignoreInterval: (id: number) => request<IntervalView>(`/v1/reconciliations/${id}:ignore`, { method: 'POST' }),
  restoreInterval: (id: number) => request<IntervalView>(`/v1/reconciliations/${id}:restore`, { method: 'POST' }),

  transactions: (params: { accountIds?: number[]; direction?: string; from?: string; to?: string; limit?: number }) =>
    request<TransactionView[]>(
      `/v1/transactions${qs({
        accountIds: params.accountIds?.length ? params.accountIds.join(',') : undefined,
        direction: params.direction,
        from: params.from,
        to: params.to,
        limit: params.limit ?? 200,
      })}`,
    ),
  createTransaction: (body: {
    accountId: number;
    occurredAt: string;
    direction: 'IN' | 'OUT';
    amount: string;
    categoryId: number;
    remark?: string;
  }) => request<TransactionView>('/v1/transactions', { method: 'POST', body: JSON.stringify(body) }),
  updateTransaction: (id: number, body: { occurredAt?: string; amount?: string; categoryId?: number; remark?: string }) =>
    request<TransactionView>(`/v1/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTransaction: (id: number) => request<void>(`/v1/transactions/${id}`, { method: 'DELETE' }),
  transfer: (body: { fromAccountId: number; toAccountId: number; amount: string; occurredAt: string; remark?: string }) =>
    request<unknown>('/v1/transfers', { method: 'POST', body: JSON.stringify(body) }),
  deleteTransfer: (groupId: number) => request<void>(`/v1/transfers/${groupId}`, { method: 'DELETE' }),
  categories: () => request<CategoryView[]>('/v1/categories'),

  timeline: (params: {
    accountIds?: number[];
    types?: string[];
    from?: string;
    to?: string;
    granularity?: string;
    pendingOnly?: boolean;
  }) =>
    request<TimelineView>(
      `/v1/timeline${qs({
        accountIds: params.accountIds?.length ? params.accountIds.join(',') : undefined,
        types: params.types?.length ? params.types.join(',') : undefined,
        from: params.from,
        to: params.to,
        granularity: params.granularity,
        pendingOnly: params.pendingOnly,
      })}`,
    ),
  pendingGaps: () => request<{ count: number; totalAmount: string }>('/v1/timeline/pending-gaps'),

  installments: (status?: string) => request<InstallmentPlanView[]>(`/v1/installments${qs({ status })}`),
  installment: (id: number) => request<InstallmentPlanDetail>(`/v1/installments/${id}`),
  upcoming: (days: number) => request<UpcomingView>(`/v1/installments/upcoming${qs({ days })}`),
  createInstallment: (body: {
    name: string;
    totalAmount: string;
    periods: number;
    firstDueDate: string;
    dueDay: number;
    accountId: number;
    feeAmount?: string;
    feeMode?: string;
    remark?: string;
  }) => request<InstallmentPlanDetail>('/v1/installments', { method: 'POST', body: JSON.stringify(body) }),
  updateInstallment: (id: number, body: { name?: string; accountId?: number; remark?: string }) =>
    request<InstallmentPlanView>(`/v1/installments/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  settleInstallment: (id: number) =>
    request<InstallmentPlanDetail>(`/v1/installments/${id}:settle`, { method: 'POST' }),
  deleteInstallment: (id: number) => request<void>(`/v1/installments/${id}`, { method: 'DELETE' }),
  payPeriod: (id: number, paidOn: string) =>
    request<InstallmentPlanDetail>(`/v1/installment-periods/${id}:pay`, {
      method: 'POST',
      body: JSON.stringify({ paidOn }),
    }),
  skipPeriod: (id: number) =>
    request<InstallmentPlanDetail>(`/v1/installment-periods/${id}:skip`, { method: 'POST' }),

  incomePlans: () => request<IncomePlanView[]>('/v1/income-plans'),
  incomePlan: (id: number) => request<IncomePlanDetail>(`/v1/income-plans/${id}`),
  createIncomePlan: (body: {
    name: string;
    amount: string;
    periodDay: number;
    accountId: number;
    categoryId?: number;
    startMonth?: string;
    endMonth?: string;
    months?: number;
    remark?: string;
  }) => request<IncomePlanDetail>('/v1/income-plans', { method: 'POST', body: JSON.stringify(body) }),
  updateIncomePlan: (id: number, body: Record<string, unknown>) =>
    request<IncomePlanDetail>(`/v1/income-plans/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteIncomePlan: (id: number) => request<void>(`/v1/income-plans/${id}`, { method: 'DELETE' }),
  confirmIncome: (periodId: number, body: { actualDate?: string; actualAmount?: string }) =>
    request<IncomePlanDetail>(`/v1/income-plan-periods/${periodId}:confirm`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  extendIncomePlan: (id: number, months = 12) =>
    request<IncomePlanDetail>(`/v1/income-plans/${id}:extend`, {
      method: 'POST',
      body: JSON.stringify({ months }),
    }),

  incomeRecords: () => request<IncomeRecordView[]>('/v1/income-records'),
  createIncomeRecord: (body: {
    amount: string;
    date: string;
    accountId: number;
    categoryId?: number;
    remark?: string;
  }) => request<IncomeRecordView>('/v1/income-records', { method: 'POST', body: JSON.stringify(body) }),
  confirmIncomeRecord: (id: number, body: { actualDate?: string; actualAmount?: string }) =>
    request<IncomeRecordView>(`/v1/income-records/${id}:confirm`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteIncomeRecord: (id: number) => request<void>(`/v1/income-records/${id}`, { method: 'DELETE' }),
};
