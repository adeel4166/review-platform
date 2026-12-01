import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { requestPasswordReset, resetRequestInput } from "@/server/password-reset";
import { limitPasswordReset } from "@/server/ratelimit";

export const runtime = "nodejs";

/** Forgot password: always 202 with the same body, whether or not the address has an account (no enumeration). */
export async function POST(req: Request) {
  return handle(async () => {
    await limitPasswordReset(req);
    const { email } = resetRequestInput.parse(await readJson(req));
    await requestPasswordReset(db as never, email);
    return json({ status: "if_account_exists_email_sent" }, 202);
  });
}
