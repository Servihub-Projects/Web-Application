import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getUserById } from '@/src/lib/data';
import SettingsView from '@/src/components/dashboard/settings/settings-view';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const account = await getUserById(user.id);

  return <SettingsView user={user} isVerified={account?.isVerified ?? false} />;
}
