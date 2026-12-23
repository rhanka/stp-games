import { buildChevron, createComponent } from "@sentropic/design-system-themes";
import type { TenantTheme } from "@sentropic/design-system-themes";

/**
 * "Games": the theme of stp-games, free family games for phones. An original
 * look ("the games table": ivory and brass pieces, a room by day and in the
 * evening), not a clone of a brand.
 *
 * Every value comes from `docs/design/GAME_THEME.md` of stp-games (called "GT"
 * below, with the number of its section) and is the same as in the sheet the
 * app uses, `docs/design/theme/games.css`. Values made for this package only
 * are marked "derived" here and listed in MAPPING.md.
 *
 * Two lights: `tokens` is the day, `tokensDark` the evening. The anatomy blocks
 * of `foundation` point at semantic variables, so that one foundation serves both.
 */

// --- colours of the day (GT 2) ----------------------------------------------
const day = {
  // The room, seen behind the shelves and under a scene.
  room: {
    wall: "#8a9f76",
    shade: "#2b4132",
    text: "#fff8ea",
    veil: "rgb(18 36 26 / 0.84)",
    foot: "rgb(40 20 8 / 0.94)"
  },
  // The two materials of what can be touched.
  ivory: {
    light: "#fffaf0",
    dark: "#f0dcb6",
    ring: "#a26f1f",
    edge: "#b48748",
    text: "#2c1a0f",
    textSoft: "#63432a"
  },
  brass: {
    light: "#ffe08c",
    dark: "#f1b043",
    edge: "#a4661a",
    text: "#2c1a0f"
  },
  // Panels: what is read.
  panel: {
    base: "#fbf3e3",
    quiet: "#f1e4ca",
    raised: "#fffaf0",
    overlay: "rgb(24 12 4 / 0.62)"
  },
  ink: {
    strong: "#2c1a0f",
    soft: "#63432a",
    quiet: "#75553a",
    link: "#7a3e08",
    onAccent: "#fffaf0"
  },
  line: {
    soft: "#dcc79c",
    strong: "#93692f"
  },
  accent: {
    base: "#8a4b0c",
    hover: "#6b3908" // derived: the accent, darker
  },
  tone: {
    success: "#2c6b34",
    warning: "#8a4b0c",
    error: "#a5281b",
    info: "#1d5c86"
  },
  // Painted wood: the eight categories, used by the pieces on the canvases.
  piece: {
    blue: "#1f66a3",
    red: "#b23a22",
    green: "#2f7a45",
    yellow: "#9a6206",
    violet: "#6d4a9e",
    pink: "#b13468",
    teal: "#1c7577",
    brown: "#7c4526"
  },
  drop: {
    base: "rgb(38 20 6 / 0.42)", // shadow of a piece
    thin: "rgb(38 20 6 / 0.2)", // derived: the same shadow, lighter
    wide: "rgb(38 20 6 / 0.28)" // derived: the same shadow, lighter
  }
} as const;

type Light = { [Group in keyof typeof day]: { [Leaf in keyof (typeof day)[Group]]: string } };

