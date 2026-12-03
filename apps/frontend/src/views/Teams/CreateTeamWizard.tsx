"use client";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  WizardChecks,
  WizardDialog,
  WizardField,
  WizardStepHeader,
  WizardSummaryTitle,
} from "@/components/ui/wizard-dialog";

const STEPS = [
  { id: "details", label: "Details" },
  { id: "review", label: "Review" },
];

export const CreateTeamWizard = ({
  open,
  onClose,
  teamName,
  setTeamName,
  teamDesc,
  setTeamDesc,
  existingNames,
  submitting,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  teamName: string;
  setTeamName: (v: string) => void;
  teamDesc: string;
  setTeamDesc: (v: string) => void;
  /** Names of teams that already exist, for the duplicate check. */
  existingNames: string[];
  submitting: boolean;
  onCreate: () => void;
}) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const name = teamName.trim();
  const nameFree = !existingNames.some((n) => n.toLowerCase() === name.toLowerCase());
  const nameOk = name !== "" && nameFree;

  return (
    <WizardDialog
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="New team"
      description="Create a team in two steps: its name and description, then a review of what will be created."
      steps={STEPS}
      step={step}
      onStepChange={setStep}
      canContinue={nameOk}
      onSubmit={onCreate}
      submitLabel="Create team"
      submitting={submitting}
      summary={
        <>
          <WizardSummaryTitle title={name || "New team"} dot={nameOk ? "bg-success" : undefined} />
          <div className="flex flex-col gap-2.5 text-[0.8125rem] leading-relaxed text-text-muted">
            {teamDesc.trim() && <p className="m-0">{teamDesc.trim()}</p>}
            <p className="m-0">
              Gets a Zabbix host group named{" "}
              <b className="font-semibold text-text">{name || "…"}</b>, created now or reused if it
              already exists.
            </p>
            <p className="m-0">Starts with no members and no hosts.</p>
          </div>
          <WizardChecks
            checks={[
              { ok: name !== "", label: "Team named" },
              { ok: name !== "" && nameFree, label: "Name is not used by another team" },
            ]}
          />
        </>
      }
    >
      {step === 0 && (
        <>
          <WizardStepHeader
            title="What is this team called?"
            hint="Teams group people and the hosts they are responsible for."
          />
          <WizardField
            label="Team name *"
            htmlFor="wiz-team-name"
            error={name !== "" && !nameFree ? "A team with this name already exists." : undefined}
          >
            <Input
              id="wiz-team-name"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Platform"
              autoFocus
            />
          </WizardField>
          <WizardField label="Description" htmlFor="wiz-team-desc" hint="Optional.">
            <Textarea
              id="wiz-team-desc"
              value={teamDesc}
              onChange={(e) => setTeamDesc(e.target.value)}
              rows={3}
            />
          </WizardField>
        </>
      )}

      {step === 1 && (
        <>
          <WizardStepHeader
            title="Review and create"
            hint="Check the summary on the right. Members, hosts and roles are added from the team's card afterwards."
          />
          <ul className="m-0 flex list-none flex-col divide-y divide-border rounded-[var(--radius-md)] border border-border p-0 text-[0.8125rem]">
            <li className="flex flex-col gap-0.5 px-4 py-3">
              <span className="font-medium text-text">Host group</span>
              <span className="text-xs text-text-faint">
                A Zabbix host group with the same name keeps the team's hosts together.
              </span>
            </li>
            <li className="flex flex-col gap-0.5 px-4 py-3">
              <span className="font-medium text-text">Members and hosts</span>
              <span className="text-xs text-text-faint">
                None yet — use Add Member and Assign Server on the new team's card.
              </span>
            </li>
            <li className="flex flex-col gap-0.5 px-4 py-3">
              <span className="font-medium text-text">Permissions</span>
              <span className="text-xs text-text-faint">
                No extra roles. Roles given to a team apply to its members everywhere.
              </span>
            </li>
          </ul>
        </>
      )}
    </WizardDialog>
  );
};
