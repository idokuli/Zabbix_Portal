"use client";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  WizardChecks,
  WizardDialog,
  WizardField,
  WizardStepHeader,
  WizardSummaryTitle,
} from "@/components/ui/wizard-dialog";
import type { Team } from "../../app/api";
import type { PortalRole } from "../../app/api/portalRoles";
import { PasswordField, TeamSelect } from "./fields";
import { NotificationScopePicker } from "./NotificationScopePicker";
import { RestrictionPicker } from "./RestrictionPicker";
import { RolePicker } from "./RolePicker";
import { RESTRICTION_OPTIONS, ROLE_OPTIONS } from "./shared";

const STEPS = [
  { id: "account", label: "Account" },
  { id: "access", label: "Access" },
];

export const CreateUserWizard = ({
  open,
  onClose,
  newUsername,
  setNewUsername,
  newPassword,
  setNewPassword,
  showCreatePw,
  setShowCreatePw,
  newEmail,
  setNewEmail,
  newRoles,
  setNewRoles,
  newRestrictions,
  setNewRestrictions,
  customRoles,
  teams,
  newTeamId,
  setNewTeamId,
  newNotificationGroups,
  setNewNotificationGroups,
  existingUsernames,
  submitting,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  newUsername: string;
  setNewUsername: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  showCreatePw: boolean;
  setShowCreatePw: (fn: (v: boolean) => boolean) => void;
  newEmail: string;
  setNewEmail: (v: string) => void;
  newRoles: string[];
  setNewRoles: React.Dispatch<React.SetStateAction<string[]>>;
  newRestrictions: string[];
  setNewRestrictions: React.Dispatch<React.SetStateAction<string[]>>;
  teams: Team[];
  newTeamId: number | "";
  setNewTeamId: (id: number | "") => void;
  newNotificationGroups: string[];
  setNewNotificationGroups: React.Dispatch<React.SetStateAction<string[]>>;
  customRoles: PortalRole[];
  /** Usernames that already exist, for the duplicate check (matched case-insensitively). */
  existingUsernames: string[];
  submitting: boolean;
  onCreate: () => void;
}) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const username = newUsername.trim();
  const nameFree = !existingUsernames.some((u) => u.toLowerCase() === username.toLowerCase());
  const accountOk = username !== "" && nameFree && newPassword !== "";
  const rolesOk = newRoles.length > 0;

  const roleLabels = newRoles.map(
    (r) =>
      ROLE_OPTIONS.find((o) => o.value === r)?.label ??
      customRoles.find((c) => c.key === r)?.name ??
      r,
  );
  const restrictionLabels = newRestrictions.map(
    (r) => RESTRICTION_OPTIONS.find((o) => o.value === r)?.label ?? r,
  );
  const teamName = newTeamId === "" ? undefined : teams.find((t) => t.id === newTeamId)?.name;

  return (
    <WizardDialog
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="New user"
      description="Create a portal user in two steps: account details, then roles, restrictions and team."
      steps={STEPS}
      step={step}
      onStepChange={setStep}
      canContinue={step === 0 ? accountOk : rolesOk}
      onSubmit={onCreate}
      submitLabel="Create user"
      submitting={submitting}
      summary={
        <>
          <WizardSummaryTitle
            title={username.toLowerCase() || "New user"}
            detail={newEmail.trim() || undefined}
            dot={accountOk ? "bg-success" : undefined}
          />
          <div className="flex flex-col gap-2.5 text-[0.8125rem] leading-relaxed text-text-muted">
            <p className="m-0">
              {roleLabels.length > 0 ? (
                <>
                  Roles: <b className="font-semibold text-text">{roleLabels.join(", ")}</b>.
                </>
              ) : (
                "No role chosen yet."
              )}
            </p>
            <p className="m-0">
              {restrictionLabels.length > 0 ? (
                <>Cannot write: {restrictionLabels.join(", ")}, even where a role allows it.</>
              ) : (
                "No extra restrictions."
              )}
            </p>
            <p className="m-0">
              {teamName ? (
                <>
                  Joins team <b className="font-semibold text-text">{teamName}</b>.
                </>
              ) : (
                "Not in any team yet."
              )}
            </p>
            <p className="m-0">
              {newNotificationGroups.length > 0
                ? `Notified only about: ${newNotificationGroups.join(", ")}.`
                : "Notified about every host group they can see."}
            </p>
            <p className="m-0">
              Signs in with a local password. The account is also created in Zabbix.
            </p>
          </div>
          <WizardChecks
            checks={[
              { ok: username !== "", label: "Username entered" },
              { ok: username !== "" && nameFree, label: "Username is not taken" },
              { ok: newPassword !== "", label: "Password set" },
              { ok: rolesOk, label: "At least one role" },
            ]}
          />
        </>
      }
    >
      {step === 0 && (
        <>
          <WizardStepHeader
            title="Who is this?"
            hint="The login they will use. Usernames are saved in lowercase."
          />
          <WizardField
            label="Username *"
            htmlFor="wiz-user-name"
            error={username !== "" && !nameFree ? "This username is already taken." : undefined}
          >
            <Input
              id="wiz-user-name"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              autoFocus
            />
          </WizardField>
          <WizardField label="Password *" htmlFor="wiz-user-pw">
            <PasswordField
              id="wiz-user-pw"
              value={newPassword}
              onChange={setNewPassword}
              show={showCreatePw}
              onToggleShow={() => setShowCreatePw((v) => !v)}
            />
          </WizardField>
          <WizardField label="Email" htmlFor="wiz-user-email" hint="Optional.">
            <Input
              id="wiz-user-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </WizardField>
        </>
      )}

      {step === 1 && (
        <>
          <WizardStepHeader
            title="What can they do?"
            hint="Pick one or more roles, optionally remove write access, and choose a team."
          />
          <div>
            <p className="mb-1.5 text-xs font-medium text-text-muted">Roles — select one or more</p>
            <RolePicker selected={newRoles} onChange={setNewRoles} customRoles={customRoles} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-text-muted">
              Restrictions — removes write access even if the role above allows it
            </p>
            <RestrictionPicker selected={newRestrictions} onChange={setNewRestrictions} />
          </div>
          <WizardField label="Team" hint="Optional. A user can join more teams later.">
            <TeamSelect
              value={newTeamId}
              onChange={setNewTeamId}
              teams={teams}
              label="Team (optional)"
              noneLabel="— No team —"
            />
          </WizardField>
          <div>
            <p className="mb-1.5 text-xs font-medium text-text-muted">
              Notifications — host groups this user gets popups, sound and badge alerts for
            </p>
            <NotificationScopePicker
              selected={newNotificationGroups}
              onChange={setNewNotificationGroups}
              teamId={newTeamId}
              teams={teams}
            />
          </div>
        </>
      )}
    </WizardDialog>
  );
};
