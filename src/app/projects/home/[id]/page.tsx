import type { Metadata } from 'next';
import { HomeDetail } from '@/components/home/home-detail';

export const metadata: Metadata = { title: 'Home floor plan' };

export default async function HomeProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HomeDetail id={id} />;
}
