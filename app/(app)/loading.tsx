import { Skeleton } from '@/components/Skeleton';

export default function Loading() {
  return (
    <div className="page space-y-6">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
          <Skeleton className="h-20 flex-1" />
        </div>
      ))}
    </div>
  );
}
