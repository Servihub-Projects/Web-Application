import type { ServiceWithProvider } from '@/src/lib/types';

export function applyPlacementMetadata(services: ServiceWithProvider[]): ServiceWithProvider[] {
  return services.map((service, index) => ({
    ...service,
    placement: {
      kind: 'ORGANIC',
      source: 'organic',
      slot: index + 1,
    },
  }));
}