// --- colours of the evening (GT 2) ------------------------------------------
const evening: Light = {
  room: {
    wall: "#5c3418",
    shade: "#170c07",
    text: "#fff1d6",
    veil: "rgb(20 8 4 / 0.84)",
    foot: "rgb(14 6 2 / 0.94)"
  },
  // Pieces stay bright in the evening, with dark writing.
  ivory: {
    light: "#f9ebce",
    dark: "#dfc493",
    ring: "#8d6220",
    edge: "#7a5628",
    text: "#2c1a0f",
    textSoft: "#5a3c25"
  },
  brass: {
    light: "#ffd781",
    dark: "#e8a23a",
    edge: "#865010",
    text: "#2c1a0f"
  },
  panel: {
    base: "#22150d",
    quiet: "#2b1c12",
    raised: "#34241a",
    overlay: "rgb(10 4 1 / 0.72)"
  },
  ink: {
    strong: "#f8eedc",
    soft: "#d3bfa1",
    quiet: "#b59d7d",
    link: "#f5c46b",
    onAccent: "#2c1a0f"
  },
  line: {
    soft: "#4a3423",
    strong: "#9b7a4f"
  },
  accent: {
    base: "#f1b043",
    hover: "#ffd781" // derived: the light end of the brass of the evening
  },
  tone: {
    success: "#7fc487",
    warning: "#f1b043",
    error: "#f2917f",
    info: "#8cc6ec"
  },
  piece: {
    blue: "#6db3ea",
    red: "#f08a72",
    green: "#7dc48a",
    yellow: "#f0bd52",
    violet: "#b79be6",
    pink: "#f08db4",
    teal: "#5fc4c4",
    brown: "#d1996f"
  },
  drop: {
    base: "rgb(0 0 0 / 0.55)",
    thin: "rgb(0 0 0 / 0.45)", // derived
    wide: "rgb(0 0 0 / 0.5)" // derived
  }
};

// The same in both lights (GT 2): places where a piece can go, and the focus.
const signal = {
  markFill: "#45b8f0",
  markRim: "#12303f",
  focusLine: "#fffdf8",
  focusHalo: "#12306b"
} as const;

