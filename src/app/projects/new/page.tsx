import type { Metadata } from 'next';
import { NewProjectForm } from '@/components/drafts/new-project-form';
import { isFurnitureType } from '@/lib/guest-drafts/model';

export const metadata: Metadata = { title: 'New project' };

/** `?type=<furniture>` opens a furniture item; otherwise a new home floor plan is the default. */
export default async function NewProject({ searchParams }: { searchParams: Promise<{ type?: string | string[] }> }) {
  const { type } = await searchParams;
  return <NewProjectForm initialType={isFurnitureType(type) ? type : 'cabinet'} initialKind={isFurnitureType(type) ? 'furniture' : 'home'} />;
}
