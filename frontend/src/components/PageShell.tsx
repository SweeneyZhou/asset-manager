import { Typography } from 'antd';

interface PageHeaderProps {
  title: string;
  description?: string;
}

export function PageHeader({ title, description }: PageHeaderProps) {
  return (
    <header className="page-header">
      <Typography.Title level={3} className="page-header__title">
        {title}
      </Typography.Title>
      {description ? (
        <Typography.Paragraph type="secondary" className="page-header__desc">
          {description}
        </Typography.Paragraph>
      ) : null}
    </header>
  );
}
