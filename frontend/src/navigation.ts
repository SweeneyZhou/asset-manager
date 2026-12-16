/**
 * 左侧导航的唯一来源。
 */
export interface NavItem {
  path: string;
  label: string;
}

export const navItems: NavItem[] = [
  { path: '/', label: '总览' },
  { path: '/timeline', label: '时间轴' },
  { path: '/accounts', label: '账户' },
  { path: '/installments', label: '分期' },
  { path: '/profile', label: '我的' },
];
