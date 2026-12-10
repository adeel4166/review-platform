import { db } from "@/server/db";
import { deviceInput, deviceRemoveInput, registerDevice, unregisterDevice } from "@/server/devices";
import { handle, json, readJson } from "@/server/http";
import { limitReaction } from "@/server/ratelimit";
import { clock } from "@/server/m6-routes";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

/** T40: the mobile app registers its FCM token after sign-in and on token refresh. */
export async function POST(req: Request) {
  return handle(async () => {
    const actor = await requireUser();
    const input = deviceInput.parse(await readJson(req));
    await limitReaction(actor.id);
    return json(await registerDevice(db, actor.id, input, clock.now()));
  });
}

/** Sign-out on the phone: `{ token }`. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const actor = await requireUser();
    const { token } = deviceRemoveInput.parse(await readJson(req));
    return json(await unregisterDevice(db, actor.id, token));
  });
}
