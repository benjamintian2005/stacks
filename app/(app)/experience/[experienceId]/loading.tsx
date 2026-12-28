import { Skeleton } from '@/components/Skeleton';

export default function Loading() {
  return (
    <div className="page">
      <Skeleton className="mb-2 h-4 w-32" />
      <Skeleton className="mb-4 h-8 w-64" />
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="aspect-square w-full" />
        <Skeleton className="aspect-square w-full" />
      </div>
    </div>
  );
}
