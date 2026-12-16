import { useEffect, useState } from 'react';
import { DatePicker, Form, Input, InputNumber, Modal, Select } from 'antd';
import { message } from '../../utils/feedback';
import type { Dayjs } from 'dayjs';
import { api } from '../../api/client';
import type { AccountView, CategoryView } from '../../api/types';
import { parseDay, toAmount, today } from '../../utils/format';

interface Values {
  amount: string;
  date: Dayjs;
  accountId: string;
  categoryId?: string;
  remark?: string;
}

/**
 * 单笔收入（非工资）：过去 / 今天录入直接入账；未来只记预计到账日。
 */
export default function IncomeRecordForm({
  accounts,
  onClose,
  onSaved,
}: {
  accounts: AccountView[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const active = accounts.filter((item) => item.status === 'ACTIVE');
  const [form] = Form.useForm<Values>();
  const date = Form.useWatch('date', form);
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then((list) => {
      const income = list.filter((item) => item.direction === 'IN');
      setCategories(income);
      const other = income.find((item) => item.name === '其他收入');
      if (other) {
        form.setFieldValue('categoryId', String(other.id));
      }
    });
  }, [form]);

  const future = Boolean(date && date.format('YYYY-MM-DD') > today());

  const submit = async () => {
    let values: Values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await api.createIncomeRecord({
        amount: toAmount(values.amount),
        date: values.date.format('YYYY-MM-DD'),
        accountId: Number(values.accountId),
        categoryId: values.categoryId ? Number(values.categoryId) : undefined,
        remark: values.remark || undefined,
      });
      message.success(future ? '预计收入已登记' : '收入已入账');
      onSaved();
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="记一笔单笔收入"
      open
      onCancel={onClose}
      onOk={submit}
      okText={future ? '登记预计收入' : '入账'}
      cancelText="取消"
      confirmLoading={saving}
      width={560}
    >
      <p className="modal-hint">
        {future ? '未来日期只登记预计到账，到期后再确认实际金额。' : '过去 / 今天的收入会直接入账并参与对账。'}
      </p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          date: parseDay(today()),
          accountId: String(active[0]?.id ?? ''),
        }}
      >
        <Form.Item label="金额（元）" name="amount" rules={[{ required: true, message: '请输入金额' }, { pattern: /^-?\d+(\.\d{1,2})?$/, message: '金额最多两位小数' }]}>
          <InputNumber<string> stringMode style={{ width: '100%' }} placeholder="0.00" autoFocus />
        </Form.Item>
        <Form.Item label="到账日" name="date" rules={[{ required: true, message: '请选择到账日' }]} extra="过去、今天、未来都可以">
          <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="账户" name="accountId" rules={[{ required: true, message: '请选择账户' }]}>
          <Select options={active.map((item) => ({ value: String(item.id), label: item.name }))} />
        </Form.Item>
        <Form.Item label="分类" name="categoryId">
          <Select options={categories.map((item) => ({ value: String(item.id), label: item.name }))} />
        </Form.Item>
        <Form.Item label="备注（选填）" name="remark">
          <Input maxLength={100} placeholder="如：年终奖、报销" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
