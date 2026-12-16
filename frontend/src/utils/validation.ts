import type { FormRule } from 'antd';

const AMOUNT_PATTERN = /^-?\d+(\.\d{1,2})?$/;

/** 金额校验：必填 + 最多两位小数（与后端口径一致，不做四舍五入） */
export function amountRules(required = true): FormRule[] {
  return [
    ...(required ? [{ required: true, message: '请输入金额' } as FormRule] : []),
    { pattern: AMOUNT_PATTERN, message: '金额最多两位小数' },
  ];
}
