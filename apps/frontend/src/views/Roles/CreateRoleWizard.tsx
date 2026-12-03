"use client";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  WizardChecks,
  WizardDialog,
  WizardField,
  WizardStepHeader,
  WizardSummaryTitle,
} from "@/components/ui/wizard-dialog";
import type { PermissionDef, PortalRole } from "../../app/api/portalRoles";
import { groupPermissions, PermissionList } from "./PermissionList";

const STEPS = [
  { id: "basics", label: "Basics" },
  { id: "permissions", label: "Permissions" },
];

const NON_SLUG_RE = /[^a-z0-9]+/g;
const EDGE_UNDERSCORE_RE = /^_+|_+$/g;

// Mirrors the backend's slugify_role_name: a role is identified by this slug, so two names that
// slug the same ("Junior-operator" and "Junior operator") collide even though they look different.
const slugOf = (name: string) =>
  name.trim().toLowerCase().replace(NON_SLUG_RE, "_").replace(EDGE_UNDERSCORE_RE, "").slice(0, 50);

// "Start from" copies another role's permissions into the new one — only the ones you hold.
const CopyFrom = ({
  roles,
  mine,
  onCopy,
}: {
  roles: PortalRole[];
  mine: Set<string>;
  onCopy: (permissions: Set<string>) => void;
}) => (
  <WizardField
    label="Start from"
    hint="Optional. Copies another role's switches into this one; permissions you don't hold yourself stay off."
  >
    <Select
      value="__none__"
      onValueChange={(key) => {
        const source = roles.find((r) => r.key === key);
        if (source) onCopy(new Set(source.permissions.filter((p) => mine.has(p))));
      }}
    >
      <SelectTrigger aria-label="Copy permissions from a role">
        <SelectValue placeholder="Copy permissions from a role…" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none__" disabled>
          Copy permissions from a role…
        </SelectItem>
        {roles.map((r) => (
          <SelectItem key={r.key} value={r.key}>
            {r.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </WizardField>
);

export const CreateRoleWizard = ({
  open,
  onClose,
  catalog,
  roles,
  mine,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  catalog: PermissionDef[];
  roles: PortalRole[];
  /** Permissions the signed-in user holds; only these can be switched on. */
  mine: Set<string>;
  /** Creates the role; resolves true on success so the dialog can close, false to stay open. */
  onCreate: (body: {
    name: string;
    description: string;
    permissions: string[];
  }) => Promise<boolean>;
}) => {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(0);
      setName("");
      setDescription("");
      setPermissions(new Set());
    }
  }, [open]);

  const trimmed = name.trim();
  const slug = slugOf(trimmed);
  const slugOk = slug.length >= 2;
  const nameFree = !roles.some((r) => r.key === slug);
  const nameOk = trimmed !== "" && slugOk && nameFree;

  const nameError = (() => {
    if (trimmed === "") return undefined;
    if (!slugOk) return "Use letters or numbers in the role name.";
    if (!nameFree) return "A role with that name already exists.";
    return undefined;
  })();

  const submit = async () => {
    setSaving(true);
    try {
      const ok = await onCreate({
        name: trimmed,
        description: description.trim(),
        permissions: [...permissions],
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  const groupCounts = groupPermissions(catalog)
    .map((g) => ({ name: g.name, on: g.items.filter((p) => permissions.has(p.key)).length }))
    .filter((g) => g.on > 0);

  return (
    <WizardDialog
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="New role"
      description="Create a custom role in two steps: its name, then the permissions it grants."
      steps={STEPS}
      step={step}
      onStepChange={setStep}
      canContinue={nameOk}
      onSubmit={() => void submit()}
      submitLabel="Create role"
      submitting={saving}
      summary={
        <>
          <WizardSummaryTitle
            title={trimmed || "New role"}
            detail={`${permissions.size} of ${catalog.length} permissions on`}
            dot={nameOk ? "bg-success" : undefined}
          />
          <div className="flex flex-col gap-2.5 text-[0.8125rem] leading-relaxed text-text-muted">
            {description.trim() && <p className="m-0">{description.trim()}</p>}
            {groupCounts.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {groupCounts.map((g) => (
                  <li key={g.name} className="flex justify-between gap-3">
                    <span>{g.name}</span>
                    <span className="text-text">{g.on}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0">No permissions yet — this role could only read.</p>
            )}
            <p className="m-0">Not given to anyone yet. Assign it from Portal users or a team.</p>
          </div>
          <WizardChecks
            checks={[
              { ok: trimmed !== "" && slugOk, label: "Role named" },
              { ok: nameOk, label: "Name is not used by another role" },
              { ok: permissions.size > 0, label: "At least one permission" },
            ]}
          />
        </>
      }
    >
      {step === 0 && (
        <>
          <WizardStepHeader
            title="What is this role for?"
            hint="A role is a named set of permissions you can give to people or whole teams."
          />
          <WizardField label="Name *" htmlFor="wiz-role-name" error={nameError}>
            <Input
              id="wiz-role-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="Junior operator"
              autoFocus
            />
          </WizardField>
          <WizardField label="Description" htmlFor="wiz-role-desc" hint="Optional.">
            <Textarea
              id="wiz-role-desc"
              rows={3}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this role is for"
            />
          </WizardField>
          <CopyFrom roles={roles} mine={mine} onCopy={setPermissions} />
        </>
      )}

      {step === 1 && (
        <>
          <WizardStepHeader
            title="What can this role do?"
            hint="Switch on only what is needed. You can only give permissions you hold yourself."
          />
          <PermissionList
            catalog={catalog}
            selected={permissions}
            editable
            mine={mine}
            onChange={setPermissions}
          />
        </>
      )}
    </WizardDialog>
  );
};
