import { useState } from 'react';
import { DatePicker, Form, InputNumber, Modal } from 'antd';
import { message } from '../../utils/feedback';
import type { Dayjs } from 'dayjs';
import { parseDay, toAmount, today } from '../../utils/format';
import { amountRules } from '../../utils/validation';

interface Props {
  title: string;
  subtitle: string;
  plannedDate: string;
  plannedAmount: string;
  onSubmit: (body: { actualDate: string; actualAmount: string }) => Promise<void>;
  onClose: () => void;
}

interface Values {
  actualDate: Dayjs;
  actualAmount: string;
}

/**
 * 确认到账：金额可改，实际到账日可提前（默认今天）但不能晚于今天。
 */
export default function IncomeConfirmForm({ title, subtitle, plannedDate, plannedAmount, onSubmit, onClose }: Props) {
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
      await onSubmit({ actualDate: values.actualDate.format('YYYY-MM-DD'), actualAmount: toAmount(values.actualAmount) });
      message.success('已确认到账');
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title}
      open
      onCancel={onClose}
      onOk={submit}
      okText="确认到账"
      cancelText="取消"
      confirmLoading={saving}
      width={520}
    >
      <p className="modal-hint">{subtitle}</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          actualDate: parseDay(today() < plannedDate ? today() : plannedDate),
          actualAmount: plannedAmount,
        }}
      >
        <Form.Item label="实际到账日" name="actualDate" rules={[{ required: true, message: '请选择到账日' }]} extra="可提前，最晚只能是今天">
          <DatePicker
            format="YYYY-MM-DD"
            style={{ width: '100%' }}
            disabledDate={(current) => current && current.isAfter(parseDay(today()), 'day')}
          />
        </Form.Item>
        <Form.Item label="实际金额（元）" name="actualAmount" rules={amountRules()} extra={`计划金额 ${plannedAmount}`}>
          <InputNumber<string> stringMode style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
