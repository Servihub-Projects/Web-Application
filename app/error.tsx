'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 text-center">
      <div>
        <h1 className="text-xl font-bold">ServiHub is temporarily unavailable</h1>
        <p className="mt-2 text-sm text-gray-500">
          Something went wrong on our side. Please try again shortly.
        </p>
        <button type="button" onClick={reset} className="btn-primary mt-6 px-5 py-2.5 text-sm">
          Try again
        </button>
      </div>
    </main>
  );
}
