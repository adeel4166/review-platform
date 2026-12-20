import { handle, HttpError, json } from "@/server/http";
import { isCrossOrigin } from "@/server/origin";
import { identifyProduct, MAX_PHOTO_BYTES } from "@/server/find/identify";
import { hashIp, ipOf, limitPhotoSearch } from "@/server/ratelimit";

/** Price Finder photo search (public). The photo goes to the AI provider only; it is not stored or logged. */
export async function POST(req: Request) {
  return handle(async () => {
    if (isCrossOrigin(req)) throw new HttpError(403, "cross_origin", "Cross-origin request rejected");
    const tooLarge = () => new HttpError(413, "file_too_large", "The photo is too large (max 5 MB).");
    if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES + 64 * 1024) throw tooLarge();
    await limitPhotoSearch(hashIp(ipOf(req)));
    const form = await req.formData().catch(() => null);
    const photo = form?.get("photo");
    if (!(photo instanceof Blob)) throw new HttpError(400, "validation_error", "Please choose a photo.");
    if (photo.size > MAX_PHOTO_BYTES) throw tooLarge();
    return json(await identifyProduct(new Uint8Array(await photo.arrayBuffer())));
  });
}
