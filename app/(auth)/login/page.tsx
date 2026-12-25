import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getCurrentUser } from '@/src/lib/auth/auth';
import LoginForm from './login-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Sign In' };

export default async function LoginPage() {
  // The proxy cannot see revoked sessions, so redirecting there would loop.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect('/dashboard');

  return (
    <div className="w-full max-w-md">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Welcome back</h1>
        <p className="text-sm text-gray-500 mt-1">Sign in to your ServiHub account</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8">
        <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-gray-100" />}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
