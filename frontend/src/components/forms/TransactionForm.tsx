import { useEffect, useState } from 'react';
import { DatePicker, Form, Input, InputNumber, Modal, Segmented, Select } from 'antd';
import { message } from '../../utils/feedback';
import type { Dayjs } from 'dayjs';
import { api } from '../../api/client';
import type { AccountView, CategoryView } from '../../api/types';
import { nowInput, parseDateTime, toAmount, toServerTime } from '../../utils/format';
import { amountRules } from '../../utils/validation';

interface Props {
  accounts: AccountView[];
  defaultAccountId?: number;
  defaultMode?: 'OUT' | 'IN' | 'TRANSFER';
  onClose: () => void;
  onSaved: () => void;
}

interface Values {
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  amount: string;
  occurredAt: Dayjs;
  remark?: string;
}

export default function TransactionForm({ accounts, defaultAccountId, defaultMode = 'OUT', onClose, onSaved }: Props) {
  const activeAccounts = accounts.filter((item) => item.status === 'ACTIVE');
  const [mode, setMode] = useState<'OUT' | 'IN' | 'TRANSFER'>(defaultMode);
  const [form] = Form.useForm<Values>();
  const currentAccountId = Form.useWatch('accountId', form);
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then(setCategories).catch(() => undefined);
  }, []);

  useEffect(() => {
    form.setFieldValue('categoryId', undefined);
  }, [form, mode]);

  const submit = async () => {
    let values: Values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      if (mode === 'TRANSFER') {
        await api.transfer({
          fromAccountId: Number(values.accountId),
          toAccountId: Number(values.toAccountId),
          amount: toAmount(values.amount),
          occurredAt: toServerTime(values.occurredAt.format('YYYY-MM-DDTHH:mm')),
          remark: values.remark || undefined,
        });
      } else {
        await api.createTransaction({
          accountId: Number(values.accountId),
          occurredAt: toServerTime(values.occurredAt.format('YYYY-MM-DDTHH:mm')),
          direction: mode,
          amount: toAmount(values.amount),
          categoryId: Number(values.categoryId),
          remark: values.remark || undefined,
        });
      }
      message.success(mode === 'TRANSFER' ? '转账已记录' : '流水已记录');
      onSaved();
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const options = categories.filter((item) => item.direction === mode);
  const accountOptions = activeAccounts.map((item) => ({ value: String(item.id), label: item.name }));

  return (
    <Modal
      title="记一笔"
      open
      onCancel={onClose}
      onOk={submit}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      width={560}
    >
      <p className="modal-hint">流水只影响区间差额，不会覆盖余额；余额请用「更新余额」录入。</p>
      <Segmented
        block
        className="form-segmented"
        value={mode}
        onChange={(value) => setMode(value as 'OUT' | 'IN' | 'TRANSFER')}
        options={[
          { value: 'OUT', label: '支出' },
          { value: 'IN', label: '收入' },
          { value: 'TRANSFER', label: '账户转账' },
        ]}
      />
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          accountId: String(defaultAccountId ?? activeAccounts[0]?.id ?? ''),
          occurredAt: parseDateTime(nowInput()),
        }}
      >
        <Form.Item label={mode === 'TRANSFER' ? '转出账户' : '账户'} name="accountId" rules={[{ required: true, message: '请选择账户' }]}>
          <Select options={accountOptions} placeholder="选择账户" />
        </Form.Item>

        {mode === 'TRANSFER' ? (
          <Form.Item label="转入账户" name="toAccountId" rules={[{ required: true, message: '请选择转入账户' }]}>
            <Select
              placeholder="选择账户"
              options={accountOptions.filter((item) => item.value !== currentAccountId)}
            />
          </Form.Item>
        ) : (
          <Form.Item label="分类" name="categoryId" rules={[{ required: true, message: '请选择分类' }]}>
            <Select
              placeholder="选择分类"
              showSearch
              optionFilterProp="label"
              options={options.map((item) => ({ value: String(item.id), label: item.name }))}
            />
          </Form.Item>
        )}

        <Form.Item label="金额（元）" name="amount" rules={amountRules()}>
          <InputNumber<string> stringMode style={{ width: '100%' }} placeholder="0.00" />
        </Form.Item>
        <Form.Item
          label="时刻"
          name="occurredAt"
          rules={[{ required: true, message: '请选择时刻' }]}
          extra="不能晚于当前时刻，也不能早于账户首个余额快照"
        >
          <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="备注（选填）" name="remark">
          <Input maxLength={100} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
