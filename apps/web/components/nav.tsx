"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/catalog",               label: "Inventory" },
  { href: "/security",              label: "Security" },
  { href: "/security/remediation",  label: "Remediation" },
  { href: "/sre",                   label: "SRE" },
  { href: "/runs",                  label: "Runs" },
  { href: "/integrations",          label: "Integrations" },
  { href: "/risk",                  label: "Risk", critical: true },
  { href: "/reports",               label: "Reports" },
];

export function TopNav() {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/security" && pathname.startsWith("/security/")) return false;
    return pathname === href || (href !== "/" && pathname.startsWith(href));
  }

  return (
    <div className="top-nav-wrapper">
      <header className="top-nav">
        <Link href="/catalog" className="brand">
          <div className="brand-logo">ID</div>
          <div className="brand-text">
            <strong>Invariant Dynamics</strong>
            <span>Threat Hound Risk Platform</span>
          </div>
        </Link>
        <nav>
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={[
                "nav-link",
                isActive(link.href) ? "active" : "",
                link.critical ? "nav-link-critical" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>
    </div>
  );
}
