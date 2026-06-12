import { describe, it, expect } from "vitest";

/**
 * Structural / contract tests that verify the responsive Tailwind classes
 * in TopBar and Upcoming are correct for mobile-first behaviour.
 *
 * We read the raw source instead of rendering, because these components
 * have many context dependencies. The classes ARE the contract.
 */

// ── TopBar responsive classes ──

describe("TopBar responsive classes", () => {
  let code: string;

  beforeAll(async () => {
    const source = import.meta.glob("/src/components/app/TopBar.tsx", { as: "raw", eager: true });
    code = Object.values(source)[0] as string;
  });

  it("hamburger menu button uses lg:hidden (visible only < 1024px)", () => {
    // The mobile menu button should disappear at lg breakpoint
    expect(code).toMatch(/lg:hidden.*Open menu|Open menu.*lg:hidden/s);
  });

  it("Sotas logo uses hidden lg:flex (visible only ≥ 1024px)", () => {
    // The logo button should show at lg breakpoint
    expect(code).toMatch(/hidden lg:flex.*Go to Inbox|Go to Inbox.*hidden lg:flex/s);
  });

  it("Command Bar text uses hidden lg:inline (visible only ≥ 1024px)", () => {
    expect(code).toContain('hidden lg:inline">Command Bar');
  });

  it("search fallback text uses lg:hidden for mobile", () => {
    expect(code).toContain('lg:hidden sr-only">Search');
  });

  it("header is h-12 with responsive padding (px-2 sm:px-3)", () => {
    expect(code).toContain("h-12");
    expect(code).toContain("px-2");
    expect(code).toContain("sm:px-3");
  });

  it("sidebar toggle uses hidden lg:flex", () => {
    expect(code).toContain("hidden lg:flex");
  });

  it("overdue filter uses hidden sm:inline-flex (hidden on smallest mobile)", () => {
    expect(code).toContain("hidden sm:inline-flex");
  });
});

// ── Upcoming page column layout ──

describe("Upcoming page responsive column layout", () => {
  let code: string;

  beforeAll(async () => {
    const source = import.meta.glob("/src/pages/Upcoming.tsx", { as: "raw", eager: true });
    code = Object.values(source)[0] as string;
  });

  it("mobile bucket tab bar uses lg:hidden (not md:hidden)", () => {
    expect(code).toContain('className="lg:hidden border-b border-border bg-background"');
  });

  it("snap scroll disables at lg breakpoint (lg:snap-none)", () => {
    expect(code).toContain("lg:snap-none");
    expect(code).not.toContain("md:snap-none");
  });

  it("columns expand at lg breakpoint (lg:w-auto lg:flex-1 lg:min-w-[220px])", () => {
    expect(code).toContain("lg:w-auto lg:flex-1 lg:min-w-[220px]");
    expect(code).not.toContain("md:w-auto md:flex-1 md:min-w-[220px]");
  });

  it("columns are full-width on mobile with snap-start", () => {
    expect(code).toContain("snap-start snap-center shrink-0 w-full");
    expect(code).toContain("snap-x snap-mandatory");
  });

  it("dot indicators use lg:hidden", () => {
    expect(code).toContain('className="lg:hidden flex items-center justify-center gap-1.5');
  });

  it("scroller has scroll-smooth and overscroll-x-contain for fluid UX", () => {
    expect(code).toContain("scroll-smooth");
    expect(code).toContain("overscroll-x-contain");
  });

  it("no md: breakpoints remain in column layout classes", () => {
    // Only lg: should be used for the critical layout switches
    expect(code).not.toContain("md:snap-none");
    expect(code).not.toContain("md:min-w-[220px]");
  });
});
