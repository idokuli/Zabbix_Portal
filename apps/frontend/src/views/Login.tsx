"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { api } from "../app/api";
import { useAuth } from "../app/context/AuthContext";

// Visible build marker — bump when the UI changes so "which build am I
// looking at" is answerable at a glance from the login screen.
const UI_BUILD = "UI NOC-2026.09.27";

type Toast = { message: string; severity: "success" | "error" } | null;

export const Login = () => {
  const { t } = useTranslation();
  const { login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<"local" | "ldap" | false>(false);
  const [ldapEnabled, setLdapEnabled] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    api
      .ldapStatus()
      .then((r) => setLdapEnabled(r.enabled))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.severity === "success" ? 1200 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const doLogin = async (method: "local" | "ldap") => {
    if (!(username && password)) {
      setToast({ message: "Enter your username and password.", severity: "error" });
      return;
    }
    setLoading(method);
    try {
      await login(username, password);
      setToast({ message: "Login successful! Redirecting…", severity: "success" });
      setTimeout(() => router.push("/"), 1200);
    } catch (err) {
      setPassword("");
      setShowPassword(false);
      setToast({
        message: (err as Error).message || "Invalid username or password.",
        severity: "error",
      });
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await doLogin("local");
  };

  // Never disabled for empty fields: a disabled default button blocks Enter-to-submit
  // (e.g. after browser autofill) and left the button nearly invisible.
  const canSubmit = !loading;

  // Enter only submits natively while an input inside the form has focus. After autofill,
  // or a click on the card background, focus is on <body> and Enter did nothing — so
  // handle it page-wide. Inputs/buttons keep their native behavior.
  const submitRef = useRef(() => {});
  submitRef.current = () => {
    if (canSubmit) {
      void doLogin("local");
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "Enter" || e.defaultPrevented || el?.closest("input, button, a, select")) {
        return;
      }
      e.preventDefault();
      submitRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-screen bg-app text-text">
      {/* Brand panel — constant dark slate, matches the app shell's rail surface */}
      <div className="hidden flex-none basis-[44%] flex-col justify-between border-r border-white/10 bg-[#0b1120] p-12 md:flex">
        <div className="flex items-center gap-3">
          {/* biome-ignore lint/performance/noImgElement: static local asset */}
          <img src="/Overwatch_sign.png" alt="Overwatch" className="size-[34px] object-contain" />
          <span className="text-[0.9375rem] font-bold uppercase tracking-[0.14em] text-white">
            Overwatch
          </span>
        </div>

        <div>
          <h1 className="max-w-[18ch] text-balance text-[1.75rem] font-bold leading-[1.25] tracking-tight text-white">
            Zabbix operations, on one board.
          </h1>
          <p className="mt-3 max-w-[44ch] text-[0.8125rem] text-slate-400">
            Hosts, problems, SLAs, and alerting for your monitoring estate — with team-scoped access
            control.
          </p>
        </div>

        <p className="font-mono text-[0.6875rem] text-slate-500">{UI_BUILD} · internal use only</p>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center px-4">
        <div className="w-full max-w-[380px]">
          {/* Compact brand for mobile (brand panel hidden) */}
          <div className="mb-6 flex flex-col items-center md:hidden">
            {/* biome-ignore lint/performance/noImgElement: static local asset */}
            <img
              src="/Overwatch_sign.png"
              alt="Overwatch"
              className="mb-3 size-12 object-contain"
            />
            <span className="text-xl font-bold">Overwatch</span>
          </div>

          <p className="mb-4 hidden text-[0.8125rem] font-bold text-text-muted md:block">
            {t("auth.monitoringPortal")}
          </p>

          <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="username">{t("auth.username")}</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                  autoComplete="username"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="off"
                    className="pr-9"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-text-faint hover:text-text-muted"
                  >
                    {showPassword ? (
                      <EyeOff className="size-[18px]" />
                    ) : (
                      <Eye className="size-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              <Button type="submit" disabled={!canSubmit} className="mt-1 h-10 normal-case">
                {loading === "local" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  t("auth.signIn")
                )}
              </Button>

              {ldapEnabled && (
                <>
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-[0.7rem] text-text-faint">or</span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canSubmit}
                    onClick={() => doLogin("ldap")}
                    className="h-10 normal-case"
                  >
                    {loading === "ldap" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      `${t("auth.signIn")} — LDAP`
                    )}
                  </Button>
                </>
              )}
            </form>
          </div>

          <p className="mt-6 text-center font-mono text-[0.6875rem] text-text-faint">
            {UI_BUILD} · internal use only
          </p>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={cn(
            "fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[var(--radius-sm)] px-4 py-2.5 text-sm font-medium text-white shadow-xl",
            toast.severity === "success" ? "bg-success" : "bg-danger",
          )}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
