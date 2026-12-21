import { HomeGate } from "@/components/home/HomeGate";

export const dynamic = "force-dynamic";

export default function Home({ searchParams }: { searchParams?: Promise<{ feed?: string; before?: string }> }) {
  return (
    <main>
      <HomeGate searchParams={searchParams} />
    </main>
  );
}
