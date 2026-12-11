import { createElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

// The layout loads next/font (build-time) and reads the CSP nonce from request headers; neither exists in a unit run.
vi.mock("next/font/google", () => ({ Karla: () => ({ variable: "karla-var", className: "karla" }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-nonce": "test-nonce" }), cookies: async () => ({ getAll: () => [] }) }));

// The layout seeds the client session from the server; the real auth module pulls in next-auth, which needs next/server (absent in a unit run).
vi.mock("@/server/auth", () => ({ auth: async () => null }));

import RootLayout from "./layout";
import Home from "./page";

/**
 * SMK-002: web shell smoke. The document must be a valid, language-tagged page with a main landmark.
 * Uses createElement (not JSX) because tsconfig sets "jsx": "preserve" for Next.js.
 */
describe("home page shell (smoke, SMK-002)", () => {
  let html = "";
  // Streaming render waits for async server components (the footer reads the request language), like Next.js does.
  beforeAll(async () => {
    const stream = await renderToReadableStream(await RootLayout({ children: createElement(Home) }));
    await stream.allReady;
    html = await new Response(stream).text();
  });

  it("declares the document language (WCAG 3.1.1)", () => {
    expect(html).toMatch(/<html lang="en"/);
  });

  it("renders a main landmark with a level-1 heading", () => {
    expect(html).toMatch(/<main[^>]*>/);
    expect(html).toMatch(/<h1[^>]*>.*Review Platform.*actually trust.*<\/h1>/);
  });
});
