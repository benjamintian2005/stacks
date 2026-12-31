import { Skeleton } from '@/components/Skeleton';

export default function Loading() {
  return (
    <div className="page space-y-9.5 pt-3">
      <Skeleton className="aspect-square" />
      <Skeleton className="aspect-square" />
    </div>
  );
}
