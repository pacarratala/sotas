import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePageMeta } from "@/hooks/usePageMeta";
import {
  ArrowRight,
  Check,
  Menu,
  X,
  ShieldCheck,
  MapPin,
  UserCheck,
  FolderKanban,
  FileText,
  Layers,
  Zap,
} from "lucide-react";
import sotasLogo from "@/assets/sotas-logo.png";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------
   Sotas — landing publique (FR, tutoiement)
   Cible : consultant·e indépendant·e qui doit prouver son travail
--------------------------------------------------------------- */

const PRIMARY_CTA = "Commencer gratuitement";
const PRIMARY_CTA_HREF = "/auth";

/* Tokens (locaux à la landing) — alignés sur la DA du produit */
const C = {
  ink: "#18181B",
  inkSoft: "#52525B",
  bg: "#FFFFFF",
  bgAlt: "#FAFAFA",
  border: "#E4E4E7",
  brand: "#2563EB",
  brandHover: "#1D4ED8",
};

/* ----------------------------- Primitives ----------------------------- */

function CtaPrimary({
  children = PRIMARY_CTA,
  className,
  href = PRIMARY_CTA_HREF,
}: {
  children?: React.ReactNode;
  className?: string;
  href?: string;
}) {
  return (
    <Link
      to={href}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-[15px] font-medium text-white shadow-sm transition-colors",
        className,
      )}
      style={{ backgroundColor: C.brand }}
      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = C.brandHover)}
      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = C.brand)}
    >
      {children}
      <ArrowRight className="h-4 w-4" />
    </Link>
  );
}

function ImageSlot({
  label,
  ratio = "16/10",
  className,
}: {
  label: string;
  ratio?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-center overflow-hidden rounded-xl border bg-white",
        className,
      )}
      style={{
        aspectRatio: ratio,
        borderColor: C.border,
        backgroundImage:
          "linear-gradient(135deg, #FAFAFA 25%, #F4F4F5 25%, #F4F4F5 50%, #FAFAFA 50%, #FAFAFA 75%, #F4F4F5 75%)",
        backgroundSize: "16px 16px",
      }}
    >
      <div
        className="rounded-md border bg-white px-3 py-1.5 text-xs font-medium"
        style={{ color: C.inkSoft, borderColor: C.border }}
      >
        {label}
      </div>
    </div>
  );
}

/* ----------------------------- NAV ----------------------------- */

function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { href: "#problemes", label: "Problèmes" },
    { href: "#fonctionnalites", label: "Fonctionnalités" },
    { href: "#tarifs", label: "Tarifs" },
  ];

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full transition-all",
        scrolled ? "border-b backdrop-blur" : "",
      )}
      style={{
        backgroundColor: scrolled ? "rgba(255,255,255,0.85)" : "transparent",
        borderColor: C.border,
      }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/landing" className="flex items-center gap-2">
          <img src={sotasLogo} alt="Sotas" className="h-7 w-7 logo-crisp" />
          <span className="text-[17px] font-semibold tracking-tight" style={{ color: C.ink }}>
            Sotas
          </span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm font-medium transition-colors hover:opacity-70"
              style={{ color: C.inkSoft }}
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            to="/en"
            className="text-xs font-medium uppercase tracking-wider transition-colors hover:opacity-70"
            style={{ color: C.inkSoft }}
          >
            EN
          </Link>
          <Link
            to="/auth"
            className="text-sm font-medium transition-colors hover:opacity-70"
            style={{ color: C.ink }}
          >
            Se connecter
          </Link>
          <CtaPrimary>{PRIMARY_CTA}</CtaPrimary>
        </div>

        <button
          className="md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Menu"
          style={{ color: C.ink }}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="border-t md:hidden" style={{ borderColor: C.border, backgroundColor: C.bg }}>
          <div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 py-4">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-2 text-sm font-medium"
                style={{ color: C.ink }}
              >
                {l.label}
              </a>
            ))}
            <Link
              to="/en"
              className="rounded-md px-2 py-2 text-sm font-medium"
              style={{ color: C.inkSoft }}
            >
              English
            </Link>
            <Link
              to="/auth"
              className="rounded-md px-2 py-2 text-sm font-medium"
              style={{ color: C.ink }}
            >
              Se connecter
            </Link>
            <div className="pt-2">
              <CtaPrimary className="w-full">{PRIMARY_CTA}</CtaPrimary>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

