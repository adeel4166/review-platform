import { Suspense } from "react";
import { HomeGate, LandingAuthGate } from "@/components/home/HomeGate";

export const dynamic = "force-dynamic";

export default function Home({ searchParams }: { searchParams?: Promise<{ feed?: string }> }) {
  return (
    <main className="bg-bg">
      <Suspense fallback={<LandingAuthGate />}>
        <HomeGate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
