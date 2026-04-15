export interface ThemePreset {
  name: string;
  label: string;
  hex: string;
  rgb: string;
}

export const THEME_PRESETS: Record<string, ThemePreset> = {
  default: {
    name: "default",
    label: "Classic Black",
    hex: "#000000",
    rgb: "0 0 0",
  },
  rose: {
    name: "rose",
    label: "Rose Red",
    hex: "#E11D48",
    rgb: "225 29 72",
  },
  orange: {
    name: "orange",
    label: "Warm Orange",
    hex: "#EA580C",
    rgb: "234 88 12",
  },
  amber: {
    name: "amber",
    label: "Golden Amber",
    hex: "#D97706",
    rgb: "217 119 6",
  },
  emerald: {
    name: "emerald",
    label: "Fresh Green",
    hex: "#059669",
    rgb: "5 150 105",
  },
  teal: {
    name: "teal",
    label: "Teal",
    hex: "#0D9488",
    rgb: "13 148 136",
  },
  blue: {
    name: "blue",
    label: "Classic Blue",
    hex: "#2563EB",
    rgb: "37 99 235",
  },
  indigo: {
    name: "indigo",
    label: "Indigo",
    hex: "#4F46E5",
    rgb: "79 70 229",
  },
  purple: {
    name: "purple",
    label: "Purple",
    hex: "#7C3AED",
    rgb: "124 58 237",
  },
  pink: {
    name: "pink",
    label: "Pink",
    hex: "#DB2777",
    rgb: "219 39 119",
  },
};

export const getThemePreset = (presetName?: string): ThemePreset => {
  return THEME_PRESETS[presetName || "default"] || THEME_PRESETS.default;
};

export const getThemeCSS = (presetName?: string): Record<string, string> => {
  const preset = getThemePreset(presetName);
  return { "--color-accent": preset.rgb };
};
