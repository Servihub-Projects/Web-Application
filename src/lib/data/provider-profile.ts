import { cache } from 'react';
import type { Prisma } from '@/generated/prisma';
import { prisma } from '@/src/lib/prisma';
import { fileUrl } from '@/src/lib/storage';
import type { PortfolioProject, ProviderReview, PublicProvider, ServiceCategory } from '@/src/lib/types';

const projectSelect = {
  id: true,
  title: true,
  description: true,
  category: true,
  location: true,
  completedOn: true,
  images: {
    orderBy: { sortOrder: 'asc' },
    select: { fileId: true, altText: true, file: { select: { storageKey: true } } },
  },
} satisfies Prisma.PortfolioProjectSelect;

function toPortfolioProject(
  project: Prisma.PortfolioProjectGetPayload<{ select: typeof projectSelect }>
): PortfolioProject {
  return {
    ...project,
    category: project.category as ServiceCategory | null,
    completedOn: project.completedOn?.toISOString() ?? null,
    images: project.images.map(({ fileId, altText, file }) => ({
      id: fileId,
      url: fileUrl(file.storageKey),
      altText,
    })),
  };
}

export async function getPortfolio(providerId: string): Promise<PortfolioProject[]> {
  const projects = await prisma.portfolioProject.findMany({
    where: { providerId },
    orderBy: { createdAt: 'desc' },
    select: projectSelect,
  });
  return projects.map(toPortfolioProject);
}

/** Anyone can see this, including signed-out visitors, so never select contact details here. */
export const getPublicProvider = cache(async (providerId: string): Promise<PublicProvider | null> => {
  const provider = await prisma.user.findFirst({
    where: { id: providerId, role: 'PROVIDER', providerDetailsCompleted: true },
    select: {
      id: true,
      name: true,
      avatar: true,
      bio: true,
      yearsOfExperience: true,
      hourlyRate: true,
      skills: true,
      location: true,
      isVerified: true,
      rating: true,
      reviewCount: true,
      createdAt: true,
      servicesProvided: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true, title: true, description: true, category: true, price: true, priceType: true },
      },
      portfolioProjects: { orderBy: { createdAt: 'desc' }, select: projectSelect },
    },
  });
  if (!provider) return null;

  const { servicesProvided, portfolioProjects, ...details } = provider;
  return {
    ...details,
    avatar: fileUrl(provider.avatar),
    hourlyRate: provider.hourlyRate?.toNumber() ?? null,
    createdAt: provider.createdAt.toISOString(),
    services: servicesProvided.map((service) => ({
      ...service,
      category: service.category as ServiceCategory,
      price: service.price.toNumber(),
    })),
    projects: portfolioProjects.map(toPortfolioProject),
  };
});

export const REVIEWS_PER_PAGE = 10;

/** First name and last initial only, because reviews are public. */
function reviewerName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

export async function getProviderReviews(providerId: string, page: number): Promise<ProviderReview[]> {
  const reviews = await prisma.review.findMany({
    where: { providerId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * REVIEWS_PER_PAGE,
    take: REVIEWS_PER_PAGE,
    select: { id: true, rating: true, comment: true, createdAt: true, client: { select: { name: true } } },
  });
  return reviews.map(({ client, createdAt, ...review }) => ({
    ...review,
    reviewer: reviewerName(client.name),
    createdAt: createdAt.toISOString(),
  }));
}
