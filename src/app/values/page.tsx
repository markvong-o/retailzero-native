/**
 * Values page.
 *
 * Editorial landing page that frames the demo's value thesis. Three pillar
 * cards sit beneath the driving statement, each in a 1:1.3 portrait aspect
 * ratio so the column stack reads as a magazine layout rather than a
 * dashboard. Designed to be linked from the top bar or pasted into a deck.
 */
import Link from "next/link";
import { ArrowUpRight, Fingerprint, Sparkles, Repeat } from "lucide-react";

export const metadata = {
  title: "Why RetailZero - Elevate experience, drive revenue",
  description:
    "How Auth0's Native Passkeys API and My Account API turn identity into a customer experience and revenue surface.",
};

type Pillar = {
  eyebrow: string;
  title: string;
  bullets: string[];
  metric: { value: string; label: string };
  Icon: typeof Fingerprint;
  accent: string;
};

const PILLARS: Pillar[] = [
  {
    eyebrow: "Friction removed",
    title: "Sign-in becomes faster than autofill.",
    bullets: [
      "Native Passkeys API runs WebAuthn ceremonies in-app at POST /passkey/challenge",
      "Buyers authenticate with a fingerprint or face scan, no password to recall",
      "No redirect, no Universal Login screen between intent and conversion",
    ],
    metric: {
      value: "~1 in 5",
      label: "buyers abandoned a sign-in flow before passkeys",
    },
    Icon: Fingerprint,
    accent: "from-[#9921FE]/12 via-[#9921FE]/4 to-transparent",
  },
  {
    eyebrow: "Brand preserved",
    title: "Account self-service lives inside your surface.",
    bullets: [
      "My Account API renders factor management directly inside your product",
      "GET, PATCH, DELETE on /me/v1/authentication-methods cover enrollment, renames, recovery",
      "Zero redirects to an Auth0-hosted screen, the brand stays intact",
    ],
    metric: {
      value: "0",
      label: "redirects to manage an account",
    },
    Icon: Sparkles,
    accent: "from-[#FF6217]/12 via-[#FF6217]/4 to-transparent",
  },
  {
    eyebrow: "Revenue compounded",
    title: "Account stickiness becomes lifetime value.",
    bullets: [
      "Accounts that feel native to the product earn return visits",
      "One passkey ceremony powers sign-up, sign-in, step-up, and post-purchase claim",
      "Identity becomes the connective tissue of the customer relationship",
    ],
    metric: {
      value: "1 gesture",
      label: "across sign-up, sign-in, claim, and step-up",
    },
    Icon: Repeat,
    accent: "from-[#9921FE]/10 via-[#9921FE]/3 to-transparent",
  },
];

export default function ValuesPage() {
  return (
    <main className="min-h-screen w-full">
      <div className="mx-auto flex max-w-6xl flex-col gap-16 px-6 py-20 sm:px-10 sm:py-28">
        <Hero />
        <section
          aria-label="Value pillars"
          className="grid grid-cols-1 gap-6 md:grid-cols-3"
        >
          {PILLARS.map((p) => (
            <PillarCard key={p.title} pillar={p} />
          ))}
        </section>
        <Footer />
      </div>
    </main>
  );
}

function Hero() {
  return (
    <header className="flex flex-col items-start gap-6">
      <span className="pill">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--brand)]" />
        Why RetailZero
      </span>
      <h1 className="max-w-4xl text-balance font-display text-5xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-6xl">
        Elevate the customer experience.
        <span className="block text-[color:var(--brand)]">
          Drive revenue.
        </span>
      </h1>
      <p className="max-w-2xl text-[15.5px] leading-[1.65] text-muted-foreground">
        Identity used to be something buyers worked around. With the Native
        Passkeys API and the My Account API, it becomes the connective layer
        that makes interactions feel personal, fast, and trustworthy,
        capturing revenue at the moment of purchase intent and turning
        one-time buyers into returning customers.
      </p>
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Link
          href="/"
          className="btn-press inline-flex items-center gap-2 rounded-full bg-[color:var(--brand)] px-4 py-2 text-[13px] font-medium text-white shadow-[0_8px_28px_-12px_rgba(153,33,254,0.55)] hover:bg-[color:var(--brand)]/90"
        >
          See the agent
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <Link
          href="/showcase"
          className="btn-press inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-card px-4 py-2 text-[13px] font-medium text-foreground hover:bg-[color:var(--brand-tint)]/40"
        >
          Read the code tour
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </header>
  );
}

function PillarCard({ pillar }: { pillar: Pillar }) {
  const { eyebrow, title, bullets, metric, Icon, accent } = pillar;
  return (
    <article
      className={`card-editorial relative flex aspect-[1/1.3] flex-col justify-between overflow-hidden p-7 pb-12 sm:p-8 sm:pb-14`}
    >
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${accent}`}
        aria-hidden
      />
      <div className="relative flex flex-col gap-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--border)] bg-white">
          <Icon className="h-4.5 w-4.5 text-[color:var(--brand)]" />
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[color:var(--brand-ink)]/70">
            {eyebrow}
          </span>
          <h2 className="text-balance font-display text-[22px] font-semibold leading-[1.2] tracking-tight text-foreground">
            {title}
          </h2>
          <ul className="flex flex-col gap-2.5 text-[13.5px] leading-[1.5] text-muted-foreground">
            {bullets.map((b) => (
              <li key={b} className="flex gap-2.5">
                <span
                  className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-[color:var(--brand)]/55"
                  aria-hidden
                />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="relative border-t border-[color:var(--border)] pt-7">
        <div className="flex items-start justify-between gap-4">
          <span className="font-display text-3xl font-semibold leading-none tracking-tight text-foreground">
            {metric.value}
          </span>
          <ArrowUpRight className="mt-1.5 h-4 w-4 shrink-0 text-[color:var(--brand)]/70" />
        </div>
        <p className="mt-3.5 max-w-[26ch] text-[11.5px] leading-[1.55] text-muted-foreground">
          {metric.label}
        </p>
      </div>
    </article>
  );
}

function Footer() {
  return (
    <footer className="flex flex-col gap-2 border-t border-[color:var(--border)] pt-8 text-[12.5px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        Built on Auth0: two endpoints carrying one continuous customer
        experience.
      </span>
      <span className="mono-xs">
        /passkey/challenge &middot; /me/v1/authentication-methods
      </span>
    </footer>
  );
}
