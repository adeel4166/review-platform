import { Skeleton, SkeletonRegion } from "@/components/ui/Skeleton";

/** Route-level loading state so navigation shows progress instead of a frozen page. */
export default function Loading() {
  return (
    <SkeletonRegion className="mx-auto max-w-[680px] px-4 py-6 md:px-6">
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="mt-4 h-28 w-full" />
      <div className="mt-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
    </SkeletonRegion>
  );
}
