"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useSyncExternalStore } from "react";
import { token } from "@/lib/api";
import { Logo } from "./components/auth-card";
import { ThemeToggle } from "./components/theme-toggle";
import "./heritage-landing.css";

const navigation = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#competitions", label: "Competitions" },
];

const features = [
  { title: "Virtual wallet", text: "Practice managing virtual capital and track account transactions.", icon: "wallet" },
  { title: "Portfolio analytics", text: "Monitor holdings, portfolio value and investment performance.", icon: "analytics" },
  { title: "Trading competitions", text: "Join simulated trading competitions and compare results.", icon: "trophy" },
  { title: "Leaderboard", text: "Compare portfolio return, profit or loss, and portfolio value.", icon: "rank" },
] as const;

const steps = [
  { title: "Create your account", text: "Sign up for the simulator and verify your email." },
  { title: "Practice trading", text: "Use your virtual starting capital to explore listed companies and build a portfolio." },
  { title: "Track your performance", text: "Review your portfolio, follow your rank and join a competition when registration opens." },
];

function subscribeToSession(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("focus", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("focus", notify);
    window.removeEventListener("pageshow", notify);
  };
}

function Brand() {
  return <Link href="/" className="heritage-brand" aria-label="DSE Simulator home">
    <Logo /><span>DSE Simulator</span>
  </Link>;
}

function AccountLinks({ hasSession }: { hasSession: boolean }) {
  return hasSession ? <Link href="/dashboard" className="heritage-gold-button">Dashboard</Link> : <>
    <Link href="/login" className="heritage-login">Log in</Link>
    <Link href="/signup" className="heritage-gold-button">Sign up</Link>
  </>;
}

function LandingHeader({ hasSession }: { hasSession: boolean }) {
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  return <header className="heritage-header">
    <div className="heritage-header-inner">
      <Brand />
      <nav className="heritage-desktop-nav" aria-label="Landing navigation">
        {navigation.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
      </nav>
      <div className="heritage-header-actions">
        <ThemeToggle />
        <div className="heritage-desktop-account"><AccountLinks hasSession={hasSession} /></div>
      </div>
      <details ref={mobileMenu} className="heritage-mobile-menu">
        <summary>Menu <span aria-hidden="true">▾</span></summary>
        <nav aria-label="Mobile landing navigation" onClick={() => { if (mobileMenu.current) mobileMenu.current.open = false; }}>
          {navigation.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
          <AccountLinks hasSession={hasSession} />
        </nav>
      </details>
    </div>
  </header>;
}

function FeatureIcon({ type }: { type: (typeof features)[number]["icon"] }) {
  const paths = {
    wallet: "M3 7l13-4a2 2 0 0 1 2.5 2v2M3 7h17a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zm19 5h-5a2 2 0 0 0 0 4h5m-5-2h.01",
    analytics: "M3 20h18M4 16h3v-4H4zm6 0h3V8h-3zm6 0h3V4h-3z",
    trophy: "M7 3h10v7a5 5 0 0 1-10 0zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 4v4m-4 2h8m-7-2h6",
    rank: "M3 14h6v7H3zm6-4h6v11H9zm6 5h6v6h-6zM12 2l.7 1.5 1.7.2-1.2 1.2.3 1.6-1.5-.8-1.5.8.3-1.6-1.2-1.2 1.7-.2z",
  };
  return <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor"
    strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[type]} /></svg>;
}

function TradingPreview() {
  return <figure className="heritage-preview" aria-label="Illustrative trading interface">
    <header className="heritage-preview-header">
      <span className="heritage-preview-brand"><Logo /> DSE Simulator</span>
      <span className="heritage-preview-tab">Trade preview</span>
    </header>
    <div className="heritage-preview-body">
      <div className="heritage-chart">
        <p>Illustrative market data</p>
        <svg viewBox="0 0 316 138" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id="preview-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity=".23" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 34H316M0 68H316M0 102H316M52 0V138M104 0V138M156 0V138M208 0V138M260 0V138" className="heritage-chart-grid" />
          <path d="M0 125l10-12 8 4 12-19 11 9 11-6 10 6 14-21 9 6 13-10 13 9 14-20 11 5 12-10 11 6 13-23 11 10 14-13 12 11 13-18 11 6 12-14 12 10 10-5 13-15 10 8 12-17 11 5v119H0Z" fill="url(#preview-area)" />
          <path d="M0 125l10-12 8 4 12-19 11 9 11-6 10 6 14-21 9 6 13-10 13 9 14-20 11 5 12-10 11 6 13-23 11 10 14-13 12 11 13-18 11 6 12-14 12 10 10-5 13-15 10 8 12-17 11 5" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="heritage-order" aria-hidden="true">
        <div className="heritage-sides"><span>Buy</span><span>Sell</span></div>
        <p>Sample company</p>
        <p>Quantity <b>10</b></p>
        <span className="heritage-order-label">Sample order</span>
      </div>
    </div>
  </figure>;
}

export function HeritageLanding() {
  const hasSession = useSyncExternalStore(subscribeToSession, () => Boolean(token.get()), () => false);
  return <div className="heritage-landing">
    <LandingHeader hasSession={hasSession} />
    <main>
      <section className="heritage-hero" aria-labelledby="hero-title">
        <Image className="heritage-city" src="/heritage-dhaka.webp" alt="" fill sizes="100vw" fetchPriority="high" loading="eager" />
        <div className="heritage-hero-inner">
          <div className="heritage-hero-copy">
            <h1 id="hero-title">Master the market.<br />Trade with confidence.</h1>
            <p>Learn how the Dhaka Stock Exchange works with virtual money. Build a portfolio, practice trading and compete without risking real capital.</p>
            <div className="heritage-ctas">
              <Link className="heritage-gold-button" href={hasSession ? "/dashboard" : "/signup"}>Start simulated trading</Link>
              <a className="heritage-outline-button" href="#features">Explore features</a>
            </div>
          </div>
          <TradingPreview />
        </div>
      </section>

      <section id="features" className="heritage-features" aria-labelledby="features-title">
        <h2 id="features-title">Features</h2>
        <div className="heritage-feature-grid">
          {features.map(feature => <article className="heritage-feature" key={feature.icon}>
            <FeatureIcon type={feature.icon} />
            <h3>{feature.title}</h3>
            <p>{feature.text}</p>
          </article>)}
        </div>
      </section>
      <section id="how-it-works" className="heritage-how" aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <ol>{steps.map(step => <li key={step.title}><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
      </section>
      <section id="competitions" className="heritage-competitions" aria-labelledby="competition-title">
        <div><h2 id="competition-title">Trading competitions</h2>
          <p>Use your existing virtual wallet to compete. Rankings measure performance during the competition, and winners receive virtual recognition.</p>
        </div>
        <Link href={hasSession ? "/competitions" : "/login"} className="heritage-outline-button">{hasSession ? "Browse competitions" : "Log in to browse"}</Link>
      </section>
    </main>
    <footer className="heritage-footer">
      <div>
        <Brand />
        <nav aria-label="Footer navigation">
          {navigation.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
          <AccountLinks hasSession={hasSession} />
        </nav>
      </div>
      <p>All trading is simulated. No real money is involved.</p>
    </footer>
  </div>;
}
