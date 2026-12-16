import { useEffect, useState } from 'react';
import { Button, Descriptions, Form, Input, InputNumber, List, Modal, Select, Space, Tag, Typography } from 'antd';
import { message } from '../../utils/feedback';
import { PlusOutlined } from '@ant-design/icons';
import { api } from '../../api/client';
import type { CategoryView, IntervalView } from '../../api/types';
import { GAP_LABEL, INTERVAL_STATUS_LABEL, amountNumber, dateTime, intervalColor, money, toAmount } from '../../utils/format';

interface Props {
  interval: IntervalView;
  onClose: () => void;
  onChanged: () => void;
}

interface Row {
  key: number;
  categoryId: string;
  amount: string;
  note: string;
}

let keySeed = 1;

export default function AttributionForm({ interval, onClose, onChanged }: Props) {
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);

  const direction = interval.gapType === 'UNKNOWN_OUT' ? 'OUT' : 'IN';
  const options = categories
    .filter((item) => item.direction === direction)
    .map((item) => ({ value: String(item.id), label: item.name }));
  const defaultName = direction === 'OUT' ? '杂项支出' : '其他收入';

  useEffect(() => {
    api.categories().then((list) => {
      setCategories(list);
      const fallback = list.find((item) => item.name === defaultName);
      setRows([
        {
          key: keySeed++,
          categoryId: fallback ? String(fallback.id) : '',
          amount: interval.remainingAmount,
          note: '',
        },
      ]);
    });
  }, [defaultName, interval.remainingAmount]);

  const total = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const over = total > Number(interval.remainingAmount) + 0.001;

  const submit = async () => {
    const items = rows
      .filter((row) => row.categoryId && Number(row.amount) > 0)
      .map((row) => ({ categoryId: Number(row.categoryId), amount: toAmount(row.amount), note: row.note || undefined }));
    if (items.length === 0) {
      message.error('请至少填写一条归因');
      return;
    }
    setSaving(true);
    try {
      await api.attribute(interval.id, items);
      message.success('归因已保存');
      onChanged();
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const toggleIgnore = async () => {
    setSaving(true);
    try {
      if (interval.status === 'IGNORED') {
        await api.restoreInterval(interval.id);
      } else {
        await api.ignoreInterval(interval.id);
      }
      onChanged();
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '操作失败');
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (id: number) => {
    setSaving(true);
    try {
      await api.revokeAttribution(id);
      onChanged();
      onClose();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : '撤销失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`${GAP_LABEL[interval.gapType]} ${money(Math.abs(Number(interval.gapAmount)))}`}
      open
      onCancel={onClose}
      width={760}
      footer={[
        <Button key="ignore" onClick={toggleIgnore} loading={saving}>
          {interval.status === 'IGNORED' ? '恢复待处理' : '忽略此差额'}
        </Button>,
        <Button key="save" type="primary" onClick={submit} loading={saving} disabled={over}>
          保存归因
        </Button>,
      ]}
    >
      <Typography.Text type="secondary">{`${dateTime(interval.startAt)} → ${dateTime(interval.endAt)}`}</Typography.Text>

      <Descriptions size="small" bordered column={{ xs: 1, sm: 3, md: 5 }} style={{ marginTop: 12 }}>
        <Descriptions.Item label="期初">{money(interval.openingBalance)}</Descriptions.Item>
        <Descriptions.Item label="已知进项">+{money(interval.flowIn)}</Descriptions.Item>
        <Descriptions.Item label="已知出项">−{money(interval.flowOut)}</Descriptions.Item>
        <Descriptions.Item label="预期">{money(interval.expectedBalance)}</Descriptions.Item>
        <Descriptions.Item label="实际">{money(interval.closingBalance)}</Descriptions.Item>
      </Descriptions>

      <div className="subsection">
        <div className="subsection__head">
          <Typography.Title level={5} className="subsection__title">
            状态
          </Typography.Title>
        </div>
        <Space wrap size={8}>
          <Tag color={intervalColor(interval.status)}>{INTERVAL_STATUS_LABEL[interval.status]}</Tag>
          <Typography.Text type="secondary">
            已归因 ¥{money(interval.attributedAmount)} · 剩余 ¥{money(interval.remainingAmount)}。归因只打标签，不改变任何金额。
          </Typography.Text>
        </Space>
      </div>

      {interval.attributions.length > 0 ? (
        <div className="subsection">
          <div className="subsection__head">
            <Typography.Title level={5} className="subsection__title">
              已有归因
            </Typography.Title>
          </div>
          <List
            size="small"
            dataSource={interval.attributions}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <Button key="revoke" type="link" size="small" danger disabled={saving} onClick={() => revoke(item.id)}>
                    撤销
                  </Button>,
                ]}
              >
                <Space size={12} wrap>
                  <span>{item.categoryName}</span>
                  <Typography.Text strong>{money(item.amount)}</Typography.Text>
                  <Typography.Text type="secondary">{item.note ?? ''}</Typography.Text>
                </Space>
              </List.Item>
            )}
          />
        </div>
      ) : null}

      <div className="subsection">
        <div className="subsection__head">
          <Typography.Title level={5} className="subsection__title">
            新增归因
          </Typography.Title>
          <Button
            size="small"
            icon={<PlusOutlined />}
            onClick={() => setRows([...rows, { key: keySeed++, categoryId: '', amount: '', note: '' }])}
          >
            再加一条
          </Button>
        </div>
        <Space direction="vertical" size="small" style={{ width: '100%' }}>
          {rows.map((row) => (
            <div className="flow-row" key={row.key}>
              <Select
                value={row.categoryId || undefined}
                onChange={(value) =>
                  setRows(rows.map((item) => (item.key === row.key ? { ...item, categoryId: value } : item)))
                }
                placeholder="选择分类"
                style={{ width: 200 }}
                options={options}
              />
              <InputNumber<string>
                stringMode
                value={row.amount}
                onChange={(value) =>
                  setRows(rows.map((item) => (item.key === row.key ? { ...item, amount: value ?? '' } : item)))
                }
                placeholder="金额"
                style={{ width: 160 }}
              />
              <Input
                value={row.note}
                onChange={(event) =>
                  setRows(rows.map((item) => (item.key === row.key ? { ...item, note: event.target.value } : item)))
                }
                placeholder="备注"
              />
            </div>
          ))}
        </Space>
        <Typography.Text type={over ? 'danger' : 'secondary'}>
          本次归因合计 ¥{money(total)} / 可归因 ¥{money(amountNumber(interval.remainingAmount))}
          {over ? '（超出差额，请调整）' : ''}
        </Typography.Text>
      </div>

      <Form layout="vertical">
        <Form.Item label="更准确的做法">
          <Typography.Text type="secondary">
            若这笔钱其实知道去向，直接在「账户 · 流水」里补录一条{interval.gapType === 'UNKNOWN_OUT' ? '支出' : '收入'}，
            差额会自动收敛。归因适合“确实想不起来”的部分。
          </Typography.Text>
        </Form.Item>
      </Form>
    </Modal>
  );
}