/* ----------------------------- HERO ----------------------------- */

function Hero() {
  return (
    <section className="relative" style={{ backgroundColor: C.bg }}>
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-16 md:pb-28 md:pt-24">
        <div className="grid items-center gap-12 md:grid-cols-12 md:gap-16">
          <div className="md:col-span-6">
            <h1
              className="text-[40px] font-semibold leading-[1.05] tracking-[-0.02em] md:text-[60px]"
              style={{ color: C.ink }}
            >
              Prouve à tes clients la valeur de chaque heure travaillée.
            </h1>
            <p
              className="mt-6 max-w-xl text-[17px] leading-relaxed md:text-[19px]"
              style={{ color: C.inkSoft }}
            >
              Sotas, le gestionnaire de tâches des consultants indépendants. Suis tes tâches, ton
              temps et tes livrables — et exporte un rapport client clair en un clic.
            </p>

            <div className="mt-8 flex flex-col items-start gap-2">
              <CtaPrimary>{PRIMARY_CTA}</CtaPrimary>
              <span className="pl-1 text-xs" style={{ color: C.inkSoft }}>
                Sans carte bancaire.
              </span>
            </div>
          </div>

          <div className="md:col-span-6">
            <ImageSlot
              label="Capture : Cockpit client / Rapport PDF"
              ratio="4/3"
              className="shadow-[0_30px_80px_-30px_rgba(37,99,235,0.25)]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- PROBLÈMES --------------------------- */

function Problems() {
  const pains = [
    "Tes clients se demandent ce que tu as fait ce mois-ci.",
    "Tes preuves de travail sont éparpillées entre Notion, un tableur et ta mémoire.",
    "Justifier ta valeur te prend des heures que tu ne factures pas.",
  ];
  return (
    <section id="problemes" style={{ backgroundColor: C.bgAlt }}>
      <div className="mx-auto max-w-4xl px-5 py-20 md:py-28">
        <p
          className="text-xs font-semibold uppercase tracking-[0.18em]"
          style={{ color: C.brand }}
        >
          Ça te parle ?
        </p>
        <div className="mt-8 space-y-6">
          {pains.map((p, i) => (
            <p
              key={i}
              className="text-[22px] font-medium leading-snug md:text-[28px]"
              style={{ color: C.ink }}
            >
              {p}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- 4 PILIERS --------------------------- */

function Pillar({
  icon: Icon,
  title,
  desc,
  slotLabel,
  featured = false,
}: {
  icon: typeof FolderKanban;
  title: string;
  desc: string;
  slotLabel: string;
  featured?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border p-6 md:p-8",
        featured && "ring-1",
      )}
      style={{
        borderColor: featured ? C.brand : C.border,
        backgroundColor: C.bg,
        // @ts-expect-error ring color via CSS var
        "--tw-ring-color": C.brand,
      }}
    >
      <div className="flex items-center gap-3">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-lg"
          style={{
            backgroundColor: featured ? C.brand : "#EFF3FF",
            color: featured ? "#FFFFFF" : C.brand,
          }}
        >
          <Icon className="h-5 w-5" />
        </div>
        {featured && (
          <span
            className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
            style={{ backgroundColor: "#EFF3FF", color: C.brand }}
          >
            Le cœur de Sotas
          </span>
        )}
      </div>
      <h3
        className="mt-5 text-[22px] font-semibold tracking-tight md:text-[26px]"
        style={{ color: C.ink }}
      >
        {title}
      </h3>
      <p className="mt-3 text-[15px] leading-relaxed" style={{ color: C.inkSoft }}>
        {desc}
      </p>
      <div className="mt-6">
        <ImageSlot label={slotLabel} ratio={featured ? "16/10" : "16/10"} />
      </div>
    </div>
  );
}

function Pillars() {
  return (
    <section id="fonctionnalites" style={{ backgroundColor: C.bg }}>
      <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
        <div className="max-w-3xl">
          <h2
            className="text-[32px] font-semibold tracking-tight md:text-[44px]"
            style={{ color: C.ink }}
          >
            Tout ce qu'il te faut pour livrer, suivre et prouver.
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:mt-16 md:grid-cols-6">
          {/* Pilier b — vedette, sur toute la largeur */}
          <div className="md:col-span-6">
            <Pillar
              featured
              icon={FileText}
              title="Tes heures deviennent un rapport client"
              desc="Suis ton temps et transforme-le en un rapport PDF professionnel, prêt à envoyer, en un clic."
              slotLabel="Capture : aperçu du rapport PDF généré"
            />
          </div>

          <div className="md:col-span-2">
            <Pillar
              icon={FolderKanban}
              title="Un cockpit par client"
              desc="Vois d'un coup d'œil, pour chaque client, ce qui est fait, en cours et à venir."
              slotLabel="Capture : Cockpit client"
            />
          </div>
          <div className="md:col-span-2">
            <Pillar
              icon={Layers}
              title="Tes process, prêts à l'emploi"
              desc="Crée des templates pour tes missions récurrentes : tu ne repars plus jamais de zéro."
              slotLabel="Capture : Templates"
            />
          </div>
          <div className="md:col-span-2">
            <Pillar
              icon={Zap}
              title="Capture une tâche en deux secondes"
              desc="Une barre de commande rapide pour noter une idée ou une tâche sans casser ton flow."
              slotLabel="Capture : Quick capture (⌘K)"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- PREUVE --------------------------- */

function Proof() {
  const signals = [
    { icon: ShieldCheck, label: "Tes données sont privées et sécurisées." },
    { icon: MapPin, label: "Hébergé en Europe — conforme RGPD." },
    { icon: UserCheck, label: "Pensé pour les indépendants, pas pour les grandes équipes." },
  ];
  return (
    <section style={{ backgroundColor: C.bgAlt }}>
      <div className="mx-auto max-w-5xl px-5 py-20 md:py-28">
        <div className="text-center">
          <h2
            className="text-[32px] font-semibold tracking-tight md:text-[44px]"
            style={{ color: C.ink }}
          >
            Le livrable qui fait la différence
          </h2>
        </div>

        <div className="mt-12">
          <ImageSlot
            label="Capture : Rapport PDF client (page complète)"
            ratio="4/3"
            className="shadow-[0_40px_100px_-40px_rgba(37,99,235,0.3)]"
          />
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {signals.map((s, i) => (
            <div
              key={i}
              className="flex items-start gap-3 rounded-xl border bg-white p-5"
              style={{ borderColor: C.border }}
            >
              <s.icon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.brand }} />
              <p className="text-[14px] leading-relaxed" style={{ color: C.ink }}>
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- PRICING --------------------------- */

function PriceCard({
  name,
  price,
  tagline,
  features,
  ctaLabel,
  featured = false,
  note,
}: {
  name: string;
  price: string;
  tagline: string;
  features: string[];
  ctaLabel: string;
  featured?: boolean;
  note?: string;
}) {
  return (
    <div
      className={cn("flex flex-col rounded-2xl border p-8 transition-shadow")}
      style={{
        borderColor: featured ? C.brand : C.border,
        backgroundColor: C.bg,
        boxShadow: featured ? "0 20px 60px -25px rgba(37,99,235,0.35)" : "none",
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold" style={{ color: C.ink }}>
          {name}
        </h3>
        {featured && (
          <span
            className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white"
            style={{ backgroundColor: C.brand }}
          >
            Recommandé
          </span>
        )}
      </div>
      <div className="mt-4 flex items-baseline gap-1">
        <span className="text-[40px] font-semibold tracking-tight" style={{ color: C.ink }}>
          {price}
        </span>
      </div>
      <p className="mt-2 text-[14px]" style={{ color: C.inkSoft }}>
        {tagline}
      </p>

      <ul className="mt-6 space-y-3">
        {features.map((f, i) => (
          <li key={i} className="flex items-start gap-2.5 text-[14px]" style={{ color: C.ink }}>
            <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.brand }} />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8">
        {featured ? (
          <CtaPrimary className="w-full">{ctaLabel}</CtaPrimary>
        ) : (
          <Link
            to={PRIMARY_CTA_HREF}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border px-5 py-3 text-[15px] font-medium transition-colors"
            style={{ borderColor: C.border, color: C.ink, backgroundColor: C.bg }}
          >
            {ctaLabel}
          </Link>
        )}
        {note && (
          <p className="mt-3 text-center text-xs" style={{ color: C.inkSoft }}>
            {note}
          </p>
        )}
      </div>
    </div>
  );
}

function Pricing() {
  return (
    <section id="tarifs" style={{ backgroundColor: C.bg }}>
      <div className="mx-auto max-w-5xl px-5 py-20 md:py-28">
        <div className="text-center">
          <h2
            className="text-[32px] font-semibold tracking-tight md:text-[44px]"
            style={{ color: C.ink }}
          >
            Un prix simple, sans surprise.
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <PriceCard
            name="Free"
            price="Gratuit"
            tagline="Pour tester Sotas."
            features={[
              "Jusqu'à 3 clients",
              "Templates limités",
              "Rapport PDF avec filigrane Sotas",
            ]}
            ctaLabel={PRIMARY_CTA}
          />
          <PriceCard
            featured
            name="Pro"
            price="[PRIX] € / mois"
            tagline="Pour les consultants qui veulent prouver leur valeur."
            features={[
              "Clients illimités",
              "Templates illimités",
              "Rapport PDF à ta marque (sans filigrane)",
              "Export CSV",
              "Taux horaires & facturation",
            ]}
            ctaLabel="Passer au Pro"
            note="Essai gratuit, sans carte bancaire."
          />
        </div>
      </div>
    </section>
  );
}

/* --------------------------- CTA FINAL --------------------------- */

function FinalCta() {
  return (
    <section style={{ backgroundColor: C.brand }}>
      <div className="mx-auto max-w-4xl px-5 py-20 text-center md:py-28">
        <h2 className="text-[34px] font-semibold leading-tight tracking-tight text-white md:text-[48px]">
          Arrête de justifier ton travail. Prouve-le.
        </h2>
        <div className="mt-8 flex flex-col items-center gap-2">
          <Link
            to={PRIMARY_CTA_HREF}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3.5 text-[15px] font-semibold shadow-sm transition-colors hover:bg-white/90"
            style={{ color: C.brand }}
          >
            {PRIMARY_CTA}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <span className="text-xs text-white/80">Sans carte bancaire.</span>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- FOOTER --------------------------- */

function Footer() {
  const legal = [
    { label: "Mentions légales", href: "/legal/mentions" },
    { label: "Politique de confidentialité", href: "/legal/confidentialite" },
    { label: "CGV", href: "/legal/cgv" },
    { label: "Contact", href: "mailto:contact@sotas.app" },
  ];
  return (
    <footer style={{ backgroundColor: C.bg, borderTop: `1px solid ${C.border}` }}>
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <div className="flex items-center gap-2">
              <img src={sotasLogo} alt="Sotas" className="h-7 w-7 logo-crisp" />
              <span className="text-[17px] font-semibold tracking-tight" style={{ color: C.ink }}>
                Sotas
              </span>
            </div>
            <p className="mt-3 text-sm" style={{ color: C.inkSoft }}>
              Le task manager des consultants qui prouvent leur travail.
            </p>
          </div>

          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {legal.map((l) => (
              <li key={l.href}>
                {l.href.startsWith("mailto:") ? (
                  <a
                    href={l.href}
                    className="text-sm transition-colors hover:opacity-70"
                    style={{ color: C.inkSoft }}
                  >
                    {l.label}
                  </a>
                ) : (
                  <Link
                    to={l.href}
                    className="text-sm transition-colors hover:opacity-70"
                    style={{ color: C.inkSoft }}
                  >
                    {l.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div
          className="mt-10 border-t pt-6 text-xs"
          style={{ borderColor: C.border, color: C.inkSoft }}
        >
          © {new Date().getFullYear()} Sotas. Tous droits réservés.
        </div>
      </div>
    </footer>
  );
}

/* ----------------------------- PAGE ----------------------------- */

export default function Landing() {
  usePageMeta({
    // 58 chars — under the 60-char SEO cap.
    title: "Sotas — Prouve la valeur de chaque heure facturée",
    description:
      "Sotas, le gestionnaire de tâches des consultants indépendants. Suis tes tâches, ton temps et tes livrables, et exporte un rapport client clair en un clic.",
    canonicalPath: "/landing",
    lang: "fr",
  });

  return (
    <div
      className="min-h-screen font-sans antialiased"
      style={{ backgroundColor: C.bg, color: C.ink, fontFamily: "Inter, ui-sans-serif, system-ui" }}
    >
      <Navbar />
      <main>
        <Hero />
        <Problems />
        <Pillars />
        <Proof />
        <Pricing />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
