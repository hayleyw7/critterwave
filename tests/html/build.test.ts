import { execSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function normalizeGameScriptSrc(html: string): string {
  return html.replace(/js\/game\.js\?v=\d+/g, "js/game.js");
}

describe("html build pipeline", () => {
  it("build-html output matches the monolith backup", () => {
    execSync("node scripts/build-html.mjs", { cwd: root, stdio: "pipe" });
    const built = normalizeGameScriptSrc(readFileSync(join(root, "index.html"), "utf8"));
    const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const backup = normalizeGameScriptSrc(
      readFileSync(join(root, "scripts/index.html.bak"), "utf8").replaceAll("{{APP_VERSION}}", version)
    );
    expect(built).toBe(backup);
    expect(built).toContain(`<p class="help-version">Version ${version}</p>`);
    expect(built).not.toContain("{{APP_VERSION}}");
  });

  it("keeps the package and lockfile release versions in sync", () => {
    const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const lockfile = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
    expect(lockfile.version).toBe(version);
    expect(lockfile.packages[""].version).toBe(version);
  });

  it("uses the current package version for the Help label after a version bump", () => {
    const fixture = mkdtempSync(join(tmpdir(), "critterwave-version-"));
    try {
      cpSync(join(root, "html"), join(fixture, "html"), { recursive: true });
      mkdirSync(join(fixture, "scripts"));
      copyFileSync(join(root, "scripts/build-html.mjs"), join(fixture, "scripts/build-html.mjs"));
      const version = "9.8.7";
      writeFileSync(join(fixture, "package.json"), JSON.stringify({ version }));
      execSync("node scripts/build-html.mjs", { cwd: fixture, stdio: "pipe" });
      const html = readFileSync(join(fixture, "index.html"), "utf8");
      expect(html).toContain(`<p class="help-version">Version ${version}</p>`);
      expect(html).not.toContain("{{APP_VERSION}}");
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});
