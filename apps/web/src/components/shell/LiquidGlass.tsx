"use client";

import { useEffect } from "react";

const NS = "http://www.w3.org/2000/svg";

const setAttrs = (el: Element, attrs: Record<string, string | number>) => {
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
};
const node = (tag: string, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(NS, tag);
  setAttrs(el, attrs);
  return el;
};

/** Displacement map for a rounded rectangle: neutral in the middle, bending inwards near the rim like a lens. */
function lensMap(w: number, h: number, radius: number): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const r = Math.min(radius, w / 2, h / 2);
  const bezel = Math.min(18, w / 2, h / 2);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      let nx = 0;
      let ny = 0;
      let dist: number;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy) || 1;
        dist = r - len;
        nx = (qx / len) * Math.sign(px);
        ny = (qy / len) * Math.sign(py);
      } else if (qx > qy) {
        dist = r - qx;
        nx = Math.sign(px);
      } else {
        dist = r - qy;
        ny = Math.sign(py);
      }
      const m = dist < bezel ? (1 - Math.max(dist, 0) / bezel) ** 2 : 0;
      const i = (y * w + x) * 4;
      img.data[i] = 128 - nx * m * 127;
      img.data[i + 1] = 128 - ny * m * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/**
 * Gives every `.liquid` element real refraction through an SVG filter in `backdrop-filter`. Only Chromium supports
 * that, so other browsers (and people who ask for less transparency) keep the plain blur from glass.css.
 */
export function LiquidGlass() {
  useEffect(() => {
    if (!("chrome" in window) || window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    document.body.appendChild(svg);

    const filters = new Map<HTMLElement, { filter: SVGFilterElement; size: string }>();
    let next = 0;
    const paint = (el: HTMLElement) => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      const size = `${w}x${h}`;
      let entry = filters.get(el);
      if (!w || !h || w * h > 200_000 || entry?.size === size) return;
      const map = lensMap(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
      if (!map) return;
      if (!entry) {
        const filter = document.createElementNS(NS, "filter");
        filter.id = `liquid-${next++}`;
        filter.setAttribute("filterUnits", "userSpaceOnUse");
        filter.setAttribute("color-interpolation-filters", "sRGB");
        svg.appendChild(filter);
        entry = { filter, size };
        filters.set(el, entry);
      }
      entry.size = size;
      const box = { x: 0, y: 0, width: w, height: h };
      setAttrs(entry.filter, box);
      entry.filter.replaceChildren(
        node("feGaussianBlur", { in: "SourceGraphic", stdDeviation: 3, result: "soft" }),
        node("feImage", { href: map, ...box, result: "map" }),
        node("feDisplacementMap", { in: "soft", in2: "map", scale: 44, xChannelSelector: "R", yChannelSelector: "G" }),
      );
      el.style.setProperty("--liquid", `url(#${entry.filter.id})`);
    };

    const resize = new ResizeObserver((list) => list.forEach((e) => paint(e.target as HTMLElement)));
    const seen = new WeakSet<Element>();
    let frame = 0;
    const scan = () => {
      frame = 0;
      for (const [el, { filter }] of filters) {
        if (el.isConnected) continue;
        filter.remove();
        filters.delete(el);
      }
      document.querySelectorAll<HTMLElement>(".liquid").forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        resize.observe(el);
      });
    };
    const mutations = new MutationObserver(() => {
      frame ||= requestAnimationFrame(scan);
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    scan();

    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      filters.forEach((_, el) => el.style.removeProperty("--liquid"));
      svg.remove();
    };
  }, []);
  return null;
}
