import { useEffect, useState } from 'react';
import { DatePicker, Form, Input, InputNumber, Modal, Select } from 'antd';
import { message } from '../../utils/feedback';
import type { Dayjs } from 'dayjs';
import { api } from '../../api/client';
import type { AccountView, CategoryView } from '../../api/types';
import { nowInput, parseMonth, toAmount } from '../../utils/format';
import { amountRules } from '../../utils/validation';

interface Values {
  name: string;
  accountId: string;
  amount: string;
  periodDay: number;
  startMonth: Dayjs;
  categoryId?: string;
  months: number;
  remark?: string;
}

export default function IncomePlanForm({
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
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then((list) => {
      const income = list.filter((item) => item.direction === 'IN');
      setCategories(income);
      const salary = income.find((item) => item.name === '工资');
      if (salary) {
        form.setFieldValue('categoryId', String(salary.id));
      }
    });
  }, [form]);

  const submit = async () => {
    let values: Values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await api.createIncomePlan({
        name: values.name.trim(),
        amount: toAmount(values.amount),
        periodDay: values.periodDay,
        accountId: Number(values.accountId),
        categoryId: values.categoryId ? Number(values.categoryId) : undefined,
        startMonth: `${values.startMonth.format('YYYY-MM')}-01`,
        months: values.months,
        remark: values.remark || undefined,
      });
      message.success('收入计划已创建');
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
      title="新增收入计划"
      open
      onCancel={onClose}
      onOk={submit}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      width={640}
    >
      <p className="modal-hint">从起始月份起按工资日自动生成未来期次（至少覆盖 12 个月），到期再确认实际到账。</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          name: '工资',
          amount: '2800',
          periodDay: 28,
          months: 12,
          startMonth: parseMonth(nowInput()),
          accountId: String(active[0]?.id ?? ''),
        }}
      >
        <Form.Item label="计划名称" name="name" rules={[{ required: true, message: '请输入计划名称' }]}>
          <Input maxLength={30} />
        </Form.Item>
        <Form.Item label="账户" name="accountId" rules={[{ required: true, message: '请选择账户' }]}>
          <Select options={active.map((item) => ({ value: String(item.id), label: item.name }))} placeholder="选择账户" />
        </Form.Item>
        <Form.Item label="每期金额（元）" name="amount" rules={amountRules()}>
          <InputNumber<string> stringMode style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="每月到账日" name="periodDay" rules={[{ required: true, message: '请输入到账日' }]} extra="29~31 号遇小月顺延到月末">
          <InputNumber min={1} max={31} precision={0} style={{ width: '100%' }} addonAfter="日" />
        </Form.Item>
        <Form.Item
          label="起始月份"
          name="startMonth"
          rules={[{ required: true, message: '请选择起始月份' }]}
          extra="此前的历史收入请用「记一笔收入」补"
        >
          <DatePicker picker="month" format="YYYY-MM" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="到账分类" name="categoryId">
          <Select
            allowClear
            placeholder="其他收入"
            options={categories.map((item) => ({ value: String(item.id), label: item.name }))}
          />
        </Form.Item>
        <Form.Item label="生成月数" name="months" rules={[{ required: true, message: '请输入生成月数' }]} extra="至少覆盖未来 12 个月">
          <InputNumber min={1} precision={0} style={{ width: '100%' }} addonAfter="个月" />
        </Form.Item>
        <Form.Item label="备注（选填）" name="remark">
          <Input maxLength={100} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
