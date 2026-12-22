import Link from "next/link";
import { Logo } from "@/components/ui";
import { SiteFooter } from "@/components/site-footer";
import { PhoneScene } from "./phone-scene";
import { CheckinCard } from "./checkin-card";

const CHIPS = [
  {
    label: "Photo + GPS check-in",
    icon: <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z" />,
  },
  {
    label: "Manager approvals",
    icon: <path d="M9 12l2 2 4-4M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />,
  },
  {
    label: "Live map",
    icon: <path d="M12 21s-7-6.2-7-12a7 7 0 0114 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />,
  },
  {
    label: "Excel billable hours",
    icon: <path d="M5 3h10l4 4v14H5zM8 12l4 5M12 12l-4 5M14 3v5h5" />,
  },
];

export function Landing() {
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-white text-slate-900">
      <Background />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo className="text-xl" />
        <nav className="flex items-center gap-2">
          <span className="hidden md:block"><Link href="/about" className="btn-ghost">About</Link></span>
          <span className="hidden md:block"><Link href="/contact" className="btn-ghost">Contact</Link></span>
          <span className="hidden sm:block"><Link href="/join" className="btn-ghost">Apply to work</Link></span>
          <Link href="/login" className="btn-primary shadow-lg shadow-orange-500/20">Sign in</Link>
        </nav>
      </header>

      <main className="relative z-10 mx-auto grid min-h-0 w-full max-w-7xl flex-1 grid-rows-[auto_1fr] items-center gap-2 px-5 pb-4 sm:px-8 lg:grid-cols-2 lg:grid-rows-1 lg:gap-8">
        {/* Copy */}
        <section className="max-w-xl">
          <div className="sst-rise mb-4 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/70 px-3 py-1 text-xs font-medium text-orange-700 backdrop-blur" style={{ animationDelay: "0ms" }}>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-orange-500" />
            </span>
            Built for liquidation sign crews
          </div>
          <h1 className="sst-rise text-[clamp(2rem,5.2vw,4rem)] font-bold leading-[1.05] tracking-tight" style={{ animationDelay: "80ms" }}>
            Every walker.
            <br />
            Every shift.
            <br />
            <span className="sst-gradient-text">Verified.</span>
          </h1>
          <p className="sst-rise mt-4 max-w-md [@media(max-height:700px)]:hidden text-[clamp(0.95rem,1.4vw,1.125rem)] text-slate-600" style={{ animationDelay: "160ms" }}>
            Photo + GPS check-ins from any phone, no app required. Live dashboards for managers and consultants, and billable hours exported to Excel in one click.
          </p>
          <div className="sst-rise mt-6 flex flex-wrap gap-3" style={{ animationDelay: "240ms" }}>
            <Link href="/login" className="btn-primary px-5 py-3 text-base shadow-lg shadow-orange-500/25">Sign in</Link>
            <Link href="/join" className="btn-secondary bg-white/80 px-5 py-3 text-base backdrop-blur">Apply to work</Link>
          </div>
          <ul className="mt-6 hidden flex-wrap gap-2 sm:flex">
            {CHIPS.map((c, i) => (
              <li
                key={c.label}
                className="sst-rise-float flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/70 px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm backdrop-blur"
                style={{ animationDelay: `${320 + i * 90}ms, ${i * 700}ms` }}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-orange-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {c.icon}
                </svg>
                {c.label}
              </li>
            ))}
          </ul>
        </section>

        {/* 3D phone + floating card */}
        <section className="relative h-full min-h-0 w-full">
          <PhoneScene />
          <div className="sst-rise absolute bottom-[8%] left-0 hidden md:block lg:-left-[6%]" style={{ animationDelay: "600ms" }}>
            <div className="sst-float-slow">
              <CheckinCard />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter className="relative z-10 px-8 pb-3" />
    </div>
  );
}

function Background() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {/* soft animated mesh gradient (transform-only animation, no blur filter) */}
      <div className="sst-blob absolute -left-[15%] -top-[25%] h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(closest-side,rgba(251,146,60,0.28),transparent)]" />
      <div className="sst-blob-2 absolute -right-[20%] top-[10%] h-[65vmax] w-[65vmax] rounded-full bg-[radial-gradient(closest-side,rgba(253,186,116,0.30),transparent)]" />
      <div className="sst-blob-3 absolute -bottom-[35%] left-[25%] h-[60vmax] w-[60vmax] rounded-full bg-[radial-gradient(closest-side,rgba(254,215,170,0.45),transparent)]" />
      {/* tech grid, faded at the edges */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.06)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_70%_60%_at_60%_45%,black,transparent)]" />
      {/* scanning line */}
      <div className="sst-scan absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/60 to-transparent" />
      {/* grain */}
      <div className="sst-grain absolute inset-0 opacity-[0.035]" />
    </div>
  );
}
