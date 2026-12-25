import { SearchX } from 'lucide-react';
import EmptyState from '@/src/components/dashboard/shared/empty-state';

export default function DashboardNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="This page isn't available"
      description="It may have been closed or removed, or you may not have access to it."
      action={{ label: 'Back to dashboard', href: '/dashboard' }}
    />
  );
}
