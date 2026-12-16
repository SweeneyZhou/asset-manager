-- 收入分类命名对齐：工资 → 工资收入（历史期次统一用「记一笔收入 + 工资收入」录入）

UPDATE categories
SET name = '工资收入'
WHERE direction = 'IN' AND name = '工资' AND is_system = TRUE;
