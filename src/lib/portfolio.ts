import type { Prisma } from '@/generated/prisma';
import { attachableFiles } from '@/src/lib/files';
import { prisma } from '@/src/lib/prisma';
import { MAX_PORTFOLIO_PROJECTS } from '@/src/lib/provider-details';

/** The message is safe to show to users. */
export class PortfolioError extends Error {}

type ProjectInput = {
  title: string;
  description: string;
  category: string | null;
  location: string | null;
  completedOn: Date | null;
  images: { fileId: string; altText: string | null }[];
};

// Locking the provider's row makes their portfolio changes run one at a time.
async function lockPortfolio(tx: Prisma.TransactionClient, providerId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${providerId} FOR UPDATE`;
}

async function findOwnProject(tx: Prisma.TransactionClient, providerId: string, projectId: string) {
  const project = await tx.portfolioProject.findFirst({
    where: { id: projectId, providerId },
    select: { id: true, images: { select: { fileId: true } } },
  });
  if (!project) throw new PortfolioError('Project not found.');
  return { id: project.id, fileIds: project.images.map((image) => image.fileId) };
}

/** Creates or updates a project and returns the ids of files it no longer uses. */
export async function saveProject(
  providerId: string,
  projectId: string | null,
  { images, ...details }: ProjectInput
): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    await lockPortfolio(tx, providerId);

    const existing = projectId ? await findOwnProject(tx, providerId, projectId) : null;
    if (!existing) {
      const count = await tx.portfolioProject.count({ where: { providerId } });
      if (count >= MAX_PORTFOLIO_PROJECTS) {
        throw new PortfolioError(`You can add up to ${MAX_PORTFOLIO_PROJECTS} projects.`);
      }
    }

    const currentIds = existing?.fileIds ?? [];
    const chosenIds = images.map((image) => image.fileId);
    const addedIds = chosenIds.filter((id) => !currentIds.includes(id));
    const available = await tx.storedFile.count({
      where: { id: { in: addedIds }, ...attachableFiles(providerId, 'PORTFOLIO') },
    });
    if (available !== addedIds.length) {
      throw new PortfolioError('A photo is no longer available. Remove it and upload it again.');
    }

    const project = existing
      ? await tx.portfolioProject.update({ where: { id: existing.id }, data: details })
      : await tx.portfolioProject.create({ data: { ...details, providerId } });

    await tx.portfolioImage.deleteMany({ where: { projectId: project.id } });
    await tx.portfolioImage.createMany({
      data: images.map((image, sortOrder) => ({ ...image, projectId: project.id, sortOrder })),
    });

    return currentIds.filter((id) => !chosenIds.includes(id));
  });
}

/** Deletes a project and returns the ids of the files it used. */
export async function deleteProject(providerId: string, projectId: string): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    await lockPortfolio(tx, providerId);
    const project = await findOwnProject(tx, providerId, projectId);
    await tx.portfolioProject.delete({ where: { id: project.id } });
    return project.fileIds;
  });
}