// --- foundation -------------------------------------------------------------
const foundation = {
  color: {
    // Role "blue" (the brand ramp): the brown of the accent.
    blue: {
      10: day.panel.quiet,
      60: day.accent.base,
      80: day.accent.hover
    },
    // Role "cyan" (the second ramp): brass.
    cyan: {
      10: day.brass.light,
      50: day.brass.dark,
      70: day.brass.edge
    },
    // Role "slate" (the neutral ramp): ivory to ink.
    slate: {
      0: day.panel.raised,
      10: day.panel.base,
      20: day.line.soft,
      60: day.ink.soft,
      80: day.ink.strong,
      90: evening.panel.base
    },
    feedback: {
      success: day.tone.success,
      warning: day.tone.warning,
      error: day.tone.error,
      info: day.tone.info
    }
  },
  // GT 3. Names only, no binary: stp-games serves its own subsets of the two
  // open fonts (SIL OFL 1.1). What is read stays in the font of the device.
  font: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    display: "Caprasimo, Georgia, 'Noto Serif', serif",
    mono: "'SFMono-Regular', Consolas, 'Liberation Mono', monospace"
  },
  // As the base.
  spacing: {
    0: "0",
    1: "0.25rem",
    2: "0.5rem",
    3: "0.75rem",
    4: "1rem",
    6: "1.5rem",
    8: "2rem",
    12: "3rem",
    16: "4rem"
  },
  // GT 4: 8 for a box and a picture, 12 for a field, 16 for a slab and a card.
  radius: {
    none: "0",
    sm: "0.5rem",
    md: "0.75rem",
    lg: "1rem",
    pill: "999px"
  },
  shadow: {
    subtle: `0 1px 2px ${day.drop.thin}`,
    medium: `0 8px 24px ${day.drop.wide}`,
    floating: `0 18px 45px ${day.drop.base}`
  },
  // GT 6: a press takes 80 ms. The spring of the pieces is not here but in
  // `semantic.game.motion`: the components of the design system never bounce.
  motion: {
    fast: "80ms",
    normal: "180ms",
    slow: "280ms",
    easing: "cubic-bezier(0.16, 1, 0.3, 1)"
  },
  // As the base.
  z: {
    header: 50,
    toast: 60,
    overlay: 80,
    modal: 100,
    chat: 110
  },
  // --- anatomy ---------------------------------------------------------------
  borderWidth: {
    none: "0",
    thin: "1px",
    thick: "2px" // the ring of a piece
  },
  borderStyle: {
    solid: "solid"
  },
  // GT 4, for fingers of every age: 44, 48 and 56 px.
  density: {
    sm: {
      controlHeight: "2.75rem",
      paddingBlock: "0",
      paddingInline: "1rem",
      gap: "0.5rem",
      minWidth: "2.75rem",
      fontSize: "1rem"
    },
    md: {
      controlHeight: "3rem",
      paddingBlock: "0",
      paddingInline: "1.125rem",
      gap: "0.5rem",
      minWidth: "3rem",
      fontSize: "1.0625rem"
    },
    lg: {
      controlHeight: "3.5rem",
      paddingBlock: "0",
      paddingInline: "1.5rem",
      gap: "0.625rem",
      minWidth: "3.5rem",
      fontSize: "1.1875rem"
    }
  },
  // GT 3: Gabarito for what is touched, the font of the device for what is read.
  typography: {
    control: {
      family: "Gabarito, 'Trebuchet MS', 'Noto Sans', sans-serif",
      size: "1.0625rem",
      weight: "700",
      lineHeight: "1.4",
      letterSpacing: "0",
      textTransform: "none",
      textDecoration: "none",
      decorationThickness: "auto",
      decorationOffset: "auto"
    },
    field: {
      family: "var(--st-font-sans)",
      size: "1.0625rem",
      weight: "400",
      lineHeight: "1.5",
      letterSpacing: "0",
      textTransform: "none",
      textDecoration: "none",
      decorationThickness: "auto",
      decorationOffset: "auto"
    },
    label: {
      family: "Gabarito, 'Trebuchet MS', 'Noto Sans', sans-serif",
      size: "1.0625rem",
      weight: "700",
      lineHeight: "1.4",
      letterSpacing: "0",
      textTransform: "none",
      textDecoration: "none",
      decorationThickness: "auto",
      decorationOffset: "auto"
    },
    link: {
      family: "inherit",
      size: "inherit",
      weight: "inherit",
      lineHeight: "inherit",
      letterSpacing: "0",
      textTransform: "none",
      textDecoration: "underline",
      decorationThickness: "auto",
      decorationOffset: "0.18em",
      textDecorationHover: "underline",
      decorationThicknessHover: "0.12em",
      decorationOffsetHover: "0.18em"
    }
  },
  disabledOpacity: "0.6", // GT 4
  transition: {
    property: "background-color, border-color, color, box-shadow, outline-color",
    duration: "80ms",
    easing: "cubic-bezier(0.16, 1, 0.3, 1)"
  },
  cursor: {
    interactive: "pointer",
    disabled: "not-allowed",
    text: "text"
  },
  // GT 4: 20, 24 and 28 px.
  iconSize: {
    sm: "1.25rem",
    md: "1.5rem",
    lg: "1.75rem"
  },
  // GT 2 and 4: a white line, then a blue halo. The two are 12.6 to 1 against
  // each other, so one of them shows on every ground (WCAG technique C40). The
  // white is written in `createComponent`; the app has "#fffdf8".
  focus: {
    strategy: "double",
    width: "3px",
    offset: "3px",
    color: signal.focusHalo,
    inset: "3px"
  },
  field: {
    style: "outline",
    fillBg: "var(--st-semantic-surface-raised)",
    underlineColor: "var(--st-semantic-border-strong)",
    underlineWidth: "2px",
    selectAppearance: "none",
    selectChevron: buildChevron("#8a4b0c", { position: "1rem center" }), // day.accent.base
    selectPaddingRight: "2.75rem"
  },
  card: {
    borderWidth: "1px",
    background: "var(--st-semantic-surface-raised)",
    hoverBackground: "var(--st-semantic-surface-subtle)",
    lineHeight: "1.5"
  },
  // GT 4: an ivory piece with its ring. The hover is a gradient too, of one
  // colour: `.st-button` animates its background, and a plain colour would fade
  // in from nothing.
  buttonSecondary: {
    background: "linear-gradient(var(--st-semantic-game-ivory-light), var(--st-semantic-game-ivory-dark))",
    border: "var(--st-semantic-game-ivory-ring)",
    hoverBackground: "linear-gradient(var(--st-semantic-game-ivory-light), var(--st-semantic-game-ivory-light))"
  },
  tabs: {
    activeText: "var(--st-semantic-action-primary)",
    activeBackground: "transparent",
    inactiveBackground: "transparent",
    activeWeight: "700",
    paddingBlock: "0.75rem",
    paddingInline: "0.75rem",
    fontSize: "1.0625rem",
    lineHeight: "1.4",
    indicatorSide: "bottom",
    indicatorMode: "border"
  },
  pagination: {
    background: "transparent",
    border: "transparent",
    borderWidth: "0",
    text: "var(--st-semantic-text-primary)",
    radius: "999px",
    activeBackground: "var(--st-semantic-action-primary)",
    activeText: "var(--st-semantic-action-primaryText)",
    activeBorderWidth: "0",
    activeWeight: "700",
    paddingBlock: "0",
    paddingInline: "0.75rem",
    minSize: "2.75rem",
    fontSize: "1.0625rem",
    lineHeight: "1.4"
  },
  breadcrumb: {
    linkText: "var(--st-semantic-text-link)",
    text: "var(--st-semantic-text-secondary)",
    currentText: "var(--st-semantic-text-primary)",
    separator: "var(--st-semantic-text-muted)",
    fontSize: "1rem",
    lineHeight: "1.5",
    currentWeight: "700"
  },
  alert: {
    background: "var(--st-semantic-surface-raised)",
    text: "var(--st-semantic-text-primary)",
    accentWidth: "0.25rem",
    filetWidth: "0",
    paddingTop: "1rem",
    paddingRight: "1rem",
    paddingBottom: "1rem",
    paddingLeft: "1rem",
    fontSize: "1rem",
    lineHeight: "1.5"
  },
  accordion: {
    text: "var(--st-semantic-text-primary)",
    paddingBlock: "0.875rem",
    paddingInline: "0.5rem",
    fontSize: "1.0625rem",
    fontWeight: "700",
    lineHeight: "1.4"
  },
  collapsible: {
    smFontSize: "1rem",
    smFontWeight: "700",
    smPaddingBlock: "0.625rem",
    smPaddingInline: "0.25rem",
    lgFontSize: "1.0625rem",
    lgPaddingBlock: "0.875rem",
    lgPaddingInline: "0.25rem"
  },
  // GT 3: nothing is written under 15 px.
  tag: {
    radius: "999px",
    paddingBlock: "0.125rem",
    paddingInline: "0.75rem",
    fontSize: "0.9375rem",
    fontWeight: "700",
    lineHeight: "1.5",
    minHeight: "1.75rem",
    neutralBackground: "var(--st-semantic-surface-subtle)",
    neutralText: "var(--st-semantic-text-secondary)"
  },
  badge: {
    radius: "999px",
    paddingBlock: "0.125rem",
    paddingInline: "0.625rem",
    fontSize: "0.9375rem",
    fontWeight: "700",
    lineHeight: "1.5",
    minHeight: "1.75rem",
    infoBackground: "var(--st-semantic-surface-subtle)",
    infoText: "var(--st-semantic-feedback-info)",
    circleSize: "1.75rem",
    circleRadius: "50%",
    circlePadding: "0.125rem",
    smFontSize: "0.9375rem"
  },
  choice: {
    labelFontSize: "1.0625rem",
    labelLineHeight: "1.5",
    radioLineHeight: "1.5",
    labelColor: "var(--st-semantic-text-primary)"
  },
  search: {
    paddingBlock: "0",
    paddingInline: "0.375rem",
    fontSize: "1.0625rem",
    lineHeight: "1.5"
  },
  // GT 4: 68 x 36 with a thumb of 28.
  toggle: {
    trackRadius: "999px",
    trackPadding: "0.25rem",
    trackWidth: "4.25rem",
    trackHeight: "2.25rem",
    thumbSize: "1.75rem",
    trackColor: "var(--st-semantic-border-strong)",
    trackCheckedColor: "var(--st-semantic-action-primary)",
    thumbColor: "var(--st-semantic-surface-raised)",
    fontSize: "1.0625rem",
    lineHeight: "1.5",
    textColor: "var(--st-semantic-text-primary)"
  },
  // The variants for the dark mode are the same: these variables already follow the light.
  selectableRow: {
    selectedBackground: "var(--st-semantic-surface-subtle)",
    selectedAccent: "var(--st-semantic-action-primary)",
    selectedText: "var(--st-semantic-text-primary)",
    selectedBackgroundDark: "var(--st-semantic-surface-subtle)",
    selectedAccentDark: "var(--st-semantic-action-primary)",
    selectedTextDark: "var(--st-semantic-text-primary)",
    captionFontSize: "0.9375rem",
    captionColor: "var(--st-semantic-text-secondary)"
  }
} as const;

