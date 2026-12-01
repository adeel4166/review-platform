import { hashPassword } from "@rp/db";
import { db } from "@/server/db";
import { handle, json, readJson } from "@/server/http";
import { confirmPasswordReset, resetConfirmInput } from "@/server/password-reset";
import { limitPasswordReset } from "@/server/ratelimit";

export const runtime = "nodejs";

/** Sets a new password from a reset link; signs the account out everywhere. */
export async function POST(req: Request) {
  return handle(async () => {
    await limitPasswordReset(req);
    const { token, newPassword } = resetConfirmInput.parse(await readJson(req));
    await confirmPasswordReset(db as never, token, await hashPassword(newPassword));
    return json({ status: "password_reset" });
  });
}
