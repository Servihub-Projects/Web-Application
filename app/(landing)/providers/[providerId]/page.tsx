import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, Briefcase, ChevronLeft, MapPin, Star, Wallet } from 'lucide-react';
import Avatar from '@/src/components/dashboard/shared/avatar';
import ProjectCard from '@/src/components/portfolio/project-card';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getProviderReviews, getPublicProvider, REVIEWS_PER_PAGE } from '@/src/lib/data/provider-profile';
import StarRating from '@/src/components/shared/star-rating';
import { formatDate, formatPrice } from '@/src/lib/utils';

interface PageProps {
  params: Promise<{ providerId: string }>;
  searchParams: Promise<{ reviews?: string }>;
}

export async function generateMetadata({ params }: Pick<PageProps, 'params'>): Promise<Metadata> {
  const provider = await getPublicProvider((await params).providerId);
  if (!provider) return { title: 'Provider not found' };

  const title = `${provider.name} | ServiHub`;
  const description = provider.bio?.slice(0, 160);
  const images = provider.avatar ? [provider.avatar] : [];
  return { title, description, openGraph: { title, description, images }, twitter: { title, description, images } };
}

export default async function ProviderProfilePage({ params, searchParams }: PageProps) {
  const provider = await getPublicProvider((await params).providerId);
  if (!provider) notFound();

  const reviewPages = Math.max(Math.ceil(provider.reviewCount / REVIEWS_PER_PAGE), 1);
  const requestedPage = Math.trunc(Number((await searchParams).reviews)) || 1;
  const reviewPage = Math.min(Math.max(requestedPage, 1), reviewPages);
  const [viewer, reviews] = await Promise.all([getCurrentUser(), getProviderReviews(provider.id, reviewPage)]);
  const isOwner = viewer?.id === provider.id;
  const canHire = viewer?.role !== 'PROVIDER';

  return (
    <main className="min-h-screen bg-[var(--dash-bg)] px-4 pb-16 pt-8 text-[var(--dash-text)] sm:px-6">
      <div className="mx-auto max-w-5xl space-y-8">
        {viewer && (
          <Link
            href="/dashboard"
            className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
          >
            <ChevronLeft size={16} /> Back to dashboard
          </Link>
        )}
        <header className="card p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <Avatar
              name={provider.name}
              src={provider.avatar}
              className="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-100 to-orange-200 text-2xl font-bold text-orange-600"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-words text-2xl font-bold">{provider.name}</h1>
                {provider.isVerified && <BadgeCheck size={20} className="text-blue-500" aria-label="Verified" />}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--dash-text-muted)]">
                <span className="flex items-center gap-1.5">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  {provider.reviewCount > 0 && provider.rating !== null
                    ? `${provider.rating.toFixed(1)} (${provider.reviewCount} review${provider.reviewCount === 1 ? '' : 's'})`
                    : 'No reviews yet'}
                </span>
                {provider.location && (
                  <span className="flex items-center gap-1.5">
                    <MapPin size={14} /> {provider.location}
                  </span>
                )}
                {provider.yearsOfExperience !== null && (
                  <span className="flex items-center gap-1.5">
                    <Briefcase size={14} /> {provider.yearsOfExperience} year
                    {provider.yearsOfExperience === 1 ? '' : 's'} of experience
                  </span>
                )}
                {provider.hourlyRate !== null && (
                  <span className="flex items-center gap-1.5">
                    <Wallet size={14} /> {formatPrice(provider.hourlyRate, viewer?.preferredCurrency)}/hr
                  </span>
                )}
              </div>
            </div>
            {viewer?.role === 'CLIENT' && (
              <Link href={`/dashboard/messages?with=${provider.id}`} className="btn-secondary px-4 py-2 text-sm">
                Message
              </Link>
            )}
            {isOwner && (
              <div className="flex flex-wrap gap-2">
                <Link href="/dashboard/add-details" className="btn-secondary px-4 py-2 text-sm">Edit details</Link>
                <Link href="/dashboard/portfolio" className="btn-secondary px-4 py-2 text-sm">Edit portfolio</Link>
              </div>
            )}
          </div>

          {provider.bio && (
            <p className="mt-6 whitespace-pre-line break-words leading-relaxed text-[var(--dash-text-muted)]">
              {provider.bio}
            </p>
          )}
          {provider.skills.length > 0 && (
            <ul aria-label="Skills" className="mt-5 flex flex-wrap gap-2">
              {provider.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-md border border-[var(--dash-border)] bg-[var(--dash-bg)] px-2.5 py-1 text-xs text-[var(--dash-text-muted)]"
                >
                  {skill}
                </li>
              ))}
            </ul>
          )}
        </header>

        <section aria-labelledby="services-heading">
          <h2 id="services-heading" className="mb-4 text-lg font-bold">Services</h2>
          {provider.services.length === 0 ? (
            <p className="text-sm text-[var(--dash-text-muted)]">No services are available right now.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {provider.services.map((service) => (
                <div key={service.id} className="card flex flex-col p-5">
                  <p className="text-xs font-medium text-orange-600">{service.category}</p>
                  <h3 className="mt-1 font-semibold">{service.title}</h3>
                  <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-[var(--dash-text-muted)]">
                    {service.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="font-bold">
                      {formatPrice(service.price, viewer?.preferredCurrency)}
                      <span className="ml-1 text-xs font-normal text-[var(--dash-text-muted)]">
                        {service.priceType === 'HOURLY' ? '/hr' : 'fixed'}
                      </span>
                    </p>
                    {canHire && (
                      <Link
                        href={`/dashboard/discover/service/${service.id}`}
                        className="btn-primary px-4 py-2 text-sm"
                      >
                        View and hire
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="portfolio-heading">
          <h2 id="portfolio-heading" className="mb-4 text-lg font-bold">Portfolio</h2>
          {provider.projects.length === 0 ? (
            <p className="text-sm text-[var(--dash-text-muted)]">No projects have been added yet.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {provider.projects.map((project) => <ProjectCard key={project.id} project={project} />)}
            </div>
          )}
        </section>

        <section id="reviews" aria-labelledby="reviews-heading" className="scroll-mt-24">
          <h2 id="reviews-heading" className="mb-4 text-lg font-bold">Reviews</h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-[var(--dash-text-muted)]">
              No reviews yet. Only clients with a completed booking can leave one.
            </p>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <article key={review.id} className="card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="font-semibold">{review.reviewer}</p>
                      <StarRating rating={review.rating} />
                    </div>
                    <p className="text-xs text-[var(--dash-text-muted)]">{formatDate(review.createdAt)}</p>
                  </div>
                  {review.comment && (
                    <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-[var(--dash-text-muted)]">
                      {review.comment}
                    </p>
                  )}
                </article>
              ))}
              {reviewPages > 1 && (
                <nav aria-label="Review pages" className="flex items-center justify-between text-sm">
                  {reviewPage > 1 ? (
                    <Link href={`?reviews=${reviewPage - 1}#reviews`} className="font-medium text-orange-600">Newer</Link>
                  ) : (
                    <span />
                  )}
                  <span className="text-[var(--dash-text-muted)]">Page {reviewPage} of {reviewPages}</span>
                  {reviewPage < reviewPages ? (
                    <Link href={`?reviews=${reviewPage + 1}#reviews`} className="font-medium text-orange-600">Older</Link>
                  ) : (
                    <span />
                  )}
                </nav>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
