import {
  Bell,
  Bookmark,
  CircleUserRound,
  ShoppingBag,
  FileText,
  House,
  Scale,
  ScanSearch,
  Search,
  ShieldCheck,
  ShieldHalf,
  SquarePlus,
  Store,
  type LucideIcon,
} from "lucide-react";
import type { MessageKey } from "@/i18n/en";
import type { Mode } from "./mode";

export interface NavItem {
  key: string;
  /** Message key; translate with `t(label)` where it is rendered. */
  label: MessageKey;
  href: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  /** Only shown to signed-in users. */
  auth?: boolean;
  /** Only shown to staff with console access (ADMIN / SUPER_ADMIN). */
  staff?: boolean;
  /** Only shown to members of a business (non-sellers get the "Become a Seller" call to action instead). */
  seller?: boolean;
  /** Which side of the platform it belongs to; no value = shown in both. */
  mode?: Mode;
}

const starts = (...prefixes: string[]) => (p: string) => prefixes.some((x) => p === x || p.startsWith(`${x}/`));

/** Primary app navigation (ApexFans left sidebar). Profile href is resolved per user at render time. */
export const NAV_ITEMS: readonly NavItem[] = [
  // Social side
  { key: "home", label: "shell.nav.home", href: "/", icon: House, match: (p) => p === "/", mode: "social" },
  { key: "create", label: "shell.nav.create", href: "/create", icon: SquarePlus, match: starts("/create"), auth: true, mode: "social" },
  // Shop side
  { key: "shopHome", label: "shell.nav.shopHome", href: "/shop", icon: House, match: starts("/shop"), mode: "shop" },
  { key: "explore", label: "shell.nav.shop", href: "/products", icon: ShoppingBag, match: starts("/products"), mode: "shop" },
  { key: "compare", label: "shell.title.compare", href: "/compare", icon: Scale, match: starts("/compare"), mode: "shop" },
  { key: "find", label: "shop.find", href: "/find", icon: ScanSearch, match: starts("/find"), mode: "shop" },
  // Shared: one page each, in both modes
  { key: "search", label: "shell.nav.search", href: "/search", icon: Search, match: starts("/search") },
  { key: "saved", label: "shell.nav.saved", href: "/bookmarks", icon: Bookmark, match: starts("/bookmarks"), auth: true },
  { key: "notifications", label: "shell.nav.notifications", href: "/account/notifications", icon: Bell, match: starts("/account/notifications"), auth: true },
  { key: "profile", label: "shell.nav.profile", href: "/account/profile", icon: CircleUserRound, match: (p) => p.startsWith("/u/") || p === "/account/profile", auth: true },
  { key: "submissions", label: "shell.nav.submissions", href: "/account/submissions", icon: FileText, match: starts("/account/submissions"), auth: true },
  { key: "seller", label: "shell.nav.seller", href: "/seller", icon: Store, match: (p) => p === "/seller" || p.startsWith("/seller/"), auth: true, seller: true, mode: "shop" },
  { key: "admin", label: "shell.nav.moderation", href: "/admin/moderation", icon: ShieldHalf, match: starts("/admin"), auth: true, staff: true },
];

/** Items shown for a mode: the ones that belong to it plus the shared ones. */
export const itemsForMode = (items: readonly NavItem[], mode: Mode): NavItem[] => items.filter((i) => !i.mode || i.mode === mode);

/** `label` is a message key; translate with `t(label)` where it is rendered. */
export interface PageTitle { label: MessageKey; icon: LucideIcon }

/** Header title for the current route (ApexFans "⌂ Home" page header). Falls back to the matching nav item. */
export function pageTitleFor(pathname: string): PageTitle {
  const extra: [RegExp, MessageKey, LucideIcon][] = [
    [/^\/p\//, "shell.title.post", FileText],
    [/^\/u\//, "shell.nav.profile", CircleUserRound],
    [/^\/account\/security/, "shell.title.security", ShieldCheck],
    [/^\/account\/delete/, "shell.title.deleteAccount", CircleUserRound],
    [/^\/account\/profile/, "shell.title.editProfile", CircleUserRound],
    [/^\/products\/[^/]+\/review/, "shell.title.writeReview", FileText],
    [/^\/products\/[^/]+/, "shell.title.product", ShoppingBag],
    [/^\/sellers\/new/, "shell.title.becomeSeller", Store],
    [/^\/sellers\//, "shell.title.seller", Store],
    [/^\/invitations/, "shell.title.invitation", Store],
    [/^\/ownership-transfers/, "shell.title.ownershipTransfer", Store],
    [/^\/claims/, "shell.title.sellerClaim", Store],
    [/^\/verify-email/, "shell.title.verifyEmail", ShieldCheck],
    [/^\/(forgot-password|reset-password)/, "shell.title.resetPassword", ShieldCheck],
    [/^\/account\/blocked/, "shell.title.blockedAccounts", CircleUserRound],
    [/^\/(about|help|contact|terms|privacy|transparency)(\/|$)/, "shell.title.information", ShieldCheck],
    [/^\/business\/pricing/, "shell.title.plans", Store],
    [/^\/seller\/[^/]+\/analytics/, "shell.title.analytics", Store],
    [/^\/compare/, "shell.title.compare", Scale],
    [/^\/shop(\/|$)/, "shell.nav.shopHome", House],
    [/^\/(trust|appeals|decisions)(\/|$)/, "shell.title.trustSafety", ShieldCheck],
  ];
  for (const [re, label, icon] of extra) if (re.test(pathname)) return { label, icon };
  const item = NAV_ITEMS.find((i) => i.match(pathname));
  return item ? { label: item.label, icon: item.icon } : { label: "shell.nav.home", icon: House };
}

/**
 * Routes that render without the public app chrome: auth screens (full-bleed), embeds, and the two working panels,
 * Admin (`/admin`) and Seller Studio (`/seller`, not the public `/sellers/...`). Each panel brings its own shell.
 */
export function isChromeless(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/login/") || pathname === "/register" || pathname.startsWith("/embed/")
    || pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/seller" || pathname.startsWith("/seller/");
}
