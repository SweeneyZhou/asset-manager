import { useEffect, useState } from 'react';

const MOBILE_MAX = 768;
const TABLET_MAX = 1024;

function currentWidth(): number {
  return typeof window === 'undefined' ? TABLET_MAX : window.innerWidth;
}

/**
 * 响应式断点：<768 手机；768~1024 平板；>=1024 桌面。
 * 用窗口宽度而不是 antd 的 Grid，避免首屏断点未就绪导致布局闪烁。
 */
export function useBreakpoint() {
  const [width, setWidth] = useState(currentWidth);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return {
    width,
    isMobile: width < MOBILE_MAX,
    isTablet: width >= MOBILE_MAX && width < TABLET_MAX,
    isDesktop: width >= TABLET_MAX,
  };
}
