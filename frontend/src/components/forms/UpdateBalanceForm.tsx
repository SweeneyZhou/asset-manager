import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, DatePicker, Descriptions, Form, Input, InputNumber, Modal, Select, Space, Typography } from 'antd';
import { message } from '../../utils/feedback';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { api } from '../../api/client';
import type { AccountView, CategoryView, SnapshotPreview } from '../../api/types';
import type { FlowPayload } from '../../api/client';
import { money, nowInput, parseDateTime, toAmount, toServerTime } from '../../utils/format';
import { amountRules } from '../../utils/validation';

interface Props {
  account: AccountView;
  onClose: () => void;
  onSaved: () => void;
}

interface Values {
  balance: string;
  snapshotAt: Dayjs;
  remark?: string;
}

interface FlowRow {
  key: number;
  direction: 'IN' | 'OUT';
  amount: string;
  categoryId: string;
  remark: string;
}

let rowKey = 1;

export default function UpdateBalanceForm({ account, onClose, onSaved }: Props) {
  const [form] = Form.useForm<Values>();
  const balance = Form.useWatch('balance', form);
  const snapshotAt = Form.useWatch('snapshotAt', form);
  const [rows, setRows] = useState<FlowRow[]>([]);
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [preview, setPreview] = useState<SnapshotPreview | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.categories().then(setCategories).catch(() => undefined);
  }, []);

  const flows: FlowPayload[] = useMemo(() => {
    if (!snapshotAt) {
      return [];
    }
    return rows
      .filter((row) => row.amount && row.categoryId)
      .map((row) => ({
        occurredOn: snapshotAt.format('YYYY-MM-DD'),
        direction: row.direction,
        amount: toAmount(row.amount),
        categoryId: Number(row.categoryId),
        remark: row.remark || undefined,
        // 流水与快照同一时刻，确保不会晚于当前时刻，也一定落在本区间内
        occurredAt: toServerTime(snapshotAt.format('YYYY-MM-DDTHH:mm')),
      }));
  }, [rows, snapshotAt]);

  useEffect(() => {
    if (!balance || !snapshotAt) {
      setPreview(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .previewSnapshot(account.id, {
          snapshotAt: toServerTime(snapshotAt.format('YYYY-MM-DDTHH:mm')),
          balance: toAmount(balance),
          flows,
        })
        .then(setPreview)
        .catch(() => setPreview(null));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [account.id, balance, snapshotAt, flows]);

  const submit = async (overwrite = false) => {
    let values: Values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      await api.createSnapshot(account.id, {
        snapshotAt: toServerTime(values.snapshotAt.format('YYYY-MM-DDTHH:mm')),
        balance: toAmount(values.balance),
        remark: values.remark || undefined,
        overwrite,
        version: account.version,
        flows,
      });
      message.success('余额已更新');
      onSaved();
      onClose();
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : '保存失败';
      setConflict(text.includes('已有余额快照'));
      message.error(text);
    } finally {
      setSaving(false);
    }
  };

  const addRow = () => {
    setRows([...rows, { key: rowKey++, direction: 'OUT', amount: '', categoryId: '', remark: '' }]);
  };

  const updateRow = (key: number, patch: Partial<FlowRow>) => {
    setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  return (
    <Modal
      title={`更新余额 · ${account.name}`}
      open
      onCancel={onClose}
      onOk={() => submit(conflict)}
      okText={conflict ? '确认覆盖并保存' : '保存'}
      cancelText="取消"
      confirmLoading={saving}
      width={860}
    >
      <p className="modal-hint">余额是实时值；同一时刻重复录入需确认覆盖，同一天不同时刻可多条。</p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ snapshotAt: parseDateTime(nowInput()) }}
      >
        <Form.Item
          label={
            account.nature === 'LIABILITY'
              ? `当前欠款（上次 ¥${money(account.balance)} 已转为负余额）`
              : `新余额（上次 ¥${money(account.balance)}）`
          }
          name="balance"
          rules={amountRules()}
        >
          <InputNumber<string> stringMode style={{ width: '100%' }} placeholder="0.00" autoFocus />
        </Form.Item>
        <Form.Item label="余额时刻" name="snapshotAt" rules={[{ required: true, message: '请选择余额时刻' }]}>
          <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="备注（选填）" name="remark">
          <Input maxLength={50} placeholder="如：工资到账后" />
        </Form.Item>
      </Form>

      {preview && preview.scope === 'INTERVAL' ? (
        <div className="preview-box">
          <Descriptions size="small" column={{ xs: 1, sm: 2, md: 4 }} colon={false}>
            <Descriptions.Item label="区间已知进项">+{money(preview.flowIn)}</Descriptions.Item>
            <Descriptions.Item label="区间已知出项">−{money(preview.flowOut)}</Descriptions.Item>
            <Descriptions.Item label="预期余额">{money(preview.expectedBalance)}</Descriptions.Item>
            <Descriptions.Item label="预计差额">
              <Typography.Text type={Number(preview.gapAmount) === 0 ? undefined : 'warning'}>
                {money(preview.gapAmount)}
              </Typography.Text>
            </Descriptions.Item>
          </Descriptions>
          <Typography.Text type="secondary" className="preview-box__hint">
            保存后会自动生成/更新一个区间，差额可在「区间对账」里归因。
          </Typography.Text>
        </div>
      ) : null}

      <div className="subsection">
        <div className="subsection__head">
          <Typography.Title level={5} className="subsection__title">
            补录这段区间的流水（选填）
          </Typography.Title>
          <Button size="small" icon={<PlusOutlined />} onClick={addRow}>
            添加一条
          </Button>
        </div>
        {rows.length === 0 ? (
          <Typography.Text type="secondary">如果这段区间的钱进出都知道，现在就补上，可直接对上账。</Typography.Text>
        ) : null}
        <Space direction="vertical" size="small" style={{ width: '100%' }}>
          {rows.map((row) => {
            const options = categories
              .filter((item) => item.direction === row.direction)
              .map((item) => ({ value: String(item.id), label: item.name }));
            return (
              <div className="flow-row" key={row.key}>
                <Select
                  value={row.direction}
                  style={{ width: 90 }}
                  onChange={(value) => updateRow(row.key, { direction: value, categoryId: '' })}
                  options={[
                    { value: 'OUT', label: '支出' },
                    { value: 'IN', label: '收入' },
                  ]}
                />
                <InputNumber<string>
                  stringMode
                  value={row.amount}
                  onChange={(value) => updateRow(row.key, { amount: value ?? '' })}
                  placeholder="金额"
                  style={{ width: 140 }}
                />
                <Select
                  value={row.categoryId || undefined}
                  onChange={(value) => updateRow(row.key, { categoryId: value })}
                  placeholder="选择分类"
                  style={{ width: 180 }}
                  options={options}
                />
                <Input
                  value={row.remark}
                  onChange={(event) => updateRow(row.key, { remark: event.target.value })}
                  placeholder="备注"
                />
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => setRows(rows.filter((item) => item.key !== row.key))}
                  aria-label="删除这条流水"
                />
              </div>
            );
          })}
        </Space>
      </div>

      {conflict ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          message="该时刻已有余额快照，再次点击「确认覆盖并保存」将覆盖原快照并重算区间。"
        />
      ) : null}
    </Modal>
  );
}
