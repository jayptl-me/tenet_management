import {
  HeadingSkeleton,
  ShimmerBlock,
  StatCardSkeleton,
  TableSkeleton,
} from '@/components/ui/Skeleton';

export default function AdminLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <HeadingSkeleton />
        <ShimmerBlock className="h-4 w-56" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <TableSkeleton rows={6} columns={5} />
    </div>
  );
}
