import { prisma } from '@/src/lib/prisma';
import {
  SERVICE_CATEGORIES,
  SUGGESTED_SERVICE_TAGS,
  SUGGESTED_SERVICE_TITLES,
  uniqueProviderOptions,
  type ProviderDetailsOptions,
  type ProviderDetailsDefaults,
} from '@/src/lib/provider-details';
import type { ServiceCategory, SessionUser } from '@/src/lib/types';

function blankDefaults(user: SessionUser): ProviderDetailsDefaults {
  return {
    bio: user.bio ?? '',
    yearsOfExperience: user.yearsOfExperience?.toString() ?? '',
    hourlyRate: user.hourlyRate?.toString() ?? '',
    skills: user.skills ?? [],
    location: user.location ?? '',
    serviceTitles: [],
    serviceDescription: '',
    category: '',
    price: '',
    priceType: 'FIXED',
    deliveryTime: '1',
    tags: [],
  };
}

export async function getProviderDetailsDefaults(
  user: SessionUser
): Promise<ProviderDetailsDefaults> {
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: {
      servicesProvided: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!dbUser) return blankDefaults(user);

  const service = dbUser.servicesProvided[0];
  const tags = Array.from(
    new Set(dbUser.servicesProvided.flatMap((item) => item.tags).filter(Boolean))
  );

  return {
    bio: dbUser.bio ?? '',
    yearsOfExperience: dbUser.yearsOfExperience?.toString() ?? '',
    hourlyRate: dbUser.hourlyRate?.toString() ?? '',
    skills: dbUser.skills,
    location: dbUser.location ?? '',
    serviceTitles: dbUser.servicesProvided
      .filter((item) => item.isActive)
      .map((item) => item.title),
    serviceDescription: service?.description ?? '',
    category: (service?.category as ServiceCategory | undefined) ?? '',
    price: service?.price?.toString() ?? '',
    priceType: service?.priceType ?? 'FIXED',
    deliveryTime: service?.deliveryTime?.toString() ?? '1',
    tags,
  };
}

export async function getProviderDetailsOptions(): Promise<ProviderDetailsOptions> {
  const serviceOfferValues: string[] = [...SERVICE_CATEGORIES, ...SUGGESTED_SERVICE_TAGS];
  const serviceTitleValues: string[] = [...SUGGESTED_SERVICE_TITLES];
  const tagValues: string[] = [...SUGGESTED_SERVICE_TAGS];

  const [services, jobRequests, providers] = await Promise.all([
    prisma.service.findMany({
      select: { title: true, category: true, tags: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.jobRequest.findMany({
      select: { title: true, category: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({
      where: { role: 'PROVIDER' },
      select: { skills: true },
    }),
  ]);

  for (const service of services) {
    serviceOfferValues.push(service.category, ...service.tags);
    serviceTitleValues.push(service.title);
    tagValues.push(service.category, ...service.tags);
  }

  for (const request of jobRequests) {
    serviceOfferValues.push(request.category);
    serviceTitleValues.push(request.title);
    tagValues.push(request.category);
  }

  for (const provider of providers) {
    serviceOfferValues.push(...provider.skills);
    tagValues.push(...provider.skills);
  }

  return {
    servicesOffered: uniqueProviderOptions(serviceOfferValues),
    serviceTitles: uniqueProviderOptions(serviceTitleValues),
    serviceTags: uniqueProviderOptions(tagValues),
  };
}
