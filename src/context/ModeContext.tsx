import React, { createContext, useContext, useState } from "react";
import { DataMode } from "../types/api";

interface ModeContextValue {
  mode: DataMode;
  isDemo: boolean;
  setMode: (mode: DataMode) => void;
  toggleMode: () => void;
}

const ModeContext = createContext<ModeContextValue | undefined>(undefined);

export const ModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<DataMode>(() => {
    try {
      const saved = typeof window !== "undefined" ? window.sessionStorage?.getItem("medivance_mode") : null;
      return saved === "demo" ? "demo" : "live";
    } catch {
      return "live";
    }
  });

  const persist = (next: DataMode) => {
    try {
      if (typeof window !== "undefined" && window.sessionStorage?.setItem) {
        window.sessionStorage.setItem("medivance_mode", next);
      }
    } catch {
      // ignore storage errors
    }
  };

  const setMode = (next: DataMode) => {
    persist(next);
    setModeState(next);
  };
  const toggleMode = () =>
    setModeState((prev) => {
      const next = prev === "live" ? "demo" : "live";
      persist(next);
      return next;
    });

  return (
    <ModeContext.Provider value={{ mode, isDemo: mode === "demo", setMode, toggleMode }}>
      {children}
    </ModeContext.Provider>
  );
};

export function useDataMode(): ModeContextValue {
  const ctx = useContext(ModeContext);
  if (!ctx) throw new Error("useDataMode must be used inside ModeProvider");
  return ctx;
}