// The evening changes what cannot follow a variable: the shadows and a picture.
const foundationDark = {
  ...foundation,
  shadow: {
    subtle: `0 1px 2px ${evening.drop.thin}`,
    medium: `0 8px 24px ${evening.drop.wide}`,
    floating: `0 18px 45px ${evening.drop.base}`
  },
  field: {
    ...foundation.field,
    selectChevron: buildChevron("#f1b043", { position: "1rem center" }) // evening.accent.base
  }
};

// --- semantic, by day --------------------------------------------------------
const semantic = {
  surface: {
    default: day.panel.base,
    subtle: day.panel.quiet,
    raised: day.panel.raised,
    inverse: day.ink.strong,
    overlay: day.panel.overlay
  },
  text: {
    primary: day.ink.strong,
    secondary: day.ink.soft,
    muted: day.ink.quiet,
    inverse: day.ink.onAccent,
    link: day.ink.link
  },
  border: {
    subtle: day.line.soft,
    strong: day.line.strong,
    interactive: day.accent.base
  },
  action: {
    primary: day.accent.base,
    primaryHover: day.accent.hover,
    primaryText: day.ink.onAccent,
    secondary: day.panel.quiet,
    secondaryHover: day.line.soft,
    secondaryText: day.ink.strong,
    danger: day.tone.error
  },
  feedback: {
    success: day.tone.success,
    warning: day.tone.warning,
    error: day.tone.error,
    info: day.tone.info
  },
  status: {
    pending: day.tone.warning,
    processing: day.tone.info,
    completed: day.tone.success,
    failed: day.tone.error
  },
  data: {
    category1: day.piece.blue,
    category2: day.piece.red,
    category3: day.piece.green,
    category4: day.piece.yellow,
    category5: day.piece.violet,
    category6: day.piece.pink,
    category7: day.piece.teal,
    category8: day.piece.brown
  }
} as const;

