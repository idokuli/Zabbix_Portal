"use client";
import { useEffect, useState } from "react";

// A per-browser "hide this explanation" flag (localStorage, like other UI preferences).
// Starts hidden so the box never flashes in before the stored choice is read.
export const useDismissible = (key: string) => {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === "1");
    } catch {
      setHidden(false);
    }
  }, [key]);
  const set = (next: boolean) => {
    setHidden(next);
    try {
      localStorage.setItem(key, next ? "1" : "0");
    } catch {
      // not worth failing over
    }
  };
  return { hidden, hide: () => set(true), show: () => set(false) };
};
