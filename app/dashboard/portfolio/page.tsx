import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getPortfolio } from '@/src/lib/data/provider-profile';
import PortfolioManager from '@/src/components/dashboard/provider/portfolio-manager';

export default async function PortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'PROVIDER') redirect('/dashboard');

  return <PortfolioManager providerId={user.id} projects={await getPortfolio(user.id)} />;
}