// --- semantic, in the evening --------------------------------------------------
const semanticDark = {
  surface: {
    default: evening.panel.base,
    subtle: evening.panel.quiet,
    raised: evening.panel.raised,
    inverse: evening.ink.strong,
    overlay: evening.panel.overlay
  },
  text: {
    primary: evening.ink.strong,
    secondary: evening.ink.soft,
    muted: evening.ink.quiet,
    inverse: evening.panel.base,
    link: evening.ink.link
  },
  border: {
    subtle: evening.line.soft,
    strong: evening.line.strong,
    interactive: evening.accent.base
  },
  action: {
    primary: evening.accent.base,
    primaryHover: evening.accent.hover,
    primaryText: evening.ink.onAccent,
    secondary: evening.panel.raised,
    secondaryHover: evening.line.soft,
    secondaryText: evening.ink.strong,
    danger: evening.tone.error
  },
  feedback: {
    success: evening.tone.success,
    warning: evening.tone.warning,
    error: evening.tone.error,
    info: evening.tone.info
  },
  status: {
    pending: evening.tone.warning,
    processing: evening.tone.info,
    completed: evening.tone.success,
    failed: evening.tone.error
  },
  data: {
    category1: evening.piece.blue,
    category2: evening.piece.red,
    category3: evening.piece.green,
    category4: evening.piece.yellow,
    category5: evening.piece.violet,
    category6: evening.piece.pink,
    category7: evening.piece.teal,
    category8: evening.piece.brown
  }
};

