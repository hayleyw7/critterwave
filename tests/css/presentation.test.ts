import { describe, expect, it } from "vitest";
import { readCssModule } from "./bundle.js";

describe("css/presentation.css — teach flashes", () => {
  const styles = readCssModule("presentation.css");

  it("flashes hype bar and text three times in unison on first-hype and maxed flashes", () => {
    const flashRule = styles.match(
      /\.hype-stat-wrap\.hype-first-dance-flash \.hype-bar,\s*[\s\S]*?animation: hype-teach-flash 0\.45s ease-out 3;/
    )?.[0];

    expect(flashRule).toContain(".hype-stat-wrap.hype-first-dance-flash .hype-stat::after");
    expect(flashRule).toContain(".hype-stat-wrap.hype-maxed-flash .hype-bar");
    expect(flashRule).toContain(".hype-stat-wrap.hype-maxed-flash .hype-stat::after");
    expect(styles).toMatch(/\.hype-stat-wrap\.hype-first-dance-flash \.hype-stat,\s*\.hype-stat-wrap\.hype-maxed-flash \.hype-stat \{\s*animation: hype-label-flash 0\.45s ease-out 3;/);
    expect(flashRule).not.toContain("animation-delay");
    expect(styles).toContain("@keyframes hype-teach-flash");
    expect(styles).toContain("animation: hype-settle-flash 1.35s ease-out 1 both;");
    expect(styles).toMatch(/@keyframes hype-settle-flash \{[\s\S]*?100% \{\s*box-shadow: 0 0 10px 2px var\(--hype-flash-color\);/);
    expect(styles).not.toContain("@keyframes hype-teach-text-pulse");
  });

  it("limits lethal HP pulses to two and leaves the static warning outline", () => {
    expect(styles).toContain("animation: hp-flash 0.6s ease-in-out 2;");
    expect(styles).toContain("animation: hp-warning-outline 0.6s ease-in-out 2;");
    expect(styles).not.toMatch(/animation:\s*hp-flash[^;]*infinite/);
    expect(styles).toMatch(/\.hp-bar\.hp-low \{[\s\S]*?outline: 2px solid var\(--hp-danger-outline\);/);
  });

  it("defines hp teach pulse on the bar track (not the fill)", () => {
    expect(styles).toContain(".hp-bar.hp-first-heal-flash");
    expect(styles).toContain(".hp-bar.hp-first-attack-flash");
    expect(styles).toContain(".hp-bar.hp-first-wave-heal-flash");
    expect(styles).toContain("@keyframes hp-teach-pulse");
    expect(styles).not.toMatch(
      /\.hp-bar\.hp-first-heal-flash \.player-hp[\s\S]*?animation: hp-teach-pulse/
    );
  });
});

describe("css/combat.css — teach keyframes", () => {
  const styles = readCssModule("combat.css");

  it("defines command hint pulse animation", () => {
    expect(styles).toContain("@keyframes cmd-hint-pulse");
    expect(styles).toContain(".command-menu .cmd.cmd-hint-flash");
  });
});

describe("css/combat.css — command button text colors", () => {
  const styles = readCssModule("combat.css");

  const cmdBaseColorIndex = styles.indexOf(".cmd {");
  const attackColorRule = ".command-menu .cmd.cmd-attack";
  const attackColorIndex = styles.indexOf(attackColorRule);

  it("sets per-action text colors on menu buttons after the base .cmd color rule", () => {
    expect(cmdBaseColorIndex).toBeGreaterThanOrEqual(0);
    expect(attackColorIndex).toBeGreaterThan(cmdBaseColorIndex);
    expect(styles.indexOf(`${attackColorRule} {\n  color: var(--cmd-attack-text);`)).toBeGreaterThan(
      cmdBaseColorIndex
    );
    expect(styles).toContain(".command-menu .cmd.cmd-heal {\n  color: var(--cmd-heal-text);");
    expect(styles).toContain(".command-menu .cmd.cmd-dance {\n  color: var(--cmd-dance-text);");
    expect(styles).toContain(".command-menu .cmd.cmd-run {\n  color: var(--cmd-run-text);");
  });

  it("does not rely on single-class .cmd-attack rules that lose to .cmd { color }", () => {
    expect(styles).not.toMatch(/^\s*\.cmd-attack,\s*$/m);
  });
});
