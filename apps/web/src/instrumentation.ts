/** Next.js boot hook (SEC-M4-01): refuse to start the Node server without IP_HASH_KEY. Runs once per server start. */
export async function register() {
  // The import must sit inside the `=== "nodejs"` branch so the edge compile drops it (the @rp/core barrel pulls node:* modules).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertIpHashKey } = await import("./instrumentation-node");
    assertIpHashKey();
  }
}

/** Errors Next.js catches outside our route handlers (page renders, server actions): sent to Sentry when SENTRY_DSN is set. */
export async function onRequestError(err: unknown, request: { path: string; method: string }, context: { routePath: string; routeType: string }) {
  // Same shape as register(): the import must sit inside the `=== "nodejs"` branch so the edge compile drops it.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { reportError } = await import("./instrumentation-node");
    await reportError(err, { source: `web.${context.routeType}`, route: context.routePath, method: request.method });
  }
}
