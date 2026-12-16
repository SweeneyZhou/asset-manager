/**
 * 金额与日期展示工具：后端金额一律是两位小数字符串，日期带 +08:00 偏移。
 * 日期用 dayjs 解析与格式化，并统一按东八区计算“今天”，避免运行环境时区造成偏差。
 */
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

const SHANGHAI_OFFSET_MINUTES = 480;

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

/** 金额数字（供 antd Statistic 使用），空值按 0 处理 */
export function amountNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isNaN(num) ? 0 : num;
}

/** 表单金额统一成后端需要的两位小数字符串 */
export function toAmount(value: string | number | null | undefined): string {
  const num = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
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
  return WEEKDAYS[dayjs(date.slice(0, 10), 'YYYY-MM-DD').day()] ?? '';
}

/** 东八区的今天，格式 YYYY-MM-DD */
export function today(): string {
  return dayjs().utcOffset(SHANGHAI_OFFSET_MINUTES).format('YYYY-MM-DD');
}

/** 东八区的当前时刻，格式 YYYY-MM-DDTHH:mm（与 antd DatePicker showTime 的 value 格式一致） */
export function nowInput(): string {
  return dayjs().utcOffset(SHANGHAI_OFFSET_MINUTES).format('YYYY-MM-DDTHH:mm');
}

export function toServerTime(input: string): string {
  if (!input) {
    return `${nowInput()}:00+08:00`;
  }
  const normalized = input.length === 16 ? `${input}:00` : input;
  return `${normalized}+08:00`;
}

/** 把后端 YYYY-MM-DD / YYYY-MM-DDTHH:mm 字符串转成 DatePicker 可用的 dayjs 对象（不涉及时区换算） */
export function parseDay(value: string | null | undefined) {
  return value ? dayjs(value.slice(0, 10), 'YYYY-MM-DD') : null;
}

export function parseDateTime(value: string | null | undefined) {
  return value ? dayjs(value.slice(0, 16), 'YYYY-MM-DDTHH:mm') : null;
}

export function parseMonth(value: string | null | undefined) {
  return value ? dayjs(value.slice(0, 7), 'YYYY-MM') : null;
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function addDays(date: string, days: number): string {
  return dayjs(date, 'YYYY-MM-DD').add(days, 'day').format('YYYY-MM-DD');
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

/** Tag 颜色：余额充足性 */
export function coverageColor(value: string | null | undefined): string {
  return value === 'SHORT' ? 'red' : value === 'TIGHT' ? 'orange' : 'green';
}

/** Tag 颜色：区间状态 */
export function intervalColor(status: string | null | undefined): string {
  if (status === 'EXPLAINED') {
    return 'green';
  }
  if (status === 'IGNORED' || status === 'ARCHIVED') {
    return 'default';
  }
  return 'orange';
}
