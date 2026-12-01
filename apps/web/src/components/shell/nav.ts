import {
  Bell,
  Bookmark,
  CircleUserRound,
  ShoppingBag,
  FileText,
  House,
  Scale,
  Search,
  ShieldCheck,
  ShieldHalf,
  SquarePlus,
  Store,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  /** Only shown to signed-in users. */
  auth?: boolean;
  /** Only shown to staff with console access (ADMIN / SUPER_ADMIN). */
  staff?: boolean;
  /** Only shown to members of a business (non-sellers get the "Become a Seller" call to action instead). */
  seller?: boolean;
}

const starts = (...prefixes: string[]) => (p: string) => prefixes.some((x) => p === x || p.startsWith(`${x}/`));

/** Primary app navigation (ApexFans left sidebar). Profile href is resolved per user at render time. */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", label: "Home", href: "/", icon: House, match: (p) => p === "/" },
  { key: "explore", label: "Shop", href: "/products", icon: ShoppingBag, match: starts("/products") },
  { key: "search", label: "Search", href: "/search", icon: Search, match: starts("/search") },
  { key: "create", label: "Create Post", href: "/create", icon: SquarePlus, match: starts("/create"), auth: true },
  { key: "saved", label: "Saved", href: "/bookmarks", icon: Bookmark, match: starts("/bookmarks"), auth: true },
  { key: "notifications", label: "Notifications", href: "/account/notifications", icon: Bell, match: starts("/account/notifications"), auth: true },
  { key: "profile", label: "Profile", href: "/account/profile", icon: CircleUserRound, match: (p) => p.startsWith("/u/") || p === "/account/profile", auth: true },
  { key: "submissions", label: "My Reviews", href: "/account/submissions", icon: FileText, match: starts("/account/submissions"), auth: true },
  { key: "seller", label: "Seller Hub", href: "/seller", icon: Store, match: (p) => p === "/seller" || p.startsWith("/seller/"), auth: true, seller: true },
  { key: "admin", label: "Moderation", href: "/admin/moderation", icon: ShieldHalf, match: starts("/admin"), auth: true, staff: true },
];

export interface PageTitle { label: string; icon: LucideIcon }

/** Header title for the current route (ApexFans "⌂ Home" page header). Falls back to the matching nav item. */
export function pageTitleFor(pathname: string): PageTitle {
  const extra: [RegExp, string, LucideIcon][] = [
    [/^\/p\//, "Post", FileText],
    [/^\/u\//, "Profile", CircleUserRound],
    [/^\/account\/security/, "Security", ShieldCheck],
    [/^\/account\/delete/, "Delete Account", CircleUserRound],
    [/^\/account\/profile/, "Edit Profile", CircleUserRound],
    [/^\/products\/[^/]+\/review/, "Write a Review", FileText],
    [/^\/products\/[^/]+/, "Product", ShoppingBag],
    [/^\/sellers\/new/, "Become a Seller", Store],
    [/^\/sellers\//, "Seller", Store],
    [/^\/invitations/, "Invitation", Store],
    [/^\/ownership-transfers/, "Ownership Transfer", Store],
    [/^\/claims/, "Seller Claim", Store],
    [/^\/verify-email/, "Verify Email", ShieldCheck],
    [/^\/(forgot-password|reset-password)/, "Reset Password", ShieldCheck],
    [/^\/account\/blocked/, "Blocked Accounts", CircleUserRound],
    [/^\/(about|help|contact|terms|privacy|transparency)(\/|$)/, "Information", ShieldCheck],
    [/^\/business\/pricing/, "Plans", Store],
    [/^\/seller\/[^/]+\/analytics/, "Analytics", Store],
    [/^\/compare/, "Compare", Scale],
    [/^\/(trust|appeals|decisions)(\/|$)/, "Trust & Safety", ShieldCheck],
  ];
  for (const [re, label, icon] of extra) if (re.test(pathname)) return { label, icon };
  const item = NAV_ITEMS.find((i) => i.match(pathname));
  return item ? { label: item.label, icon: item.icon } : { label: "Home", icon: House };
}

/** Routes that render full-bleed without the app chrome (ApexFans auth screens). */
export function isChromeless(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/login/") || pathname === "/register" || pathname.startsWith("/embed/");
}
