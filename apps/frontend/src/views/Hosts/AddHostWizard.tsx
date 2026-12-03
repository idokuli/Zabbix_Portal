"use client";
import { useEffect, useState } from "react";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  WizardChecks,
  WizardDialog,
  WizardField,
  WizardStepHeader,
  WizardSummaryTitle,
} from "@/components/ui/wizard-dialog";

const STEPS = [
  { id: "basics", label: "Basics" },
  { id: "monitoring", label: "Monitoring" },
  { id: "review", label: "Review" },
];

// Zabbix technical host names: letters, digits, spaces, dots, dashes, underscores.
const HOSTNAME_RE = /^[A-Za-z0-9._ -]+$/;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const AddHostWizard = ({
  open,
  onOpenChange,
  hostname,
  setHostname,
  ip,
  setIp,
  template,
  setTemplate,
  templates,
  proxyid,
  setProxyid,
  proxies,
  groupIds,
  setGroupIds,
  hostGroups,
  applyTeamTag,
  setApplyTeamTag,
  existingNames,
  submitting,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hostname: string;
  setHostname: (v: string) => void;
  ip: string;
  setIp: (v: string) => void;
  template: string;
  setTemplate: (v: string) => void;
  templates: Array<{ templateid: string; name: string }>;
  proxyid: string;
  setProxyid: (v: string) => void;
  proxies: Array<{ proxyid: string; name: string }>;
  groupIds: string[];
  setGroupIds: (v: string[]) => void;
  hostGroups: Array<{ groupid: string; name: string }>;
  applyTeamTag: boolean;
  setApplyTeamTag: (v: boolean) => void;
  /** Technical names of hosts that already exist, for the duplicate check. */
  existingNames: string[];
  submitting: boolean;
  onCreate: () => void;
}) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const name = hostname.trim();
  const nameFormatOk = name !== "" && HOSTNAME_RE.test(name);
  const nameFree = !existingNames.some((n) => n.toLowerCase() === name.toLowerCase());
  const basicsOk = nameFormatOk && nameFree && ip.trim() !== "";
  const proxyName = proxies.find((p) => p.proxyid === proxyid)?.name;
  const groupNames = groupIds
    .map((id) => hostGroups.find((g) => g.groupid === id)?.name)
    .filter((n): n is string => Boolean(n));

  const nameError = (() => {
    if (name === "") return undefined;
    if (!nameFormatOk) return "Use letters, numbers, spaces, dots, dashes and underscores only.";
    if (!nameFree) return "A host with this name already exists.";
    return undefined;
  })();

  return (
    <WizardDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create host"
      description="Add a server to monitoring in three steps: basics, monitoring, review."
      steps={STEPS}
      step={step}
      onStepChange={setStep}
      canContinue={step === 0 ? basicsOk : true}
      onSubmit={onCreate}
      submitLabel="Create host"
      submitting={submitting}
      summary={
        <>
          <WizardSummaryTitle
            title={name || "New host"}
            detail={ip.trim() ? `${ip.trim()} · agent` : undefined}
            dot={basicsOk ? "bg-success" : undefined}
          />
          <div className="flex flex-col gap-2.5 text-[0.8125rem] leading-relaxed text-text-muted">
            <p className="m-0">
              {groupNames.length > 0 ? (
                <>
                  Added to{" "}
                  <b className="font-semibold text-text">{plural(groupNames.length, "group")}</b>:{" "}
                  {groupNames.join(", ")}.
                </>
              ) : (
                "Not added to any host group yet."
              )}
            </p>
            <p className="m-0">
              {template.trim() ? (
                <>
                  Linked to template <b className="font-semibold text-text">{template.trim()}</b>.
                </>
              ) : (
                "No template linked — it starts with no items or triggers."
              )}
            </p>
            <p className="m-0">
              {proxyName ? (
                <>
                  Monitored through proxy <b className="font-semibold text-text">{proxyName}</b>.
                </>
              ) : (
                "Monitored directly, no proxy."
              )}
            </p>
            {applyTeamTag && <p className="m-0">Tagged with your team.</p>}
          </div>
          <WizardChecks
            checks={[
              { ok: nameFormatOk, label: "Name is valid" },
              { ok: nameFormatOk && nameFree, label: "Name is not used by another host" },
              { ok: ip.trim() !== "", label: "Address entered" },
            ]}
          />
        </>
      }
    >
      {step === 0 && (
        <>
          <WizardStepHeader
            title="Which server is this?"
            hint="The name agents report with, and where the monitoring server reaches it."
          />
          <WizardField
            label="Host name *"
            htmlFor="wiz-host-name"
            hint="Technical name — must match the name configured on the agent."
            error={nameError}
          >
            <Input
              id="wiz-host-name"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder="web-03"
              autoFocus
            />
          </WizardField>
          <WizardField label="IP address *" htmlFor="wiz-host-ip">
            <Input
              id="wiz-host-ip"
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="10.20.4.31"
              className="font-mono"
            />
          </WizardField>
        </>
      )}

      {step === 1 && (
        <>
          <WizardStepHeader
            title="What should be monitored?"
            hint="Pick groups, a template and optionally a proxy. Templates bring ready-made items and triggers."
          />
          {hostGroups.length > 0 && (
            <WizardField label="Host groups">
              <MultiSelect
                value={groupIds}
                onChange={setGroupIds}
                options={hostGroups.map((g) => ({ value: g.groupid, label: g.name }))}
              />
            </WizardField>
          )}
          <WizardField
            label="Template"
            hint={
              templates.length === 0
                ? "No templates available — leave empty to add one later."
                : `${plural(templates.length, "template")} available.`
            }
          >
            <Combobox
              aria-label="Template"
              value={template}
              onChange={setTemplate}
              placeholder="No template"
              options={templates.map((t) => ({ value: t.name, label: t.name }))}
            />
          </WizardField>
          {proxies.length > 0 && (
            <WizardField label="Proxy (optional)">
              <Select
                value={proxyid || "__none__"}
                onValueChange={(v) => setProxyid(v === "__none__" ? "" : v)}
              >
                <SelectTrigger aria-label="Proxy">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No proxy — direct monitoring</SelectItem>
                  {proxies.map((p) => (
                    <SelectItem key={p.proxyid} value={p.proxyid}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </WizardField>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <WizardStepHeader
            title="Review and create"
            hint="Check the summary on the right. Everything can be edited after the host exists."
          />
          <div className="flex items-center justify-between gap-4 rounded-[var(--radius-md)] border border-border px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <label
                htmlFor="wiz-host-team-tag"
                className="cursor-pointer text-[0.8125rem] font-medium text-text"
              >
                Tag with my team
              </label>
              <span className="text-xs text-text-faint">
                Makes the host visible to your team members.
              </span>
            </div>
            <Switch
              id="wiz-host-team-tag"
              checked={applyTeamTag}
              onCheckedChange={setApplyTeamTag}
            />
          </div>
        </>
      )}
    </WizardDialog>
  );
};
