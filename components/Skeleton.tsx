export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`paper animate-pulse ${className}`} />;
}
