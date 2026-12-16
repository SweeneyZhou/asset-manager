import { useState } from 'react';
import { DatePicker, Form, Input, InputNumber, Modal, Select } from 'antd';
import { message } from '../../utils/feedback';
import type { Dayjs } from 'dayjs';
import { api } from '../../api/client';
import type { AccountView } from '../../api/types';
import { parseDay, toAmount, today } from '../../utils/format';
import { amountRules } from '../../utils/validation';

interface Values {
  name: string;
  accountId: string;
  totalAmount: string;
  periods: number;
  firstDueDate: Dayjs;
  dueDay: number;
  feeAmount?: string;
  feeMode: 'SHARE' | 'FIRST';
  remark?: string;
}

export default function InstallmentForm({
  accounts,
  onClose,
  onSaved,
}: {
  accounts: AccountView[];
  onClose: () => void;
  onSaved: (planId: number) => void;
}) {
  const active = accounts.filter((item) => item.status === 'ACTIVE');
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    let values: Values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const detail = await api.createInstallment({
        name: values.name.trim(),
        totalAmount: toAmount(values.totalAmount),
        periods: values.periods,
        firstDueDate: values.firstDueDate.format('YYYY-MM-DD'),
        dueDay: values.dueDay,
        accountId: Number(values.accountId),
        feeAmount: values.feeAmount ? toAmount(values.feeAmount) : undefined,
        feeMode: values.feeMode,
        remark: values.remark || undefined,
      });
      message.success('分期计划已创建');
      onSaved(detail.plan.id);
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="新建分期计划"
      open
      onCancel={onClose}
      onOk={submit}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      width={640}
    >
      <p className="modal-hint">期次按扣款日逐月生成；29~31 号遇小月自动顺延到月末。</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          accountId: String(active[0]?.id ?? ''),
          periods: 12,
          firstDueDate: parseDay(today()),
          dueDay: new Date().getDate(),
          feeMode: 'SHARE',
        }}
      >
        <Form.Item label="计划名称" name="name" rules={[{ required: true, message: '请输入计划名称' }]}>
          <Input maxLength={30} placeholder="如：手机分期" />
        </Form.Item>
        <Form.Item label="账户" name="accountId" rules={[{ required: true, message: '请选择账户' }]}>
          <Select
            options={active.map((item) => ({ value: String(item.id), label: `${item.name}（${item.typeLabel}）` }))}
          />
        </Form.Item>
        <Form.Item label="分期总额（元）" name="totalAmount" rules={amountRules()}>
          <InputNumber<string> stringMode style={{ width: '100%' }} placeholder="0.00" />
        </Form.Item>
        <Form.Item label="期数" name="periods" rules={[{ required: true, message: '请输入期数' }]} extra="2~60 期">
          <InputNumber min={2} max={60} precision={0} style={{ width: '100%' }} addonAfter="期" />
        </Form.Item>
        <Form.Item label="首期扣款日" name="firstDueDate" rules={[{ required: true, message: '请选择首期扣款日' }]}>
          <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="每月扣款日" name="dueDay" rules={[{ required: true, message: '请输入每月扣款日' }]} extra="29~31 号遇小月自动顺延到月末">
          <InputNumber min={1} max={31} precision={0} style={{ width: '100%' }} addonAfter="日" />
        </Form.Item>
        <Form.Item label="手续费（选填）" name="feeAmount">
          <InputNumber<string> stringMode style={{ width: '100%' }} placeholder="0.00" />
        </Form.Item>
        <Form.Item label="手续费方式" name="feeMode">
          <Select
            options={[
              { value: 'SHARE', label: '均摊到每期' },
              { value: 'FIRST', label: '一次性计入首期' },
            ]}
          />
        </Form.Item>
        <Form.Item label="备注（选填）" name="remark">
          <Input maxLength={100} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
