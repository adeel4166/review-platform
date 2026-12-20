import { Suspense } from "react";
import { HomeGate, HomeSkeleton } from "@/components/home/HomeGate";

export const dynamic = "force-dynamic";

export default function Home({ searchParams }: { searchParams?: Promise<{ feed?: string; before?: string }> }) {
  return (
    <main>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeGate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
