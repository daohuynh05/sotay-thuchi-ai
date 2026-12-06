"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ColorSchemePreference, ThemePaletteId } from "@/lib/types";
import { updateSettings } from "@/lib/db";

interface ThemeContextValue {
  colorScheme: ColorSchemePreference;
  palette: ThemePaletteId;
  setColorScheme: (scheme: ColorSchemePreference) => void;
  setPalette: (palette: ThemePaletteId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  colorScheme: "system",
  palette: "emerald",
  setColorScheme: () => {},
  setPalette: () => {},
});

function applyDomTheme(scheme: ColorSchemePreference, palette: ThemePaletteId) {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const metaValue = scheme === "system" ? "light dark" : scheme;
  if (meta) {
    meta.setAttribute("content", metaValue);
  }
  const root = document.documentElement;
  if (scheme === "system") {
    delete root.dataset.scheme;
  } else {
    root.dataset.scheme = scheme;
  }
  root.dataset.palette = palette;
}

export function ThemeProvider({
  initialScheme = "system",
  initialPalette = "emerald",
  children,
}: {
  initialScheme?: ColorSchemePreference;
  initialPalette?: ThemePaletteId;
  children: React.ReactNode;
}) {
  const [colorScheme, setSchemeState] = useState<ColorSchemePreference>(initialScheme);
  const [palette, setPaletteState] = useState<ThemePaletteId>(initialPalette);

  useEffect(() => {
    try {
      const savedScheme = localStorage.getItem("color-scheme");
      const savedPalette = localStorage.getItem("color-palette") as ThemePaletteId | null;
      const nextScheme: ColorSchemePreference =
        savedScheme === "light" || savedScheme === "dark" ? savedScheme : initialScheme;
      const nextPalette: ThemePaletteId = savedPalette || initialPalette;
      setSchemeState(nextScheme);
      setPaletteState(nextPalette);
      applyDomTheme(nextScheme, nextPalette);
    } catch {
      applyDomTheme(initialScheme, initialPalette);
    }
  }, [initialScheme, initialPalette]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme" || e.key === "color-palette") {
        const s = localStorage.getItem("color-scheme");
        const p = (localStorage.getItem("color-palette") as ThemePaletteId) || "emerald";
        const resolvedScheme: ColorSchemePreference =
          s === "light" || s === "dark" ? s : "system";
        setSchemeState(resolvedScheme);
        setPaletteState(p);
        applyDomTheme(resolvedScheme, p);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setColorScheme = useCallback(
    (next: ColorSchemePreference) => {
      setSchemeState(next);
      applyDomTheme(next, palette);
      try {
        if (next === "system") localStorage.removeItem("color-scheme");
        else localStorage.setItem("color-scheme", next);
      } catch {
        // ignore storage errors
      }
      void updateSettings({ colorScheme: next });
    },
    [palette]
  );

  const setPalette = useCallback(
    (next: ThemePaletteId) => {
      setPaletteState(next);
      applyDomTheme(colorScheme, next);
      try {
        localStorage.setItem("color-palette", next);
      } catch {
        // ignore storage errors
      }
      void updateSettings({ palette: next });
    },
    [colorScheme]
  );

  return (
    <ThemeContext.Provider value={{ colorScheme, palette, setColorScheme, setPalette }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
