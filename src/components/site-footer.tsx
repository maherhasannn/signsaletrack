import Link from "next/link";
import { LEGAL_NAME } from "@/lib/company";

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/sms", label: "Text messaging" },
];

export function SiteFooter({ className = "" }: { className?: string }) {
  return (
    <footer className={`text-center text-xs text-slate-400 ${className}`}>
      <nav className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="hover:text-slate-600">{l.label}</Link>
        ))}
      </nav>
      <p className="mt-1">© {new Date().getFullYear()} {LEGAL_NAME}</p>
    </footer>
  );
}
