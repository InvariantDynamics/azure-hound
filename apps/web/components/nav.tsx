import Link from "next/link";

const links = [
  { href: "/catalog", label: "Catalog" },
  { href: "/graph", label: "Graph" },
  { href: "/cost", label: "Cost" },
  { href: "/ops/jobs", label: "Ops Jobs" },
];

export function TopNav() {
  return (
    <header className="top-nav">
      <div className="brand">
        <span className="brand-mark" />
        <div>
          <strong>Azure Inventory Graph</strong>
          <p>Tenant-wide topology and cost intelligence</p>
        </div>
      </div>
      <nav>
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="nav-link">
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
