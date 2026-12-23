import { notFound, redirect } from 'next/navigation';
import { readAccount } from '@/lib/auth/account';
import { firstDashboard } from '@/lib/auth/policy';

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const result = await readAccount();

  if (result.status === 'disabled') {
    notFound();
  }

  if (result.status === 'signed-out') {
    redirect('/login');
  }

  if (result.status !== 'active') {
    redirect('/login?notice=' + result.status);
  }

  const path = firstDashboard(result.account.roles);

  if (!path) {
    notFound();
  }

  redirect(path);
}
