"use client";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Team } from "../../app/api";

export const TeamSelect = ({
  value,
  onChange,
  teams,
  label,
  noneLabel,
}: {
  value: number | "";
  onChange: (id: number | "") => void;
  teams: Team[];
  label: string;
  noneLabel: string;
}) => (
  <Select
    value={value === "" ? "__none__" : String(value)}
    onValueChange={(v) => onChange(v === "__none__" ? "" : Number(v))}
  >
    <SelectTrigger>
      <SelectValue placeholder={label} />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="__none__">{noneLabel}</SelectItem>
      {teams.map((t) => (
        <SelectItem key={t.id} value={String(t.id)}>
          {t.name}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

export const PasswordField = ({
  id,
  value,
  onChange,
  show,
  onToggleShow,
  autoFocus,
}: {
  /** Lets a <label htmlFor> name the input. */
  id?: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggleShow: () => void;
  autoFocus?: boolean;
}) => (
  <div className="relative">
    <Input
      id={id}
      type={show ? "text" : "password"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoFocus={autoFocus}
      className="pr-9"
    />
    <button
      type="button"
      aria-label="Toggle password visibility"
      tabIndex={-1}
      onClick={onToggleShow}
      className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-text-faint hover:text-text-muted"
    >
      {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
    </button>
  </div>
);
