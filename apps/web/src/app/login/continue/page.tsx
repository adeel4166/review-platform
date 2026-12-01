import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { safeCallbackUrl } from "@/lib/callback-url";

export const dynamic = "force-dynamic";

/** Landing page after "Continue with Google": 2FA users go to the second step, everyone else to where they were going. */
export default async function LoginContinuePage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeCallbackUrl((await searchParams).next);
  const session = await auth();
  if (session?.pending) redirect(next === "/" ? "/login/2fa" : `/login/2fa?callbackUrl=${encodeURIComponent(next)}`);
  if (!session?.user?.id) redirect(`/login${next === "/" ? "" : `?callbackUrl=${encodeURIComponent(next)}`}`);
  redirect(next);
}
