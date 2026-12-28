import type { Metadata } from 'next';
import LogExperienceForm from '@/components/LogExperienceForm';

export const metadata: Metadata = { title: 'Log' };

export default function LogPage() {
  return (
    <div className="page">
      <h1 className="sr-only">Log an experience</h1>
      <LogExperienceForm />
    </div>
  );
}