/**
 * Additive roles, `--st-semantic-game-*` (GT 2, "New roles"), as `forge` adds its
 * gradients. The app reads them for its scenes and pieces. Among the components
 * of the design system only `Button` does, through the block below.
 */
function gameOf(light: Light) {
  return {
    room: light.room,
    ivory: light.ivory,
    brass: light.brass,
    mark: { fill: signal.markFill, rim: signal.markRim },
    focus: { line: signal.focusLine, halo: signal.focusHalo },
    drop: light.drop.base,
    font: { display: "var(--st-font-display)", label: "var(--st-typography-label-family)" },
    motion: { press: "80ms", spring: "420ms", easing: "cubic-bezier(0.34, 1.5, 0.64, 1)" }
  };
}

type ThemeComponent = ReturnType<typeof createComponent>;

/**
 * Leaves that `createComponent` writes itself, so that no foundation token can
 * reach them. Each one is a line of "What is missing" in the proposal, and goes
 * away the day its token exists.
 */
function withGame(component: ThemeComponent, roles: { border: { strong: string; interactive: string }; surface: { raised: string } }) {
  const { button, control, iconButton, input } = component;
  const line = `1px solid ${roles.border.strong}`;
  return {
    ...component,
    // The main action is brass and round, while `action.primary` stays a plain
    // colour that can also be a text, a line or a tick.
    button: {
      ...button,
      radius: foundation.radius.pill,
      primaryBackground: "linear-gradient(var(--st-semantic-game-brass-light), var(--st-semantic-game-brass-dark))",
      primaryText: "var(--st-semantic-game-brass-text)",
      secondaryText: "var(--st-semantic-game-ivory-text)",
      anatomy: {
        ...button.anatomy,
        shape: { ...button.anatomy.shape, radius: foundation.radius.pill, borderWidth: foundation.borderWidth.thick },
        states: { ...button.anatomy.states, hover: { ...button.anatomy.states?.hover, bg: "linear-gradient(var(--st-semantic-game-brass-light), var(--st-semantic-game-brass-light))" } }
      }
    },
    // The edge of a field reaches 3 to 1; heights follow the fingers.
    control: {
      ...control,
      border: roles.border.strong,
      hoverBorder: roles.border.interactive,
      smHeight: foundation.density.sm.controlHeight,
      mdHeight: foundation.density.md.controlHeight,
      lgHeight: foundation.density.lg.controlHeight,
      anatomy: {
        ...control.anatomy,
        field: { ...control.anatomy.field, borderTop: line, borderRight: line, borderBottom: line, borderLeft: line }
      }
    },
    iconButton: {
      ...iconButton,
      smSize: foundation.density.sm.controlHeight,
      mdSize: foundation.density.md.controlHeight,
      lgSize: foundation.density.lg.controlHeight,
      radius: foundation.radius.pill
    },
    // Read by the app only: no component of the design system reads `input.*`.
    input: { ...input, background: roles.surface.raised }
  };
}

/** The games theme: the day in `tokens`, the evening in `tokensDark`. */
export const gamesTheme: TenantTheme = {
  id: "games",
  label: "Games",
  mode: "light",
  tokens: {
    foundation,
    semantic: { ...semantic, game: gameOf(day) },
    component: withGame(createComponent(semantic, foundation), semantic)
  },
  tokensDark: {
    foundation: foundationDark,
    semantic: { ...semanticDark, game: gameOf(evening) },
    component: withGame(createComponent(semanticDark, foundationDark), semanticDark)
  }
};

export default gamesTheme;
