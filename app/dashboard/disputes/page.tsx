import { requireAdmin } from '@/src/lib/auth/auth';
import { getDisputes } from '@/src/lib/data';
import DisputeList from '@/src/components/dashboard/admin/dispute-list';

export default async function DisputesPage() {
  await requireAdmin();
  const disputes = await getDisputes();

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--dash-text)]">Disputes</h1>
        <p className="mt-0.5 text-sm text-[var(--dash-text-muted)]">
          ServiHub does not hold payments, so a decision here changes the booking only.
        </p>
      </div>
      <DisputeList disputes={disputes} />
    </div>
  );
}
