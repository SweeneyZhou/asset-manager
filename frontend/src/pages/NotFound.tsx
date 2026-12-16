import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageShell';

export default function NotFound() {
  return (
    <>
      <PageHeader title="页面不存在" description="请从左侧导航进入已有页面。" />
      <Link className="link" to="/">
        返回总览
      </Link>
    </>
  );
}
