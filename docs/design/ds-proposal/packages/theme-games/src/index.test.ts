import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  compileTheme,
  compileThemeWithModes,
  createComponent,
  entropicTheme,
  forgeTheme,
  sentTechTheme,
  validateTenantTheme
} from "@sentropic/design-system-themes";
import type { TokenTree } from "@sentropic/design-system-themes";
import { describe, expect, it } from "vitest";
import { gamesTheme } from "./index.js";

type ThemeComponent = ReturnType<typeof createComponent>;

const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const selector = ':root, [data-theme="games"], [data-st-theme="games"]';

/** Every leaf of a token tree, by its dotted path. */
function leaves(tree: TokenTree, path = ""): Map<string, string> {
  const found = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (value === undefined) continue;
    if (typeof value === "object") for (const [name, leaf] of leaves(value, `${path}${key}.`)) found.set(name, leaf);
    else found.set(path + key, String(value));
  }
  return found;
}

/** The blocks of a compiled sheet: the day, the evening of the device, the evening that was asked for. */
const blocksOf = (css: string) => css.split(/^(?=\S.*\{$)/m).filter((block) => block.includes("--st-"));

describe("gamesTheme", () => {
  it("maps the identity of the games into the Sentropic contract", () => {
    expect(gamesTheme).toMatchObject({ id: "games", label: "Games", mode: "light" });

    const css = compileTheme(gamesTheme);
    expect(css).toContain('[data-st-theme="games"]');
    expect(css).toContain("--st-component-control-hoverBackground:");
    expect(css).toContain("--st-component-control-hoverBorder:");
    expect(css).toContain("--st-component-selection-switchTrackChecked");
    expect(css).toContain("--st-field-style: outline;");
  });

  it("stays inside the closed value grammar, in both lights", () => {
    const result = validateTenantTheme(gamesTheme);
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it("publishes the expected anatomy for the main controls", () => {
    const component = gamesTheme.tokens.component as unknown as ThemeComponent;
    expect(component.control).toMatchObject({ background: "#fbf3e3", hoverBackground: "#f1e4ca", border: "#93692f" });
    expect(component.control.anatomy?.field).toMatchObject({ style: "outline", fillBg: "var(--st-semantic-surface-raised)" });
    expect(component.control.anatomy?.focus).toMatchObject({
      strategy: "double",
      outline: "3px solid #12306b",
      boxShadow: "0 0 0 3px #ffffff",
      offset: "3px"
    });
    expect(component.tabs).toMatchObject({ activeText: "var(--st-semantic-action-primary)" });
    // 44, 48 and 56 px, for a button, a field and a round button alike.
    for (const [size, height] of [["sm", "2.75rem"], ["md", "3rem"], ["lg", "3.5rem"]] as const) {
      expect(component.button.anatomy.density?.[size]?.controlHeight).toBe(height);
      expect(component.control[`${size}Height`]).toBe(height);
      expect(component.iconButton[`${size}Size`]).toBe(height);
    }
  });

  it("emits the colours and the fonts of the day", () => {
    const css = compileTheme(gamesTheme);
    expect(css).toContain("--st-semantic-action-primary: #8a4b0c;");
    expect(css).toContain("--st-semantic-text-primary: #2c1a0f;");
    expect(css).toContain("--st-semantic-action-danger: #a5281b;");
    expect(css).toContain("--st-semantic-surface-inverse: #2c1a0f;");
    expect(css).toContain("--st-semantic-surface-default: #fbf3e3;");
    expect(css).toContain("--st-foundation-focus-color: #12306b;");
    expect(css).toContain("Caprasimo");
    expect(css).toContain("Gabarito");
  });

  it("emits the colours of the evening, for the device and on demand", () => {
    const [day, device, asked, ...others] = blocksOf(compileThemeWithModes(gamesTheme, { selector }));
    expect(others).toEqual([]);
    expect(day).toContain("--st-semantic-surface-default: #fbf3e3;");
    expect(device).toContain("prefers-color-scheme: dark");
    for (const evening of [device, asked]) {
      expect(evening).toContain("--st-semantic-surface-default: #22150d;");
      expect(evening).toContain("--st-semantic-text-primary: #f8eedc;");
      expect(evening).toContain("--st-semantic-action-primary: #f1b043;");
      expect(evening).toContain("--st-semantic-action-danger: #f2917f;");
      expect(evening).toContain("--st-semantic-surface-inverse: #f8eedc;");
    }
  });

  it("adds the roles of the games, in both lights, and to no other theme", () => {
    const [day, , evening] = blocksOf(compileThemeWithModes(gamesTheme, { selector }));
    const rolesIn = (css: string) => [...css.matchAll(/--st-semantic-game-([\w-]+):/g)].map((match) => match[1]);
    expect(rolesIn(day)).toEqual([
      "room-wall", "room-shade", "room-text", "room-veil", "room-foot",
      "ivory-light", "ivory-dark", "ivory-ring", "ivory-edge", "ivory-text", "ivory-textSoft",
      "brass-light", "brass-dark", "brass-edge", "brass-text",
      "mark-fill", "mark-rim", "focus-line", "focus-halo", "drop",
      "font-display", "font-label", "motion-press", "motion-spring", "motion-easing"
    ]);
    expect(rolesIn(evening)).toEqual(rolesIn(day));
    expect(day).toContain("--st-semantic-game-brass-dark: #f1b043;");
    expect(evening).toContain("--st-semantic-game-brass-dark: #e8a23a;");
    for (const other of [sentTechTheme, forgeTheme, entropicTheme]) {
      expect(compileThemeWithModes(other)).not.toContain("--st-semantic-game-");
    }
  });

  it("writes by hand only the leaves that no foundation token reaches", () => {
    const { foundation, semantic, component } = gamesTheme.tokens as { foundation: never; semantic: never; component: TokenTree };
    const built = leaves(createComponent(semantic, foundation) as unknown as TokenTree);
    const written = [...leaves(component)].filter(([path, value]) => built.get(path) !== value).map(([path]) => path);
    expect(written).toEqual([
      "button.radius", "button.primaryBackground", "button.primaryText", "button.secondaryText",
      "button.anatomy.shape.radius", "button.anatomy.shape.borderWidth", "button.anatomy.states.hover.bg",
      "input.background",
      "control.border", "control.hoverBorder", "control.smHeight", "control.mdHeight", "control.lgHeight",
      "control.anatomy.field.borderTop", "control.anatomy.field.borderRight", "control.anatomy.field.borderBottom", "control.anatomy.field.borderLeft",
      "iconButton.smSize", "iconButton.mdSize", "iconButton.lgSize", "iconButton.radius"
    ]);
    // Nothing is added and nothing is lost.
    expect([...leaves(component).keys()]).toEqual([...built.keys()]);
  });

  it("keeps css/games.css up to date with src/index.ts", () => {
    const committed = readFileSync(join(packageRoot, "css", "games.css"), "utf8");
    const generated = execFileSync(process.execPath, [join(packageRoot, "scripts", "build-css.mjs"), "--stdout"], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024
    });
    expect(committed).toBe(generated);
    expect(committed).toContain(compileThemeWithModes(gamesTheme, { selector }));
    expect(committed).toContain(`${selector} {`);
  });
});
