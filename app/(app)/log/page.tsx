import type { Metadata } from 'next';
import { requireProfile } from '@/lib/auth';
import LogExperienceForm from '@/components/LogExperienceForm';
import { suggestionFromParams } from '@/lib/suggest/link';

export const metadata: Metadata = { title: 'Stack it' };

export default async function LogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const { areaName } = await requireProfile();

  return (
    <div className="page">
      <h1 className="sr-only">Stack an experience</h1>
      <LogExperienceForm areaName={areaName} initial={suggestionFromParams(params)} initialText={typeof params.q === 'string' ? params.q.slice(0, 200) : ''} />
    </div>
  );
}
