"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Profile, UserRole } from "../lib/auth";
import { isSuperuser } from "../lib/roles";

const linksByRole: Partial<Record<UserRole, Array<{ href: string; label: string }>>> = {
  admin: [
    { href: "/internal", label: "Dashboard" },
    { href: "/internal/assets", label: "Assets" },
    { href: "/internal/attendance", label: "Attendance" },
    { href: "/internal/audit", label: "Audit log" },
    { href: "/internal/bank", label: "Bank accounts" },
    { href: "/internal/bank-statements", label: "Bank statements" },
    { href: "/internal/communications", label: "Communications" },
    { href: "/internal/credit-notes", label: "Credit notes" },
    { href: "/internal/admin/dealers", label: "Dealer onboarding" },
    { href: "/internal/demand-forecasts", label: "Demand forecasts" },
    { href: "/internal/departments", label: "Departments" },
    { href: "/internal/delivery", label: "Delivery board" },
    { href: "/internal/delivery-tracking", label: "Delivery tracking" },
    { href: "/internal/designations", label: "Designations" },
    { href: "/internal/discount-schemes", label: "Discount schemes" },
    { href: "/internal/orders", label: "Dispatch queue" },
    { href: "/internal/employees", label: "Employees" },
    { href: "/internal/finance", label: "Finance" },
    { href: "/internal/periods", label: "Financial periods" },
    { href: "/internal/inventory", label: "Inventory" },
    { href: "/internal/leads", label: "Leads" },
    { href: "/internal/leave", label: "Leave" },
    { href: "/internal/modules", label: "Modules hub" },
    { href: "/internal/notifications", label: "Notifications" },
    { href: "/internal/opportunities", label: "Opportunities" },
    { href: "/internal/org-chart", label: "Organization" },
    { href: "/internal/payroll", label: "Payroll" },
    { href: "/internal/production", label: "Production" },
    { href: "/internal/purchasing", label: "Purchasing" },
    { href: "/internal/quality", label: "Quality" },
    { href: "/internal/quotations", label: "Quotations" },
    { href: "/internal/reorder-rules", label: "Reorder rules" },
    { href: "/internal/roles-permissions", label: "Roles & permissions" },
    { href: "/sales/reports", label: "Reporting" },
    { href: "/internal/payslips", label: "Salary slips" },
    { href: "/sales/orders", label: "Sales orders" },
    { href: "/internal/tickets", label: "Tickets" },
    { href: "/internal/visit-reports", label: "Visit reports" },
    { href: "/internal/settings", label: "Settings" },
  ],
  production_manager: [
    { href: "/internal", label: "Dashboard" },
    { href: "/internal/inventory", label: "Inventory" },
    { href: "/internal/purchasing", label: "Purchasing" },
    { href: "/internal/production", label: "Production" },
    { href: "/internal/quality", label: "Quality" },
    { href: "/internal/org-chart", label: "Organization" },
  ],
  inventory_manager: [
    { href: "/internal", label: "Dashboard" },
    { href: "/internal/inventory", label: "Inventory" },
    { href: "/internal/purchasing", label: "Purchasing" },
    { href: "/internal/org-chart", label: "Organization" },
  ],
  qc_staff: [
    { href: "/internal", label: "Dashboard" },
    { href: "/internal/quality", label: "Quality" },
    { href: "/internal/org-chart", label: "Organization" },
  ],
  logistics: [
    { href: "/internal", label: "Dashboard" },
    { href: "/internal/delivery", label: "Delivery board" },
    { href: "/internal/orders", label: "Dispatch queue" },
    { href: "/internal/org-chart", label: "Organization" },
  ],
  finance: [
    { href: "/internal", label: "Dashboard" },
    { href: "/internal/finance", label: "Finance" },
    { href: "/internal/org-chart", label: "Organization" },
    { href: "/internal/purchasing", label: "Purchasing" },
    { href: "/sales/reports", label: "Reporting" },
  ],
  sales_rep: [
    { href: "/sales", label: "Dashboard" },
    { href: "/sales/orders", label: "Orders" },
    { href: "/sales/reports", label: "My reporting" },
  ],
  sales_manager: [
    { href: "/sales", label: "Dashboard" },
    { href: "/sales/orders", label: "Approvals" },
    { href: "/sales/reports", label: "Team reporting" },
    { href: "/sales/team", label: "Team" },
  ],
  sales_director: [
    { href: "/sales", label: "Dashboard" },
    { href: "/sales/orders", label: "Director queue" },
    { href: "/sales/reports", label: "Oversight" },
  ],
  dealer: [
    { href: "/dealer", label: "Dashboard" },
    { href: "/dealer/catalog", label: "Catalog" },
    { href: "/dealer/orders", label: "My orders" },
  ],
};

