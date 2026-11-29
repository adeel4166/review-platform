import { z } from "zod";
import { db } from "@/server/db";
import { HttpError, handle, json, readJson } from "@/server/http";
import { requireUser } from "@/server/session";

export const runtime = "nodejs";

const patchInput = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  purchaseUrl: z.string().trim().max(500).nullable().optional(),
  storePlatform: z.string().trim().max(40).nullable().optional(),
  priceLabel: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
}).strict();

function normalizeUrl(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw.trim() === "") return null;
  const withProto = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    throw new HttpError(400, "invalid_url", "Enter a valid store link URL");
  }
}

async function assertSellerManager(sellerId: string, userId: string, role: string) {
  if (role !== "user") return;
  const mem = await db.sellerMember.findUnique({
    where: { sellerId_userId: { sellerId, userId } },
    select: { role: true },
  });
  if (!mem || (mem.role !== "OWNER" && mem.role !== "MANAGER")) {
    throw new HttpError(403, "forbidden", "Only seller owners and managers can manage products");
  }
}

/** Update a seller's product (name, store link, platform, price, description, ACTIVE/ARCHIVED status). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ sellerId: string; productId: string }> },
) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId, productId } = await params;
    await assertSellerManager(sellerId, actor.id, actor.role);

    const existing = await db.product.findFirst({ where: { id: productId, sellerId }, select: { id: true } });
    if (!existing) throw new HttpError(404, "not_found", "Product not found");

    const input = patchInput.parse(await readJson(req));
    const purchaseUrl = normalizeUrl(input.purchaseUrl);

    const updated = await db.product.update({
      where: { id: productId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(purchaseUrl !== undefined ? { purchaseUrl } : {}),
        ...(input.storePlatform !== undefined ? { storePlatform: input.storePlatform } : {}),
        ...(input.priceLabel !== undefined ? { priceLabel: input.priceLabel } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      select: { id: true, name: true, status: true, purchaseUrl: true, storePlatform: true, priceLabel: true },
    });

    return json(updated, 200);
  });
}

/** Archive a seller's product so it is hidden from public catalog without breaking existing review history. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ sellerId: string; productId: string }> },
) {
  return handle(async () => {
    const actor = await requireUser();
    const { sellerId, productId } = await params;
    await assertSellerManager(sellerId, actor.id, actor.role);

    const existing = await db.product.findFirst({ where: { id: productId, sellerId }, select: { id: true } });
    if (!existing) throw new HttpError(404, "not_found", "Product not found");

    await db.product.update({ where: { id: productId }, data: { status: "ARCHIVED" } });
    return json({ archived: true }, 200);
  });
}
