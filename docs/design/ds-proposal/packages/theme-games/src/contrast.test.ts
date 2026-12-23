import { compileThemeWithModes } from "@sentropic/design-system-themes";
import { describe, expect, it } from "vitest";
import { gamesTheme } from "./index.js";

// WCAG 2.x contrast of what the compiled sheet really says, in both lights: a
// variable is followed to its colour, and a gradient counts by its worst end.

type Vars = ReadonlyMap<string, string>;

const [day, , evening] = compileThemeWithModes(gamesTheme)
  .split(/^(?=\S.*\{$)/m)
  .filter((block) => block.includes("--st-"))
  .map((block): Vars => new Map([...block.matchAll(/^\s*(--[\w-]+):\s*(.+?);\s*$/gm)].map((match) => [match[1], match[2]])));

/** The colours that a variable can show. */
function coloursOf(vars: Vars, value: string): string[] {
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  if (reference) {
    const target = vars.get(reference[1]);
    if (target === undefined) throw new Error(`${reference[1]} is not emitted`);
    return coloursOf(vars, target);
  }
  const gradient = /^linear-gradient\((.+)\)$/.exec(value);
  if (gradient) return gradient[1].split(/,\s*/).flatMap((stop) => coloursOf(vars, stop));
  if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error(`${value} is not a plain colour`);
  return [value];
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function ratio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const surfaces = ["semantic-surface-default", "semantic-surface-subtle", "semantic-surface-raised"];

describe.each([["by day", day], ["in the evening", evening]] as const)("contrast of the games theme %s", (_, vars) => {
  const colours = (name: string) => coloursOf(vars, `var(--st-${name})`);
  const expectAtLeast = (floor: number, front: string, ground: string) => {
    for (const a of colours(front)) for (const b of colours(ground)) {
      expect(ratio(a, b), `${front} ${a} on ${ground} ${b}`).toBeGreaterThanOrEqual(floor);
    }
  };

  it("reaches 4.5 for every text on every surface", () => {
    const texts = ["text-primary", "text-secondary", "text-muted", "text-link", "action-primary", "feedback-success", "feedback-warning", "feedback-error", "feedback-info"];
    for (const text of texts) for (const surface of surfaces) expectAtLeast(4.5, `semantic-${text}`, surface);
  });

  it("reaches 4.5 for the words on filled parts", () => {
    for (const [front, ground] of [
      ["semantic-action-primaryText", "semantic-action-primary"],
      ["semantic-action-primaryText", "semantic-action-primaryHover"],
      ["semantic-action-secondaryText", "semantic-action-secondary"],
      ["semantic-action-secondaryText", "semantic-action-secondaryHover"],
      ["semantic-text-inverse", "semantic-surface-inverse"],
      ["semantic-text-inverse", "semantic-action-danger"],
      ["component-button-primaryText", "component-button-primaryBackground"],
      ["component-button-primaryText", "component-button-anatomy-states-hover-bg"],
      ["component-button-secondaryText", "component-button-secondaryBackground"],
      ["component-button-secondaryText", "component-button-secondaryHoverBackground"],
      ["component-control-placeholderText", "component-control-anatomy-field-fillBg"],
      ["component-pagination-activeText", "component-pagination-activeBackground"],
      ["component-tag-neutralText", "component-tag-neutralBackground"],
      ["component-badge-infoText", "component-badge-infoBackground"],
      ["component-tooltip-text", "component-tooltip-background"],
      ["component-selection-checkedText", "component-selection-checkedBackground"],
      ["component-selectableRow-selectedText", "component-selectableRow-selectedBackground"],
      ["semantic-game-ivory-textSoft", "component-button-secondaryBackground"],
      ["semantic-game-room-text", "semantic-game-room-shade"]
    ]) expectAtLeast(4.5, front, ground);
  });

  it("reaches 3 for lines, switches and the eight categories", () => {
    const shapes = ["semantic-border-strong", "semantic-border-interactive", "component-control-border", "component-selection-switchTrack", "component-selection-switchTrackChecked"];
    for (let category = 1; category <= 8; category += 1) shapes.push(`semantic-data-category${category}`);
    for (const shape of shapes) for (const surface of surfaces) expectAtLeast(3, shape, surface);
    expectAtLeast(3, "component-selection-switchThumb", "component-selection-switchTrack");
    expectAtLeast(3, "component-selection-switchThumb", "component-selection-switchTrackChecked");
    expectAtLeast(3, "semantic-game-mark-fill", "semantic-game-mark-rim");
    expectAtLeast(3, "component-button-secondaryBorder", "component-button-secondaryBackground");
  });

  it("shows the focus on every ground, by one of its two colours (WCAG technique C40)", () => {
    const pairs = [[colours("foundation-focus-color")[0], "#ffffff"], [colours("semantic-game-focus-halo")[0], colours("semantic-game-focus-line")[0]]];
    const grounds = [...surfaces, "semantic-game-room-wall", "semantic-game-room-shade", "component-button-primaryBackground", "component-button-secondaryBackground", "semantic-action-primary"];
    for (const [halo, line] of pairs) {
      expect(ratio(halo, line)).toBeGreaterThanOrEqual(9);
      for (const ground of grounds) for (const colour of colours(ground)) {
        expect(Math.max(ratio(halo, colour), ratio(line, colour)), `focus on ${ground} ${colour}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