const superuserNavByPrefix: ReadonlyArray<readonly [string, Array<{ href: string; label: string }>]> = [
  ["/dealer", [
    { href: "/dealer", label: "Dashboard" },
    { href: "/dealer/catalog", label: "Catalog" },
    { href: "/dealer/orders", label: "Orders" },
  ]],
  ["/sales", [
    { href: "/sales", label: "Dashboard" },
    { href: "/sales/orders", label: "Orders & approvals" },
    { href: "/sales/reports", label: "Reporting" },
    { href: "/sales/team", label: "Team" },
  ]],
];

function iconFor(label: string) {
  const clean = label.replace(/[^A-Za-z0-9 ]/g, " ").trim();
  const parts = clean.split(/s+/).filter(Boolean);
  const a = (parts[0]?.[0] ?? "Q").toUpperCase();
  const b = (parts[1]?.[0] ?? parts[0]?.[1] ?? "").toUpperCase();
  return (a + b).slice(0, 2);
}

export function PortalNav({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const router = useRouter();
  const menuRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const [sliderTop, setSliderTop] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const links = useMemo(() => {
    if (profile.role === "admin") return linksByRole.admin ?? [];
    if (isSuperuser(profile.role)) {
      const match = superuserNavByPrefix.find(([prefix]) => pathname.startsWith(prefix));
      return match ? match[1] : (linksByRole[profile.role] ?? []);
    }
    return linksByRole[profile.role] ?? [];
  }, [pathname, profile.role]);

  const activeIndex = Math.max(0, links.findIndex((l) => pathname === l.href || (l.href !== "/internal" && l.href !== "/sales" && l.href !== "/dealer" && pathname.startsWith(l.href + "/"))));

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el) setSliderTop(el.offsetTop);
  }, [activeIndex, links.length]);

  useEffect(() => {
    const onResize = () => {
      const el = itemRefs.current[activeIndex];
      if (el) setSliderTop(el.offsetTop);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeIndex]);

  async function handleSignOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const current = links.findIndex((_, i) => itemRefs.current[i]?.contains(document.activeElement));
    if (current < 0) return;
    e.preventDefault();
    let next = current;
    if (e.key === "ArrowDown") next = (current + 1) % links.length;
    if (e.key === "ArrowUp") next = (current - 1 + links.length) % links.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = links.length - 1;
    const anchor = itemRefs.current[next]?.querySelector("a") as HTMLAnchorElement | null;
    anchor?.focus();
  }

  return (
    <nav className="glass-menu" aria-label="Main navigation" ref={menuRef} onKeyDown={onKeyDown}>
      <ul className="glass-menu__list">
        <span className="glass-menu__slider" aria-hidden="true" style={{ transform: `translateY(${sliderTop}px)` }} />
        <li>
          <Link className="glass-menu__brand" href="/">
            <span className="glass-menu__icon">Q</span>
            <span className="glass-menu__label">QSA ERP</span>
          </Link>
        </li>
        <li className="glass-menu__divider" aria-hidden="true" />
        {links.map((link, index) => {
          const active = index === activeIndex;
          return (
            <li key={link.href} ref={(el) => { itemRefs.current[index] = el; }}>
              <Link
                className={`glass-menu__link${active ? " is-active" : ""}`}
                href={link.href}
                aria-current={active ? "page" : undefined}
                title={link.label}
              >
                <span className="glass-menu__icon">{iconFor(link.label)}</span>
                <span className="glass-menu__label">{link.label}</span>
              </Link>
            </li>
          );
        })}
        <li className="glass-menu__divider" aria-hidden="true" />
        <li>
          <button className="glass-menu__button" type="button" onClick={handleSignOut} disabled={signingOut} title="Sign out">
            <span className="glass-menu__icon">SO</span>
            <span className="glass-menu__label">{signingOut ? "Signing out?" : "Sign out"}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
