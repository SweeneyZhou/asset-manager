-- V3: 预置分类（设计书附录 D，Q-09）
-- 出项 15 个、进项 9 个（含“转账”内部划转专用分类）。
-- 预置分类 is_system = TRUE：不可删除、不可改方向，可改名/排序/停用。

INSERT INTO categories (name, direction, is_system, sort_order, status) VALUES
    ('餐饮',        'OUT', TRUE, 10, 'ACTIVE'),
    ('交通',        'OUT', TRUE, 20, 'ACTIVE'),
    ('购物',        'OUT', TRUE, 30, 'ACTIVE'),
    ('居住',        'OUT', TRUE, 40, 'ACTIVE'),
    ('通讯',        'OUT', TRUE, 50, 'ACTIVE'),
    ('娱乐',        'OUT', TRUE, 60, 'ACTIVE'),
    ('医疗健康',    'OUT', TRUE, 70, 'ACTIVE'),
    ('教育',        'OUT', TRUE, 80, 'ACTIVE'),
    ('人情往来',    'OUT', TRUE, 90, 'ACTIVE'),
    ('旅行',        'OUT', TRUE, 100, 'ACTIVE'),
    ('美容美发',    'OUT', TRUE, 110, 'ACTIVE'),
    ('宠物',        'OUT', TRUE, 120, 'ACTIVE'),
    ('订阅服务',    'OUT', TRUE, 130, 'ACTIVE'),
    ('还款与手续费','OUT', TRUE, 140, 'ACTIVE'),
    ('杂项支出',    'OUT', TRUE, 990, 'ACTIVE'),
    ('工资',        'IN',  TRUE, 10, 'ACTIVE'),
    ('奖金',        'IN',  TRUE, 20, 'ACTIVE'),
    ('兼职',        'IN',  TRUE, 30, 'ACTIVE'),
    ('理财收益',    'IN',  TRUE, 40, 'ACTIVE'),
    ('红包礼金',    'IN',  TRUE, 50, 'ACTIVE'),
    ('退款',        'IN',  TRUE, 60, 'ACTIVE'),
    ('借款',        'IN',  TRUE, 70, 'ACTIVE'),
    ('其他收入',    'IN',  TRUE, 980, 'ACTIVE'),
    ('转账',        'IN',  TRUE, 990, 'ACTIVE')
ON CONFLICT (direction, name) DO NOTHING;
