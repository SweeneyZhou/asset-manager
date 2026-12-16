/** 金额与日期展示工具：后端金额一律是两位小数字符串，日期带 +08:00 偏移。 */

export function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(num)) {
    return String(value);
  }
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function signedMoney(value: string | null | undefined, direction: 'IN' | 'OUT' | null): string {
  if (value === null || value === undefined) {
    return '—';
  }
  const absolute = money(value);
  if (direction === 'IN') {
    return `+${absolute}`;
  }
  if (direction === 'OUT') {
    return `−${absolute}`;
  }
  return absolute;
}

export function shortDate(iso: string | null | undefined): string {
  return iso ? iso.slice(5, 10) : '—';
}

export function datePart(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '—';
}

export function timePart(iso: string | null | undefined): string {
  return iso ? iso.slice(11, 16) : '';
}

export function dateTime(iso: string | null | undefined): string {
  return iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '—';
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function weekday(date: string | null | undefined): string {
  if (!date) {
    return '';
  }
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00+08:00`);
  return WEEKDAYS[parsed.getUTCDay()] ?? '';
}

export function today(): string {
  const now = new Date();
  const shanghai = new Date(now.getTime() + (now.getTimezoneOffset() + 480) * 60000);
  return shanghai.toISOString().slice(0, 10);
}

/** datetime-local 输入框需要的格式：YYYY-MM-DDTHH:mm（按上海时区） */
export function nowInput(): string {
  const now = new Date();
  const shanghai = new Date(now.getTime() + (now.getTimezoneOffset() + 480) * 60000);
  return shanghai.toISOString().slice(0, 16);
}

export function toServerTime(input: string): string {
  if (!input) {
    return nowInput() + ':00+08:00';
  }
  const normalized = input.length === 16 ? `${input}:00` : input;
  return `${normalized}+08:00`;
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function addDays(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00+08:00`);
  parsed.setDate(parsed.getDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export const COVERAGE_LABEL: Record<string, string> = {
  OK: '充足',
  TIGHT: '临界',
  SHORT: '不足',
};

export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  BANK_CARD: '银行卡',
  PAYMENT: '支付账户',
  MONEY_FUND: '货币基金',
  CASH: '现金',
  PREPAID: '储值账户',
  CREDIT_CARD: '信用卡',
  LOAN: '消费贷',
  OTHER: '其他',
};

export const GAP_LABEL: Record<string, string> = {
  UNKNOWN_OUT: '未知出项',
  UNKNOWN_IN: '未知进项',
  FLAT: '已平',
};

export const INTERVAL_STATUS_LABEL: Record<string, string> = {
  OPEN: '待归因',
  PARTIAL: '部分归因',
  EXPLAINED: '已归因',
  IGNORED: '已忽略',
  ARCHIVED: '已归档',
};
