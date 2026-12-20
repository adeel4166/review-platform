/** The platform owner may decide on their own content too; everyone else needs a second person. The audit log names them. */
export const decidesOwn = (actor: { role?: string }) => actor.role === "super_admin";
