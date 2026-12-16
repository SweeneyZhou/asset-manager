import { useState } from 'react';
import { DatePicker, Form, Input, InputNumber, Modal, Select } from 'antd';
import { message } from '../../utils/feedback';
import type { Dayjs } from 'dayjs';
import { api } from '../../api/client';
import { ACCOUNT_TYPE_LABEL, parseDay, toAmount, today } from '../../utils/format';
import { amountRules } from '../../utils/validation';

const TYPES = ['BANK_CARD', 'PAYMENT', 'MONEY_FUND', 'CASH', 'PREPAID', 'CREDIT_CARD', 'LOAN', 'OTHER'];

interface Values {
  name: string;
  type: string;
  nature: string;
  balance: string;
  startDate: Dayjs;
  institution?: string;
  accountNoTail?: string;
  remark?: string;
}

export default function AccountForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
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
      await api.createAccount({
        name: values.name.trim(),
        type: values.type,
        nature: values.nature,
        balance: toAmount(values.balance),
        startDate: values.startDate.format('YYYY-MM-DD'),
        institution: values.institution || undefined,
        accountNoTail: values.accountNoTail || undefined,
        remark: values.remark || undefined,
      });
      message.success('账户已创建');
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
      title="新增账户"
      open
      onCancel={onClose}
      onOk={submit}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      width={640}
    >
      <p className="modal-hint">创建时会自动生成期初快照，余额是后续对账的锚点。</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ type: 'BANK_CARD', nature: 'ASSET', startDate: parseDay(today()) }}
        onValuesChange={(changed: Partial<Values>) => {
          if (changed.type) {
            form.setFieldValue('nature', changed.type === 'CREDIT_CARD' || changed.type === 'LOAN' ? 'LIABILITY' : 'ASSET');
          }
        }}
      >
        <Form.Item label="账户名称" name="name" rules={[{ required: true, message: '请输入账户名称' }]} extra="1~20 字，不可重名">
          <Input maxLength={20} placeholder="如：招行工资卡" />
        </Form.Item>
        <Form.Item label="账户类型" name="type" rules={[{ required: true }]}>
          <Select
            options={TYPES.map((item) => ({ value: item, label: ACCOUNT_TYPE_LABEL[item] }))}
            placeholder="选择账户类型"
          />
        </Form.Item>
        <Form.Item label="账户性质" name="nature" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'ASSET', label: '资产账户' },
              { value: 'LIABILITY', label: '负债账户（信用卡/花呗）' },
            ]}
          />
        </Form.Item>
        <Form.Item
          label="当前余额 / 欠款（元）"
          name="balance"
          rules={amountRules()}
          extra="负债账户按欠款正数录入，系统以负数余额参与对账"
        >
          <InputNumber<string> stringMode style={{ width: '100%' }} placeholder="0.00" autoFocus />
        </Form.Item>
        <Form.Item label="起用日期" name="startDate" rules={[{ required: true, message: '请选择起用日期' }]}>
          <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" disabledDate={(current) => current && current.isAfter(parseDay(today()), 'day')} />
        </Form.Item>
        <Form.Item label="开户机构（选填）" name="institution">
          <Input maxLength={20} placeholder="如：招商银行" />
        </Form.Item>
        <Form.Item label="尾号（选填）" name="accountNoTail">
          <Input maxLength={8} placeholder="如：8888" />
        </Form.Item>
        <Form.Item label="备注（选填）" name="remark">
          <Input maxLength={50} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
