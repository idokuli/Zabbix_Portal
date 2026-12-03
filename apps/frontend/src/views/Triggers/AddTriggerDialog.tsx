"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox";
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
import { cn } from "@/lib/utils";
import type { Host } from "../../app/api";
import { explainItemKey, OPERATOR_LABEL } from "../../app/zabbixKeyGlossary";
import { operators, SEVERITY_CONFIG } from "./shared";

type FormHostItem = {
  itemid: string;
  name: string;
  key_: string;
  value_type: string;
  delay: string;
};

const STEPS = [
  { id: "watch", label: "What to watch" },
  { id: "condition", label: "Condition" },
  { id: "details", label: "Details" },
];

const LEADING_NOT_RE = /^not/;

const MATCH_TYPE_LABEL: Record<string, string> = {
  like: "contains",
  notlike: "does not contain",
  regexp: "matches the pattern",
  notregexp: "does not match the pattern",
};

const isTextItem = (i: FormHostItem) => i.value_type === "1" || i.value_type === "4";

export const AddTriggerDialog = ({
  open,
  onClose,
  hosts,
  formHost,
  setFormHost,
  formItemKey,
  setFormItemKey,
  formHostItems,
  formHostItemsLoading,
  formName,
  setFormName,
  formEventName,
  setFormEventName,
  formSeverity,
  setFormSeverity,
  isStringItem,
  formMatchType,
  setFormMatchType,
  formPattern,
  setFormPattern,
  formOperator,
  setFormOperator,
  formThreshold,
  setFormThreshold,
  formComments,
  setFormComments,
  saving,
  onItemSelected,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  hosts: Host[];
  formHost: string;
  setFormHost: (v: string) => void;
  formItemKey: string;
  setFormItemKey: (v: string) => void;
  formHostItems: FormHostItem[];
  formHostItemsLoading: boolean;
  formName: string;
  setFormName: (v: string) => void;
  formEventName: string;
  setFormEventName: (v: string) => void;
  formSeverity: number;
  setFormSeverity: (v: number) => void;
  isStringItem: boolean;
  formMatchType: string;
  setFormMatchType: (v: string) => void;
  formPattern: string;
  setFormPattern: (v: string) => void;
  formOperator: string;
  setFormOperator: (v: string) => void;
  formThreshold: string;
  setFormThreshold: (v: string) => void;
  formComments: string;
  setFormComments: (v: string) => void;
  saving: boolean;
  onItemSelected: (item: FormHostItem) => void;
  onAdd: () => void;
}) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const selectedItem = formHostItems.find((i) => i.key_ === formItemKey);
  const itemLabel = formItemKey ? explainItemKey(formItemKey) : undefined;
  // An item key the glossary doesn't know is quoted as written rather than leaving the sentence out.
  const itemText = formItemKey ? (itemLabel ?? `"${formItemKey}"`) : undefined;
  const plainEnglish = itemText
    ? isStringItem
      ? `Fires when ${itemText} ${MATCH_TYPE_LABEL[formMatchType] ?? formMatchType} "${formPattern || "…"}".`
      : `Fires when ${itemText} ${OPERATOR_LABEL[formOperator] ?? formOperator} ${formThreshold || "…"}.`
    : undefined;
  const expression =
    formHost && formItemKey
      ? isStringItem
        ? `find(/${formHost}/${formItemKey},,"${formMatchType.replace(LEADING_NOT_RE, "") || "like"}","${formPattern || "?"}")${formMatchType.startsWith("not") ? "=0" : "=1"}`
        : `last(/${formHost}/${formItemKey}) ${formOperator} ${formThreshold || "?"}`
      : undefined;
  const severity = SEVERITY_CONFIG.find((s) => s.severity === formSeverity);

  const watchOk = formHost !== "" && formItemKey !== "";
  const conditionOk = isStringItem ? formPattern !== "" : formThreshold !== "";
  const nameOk = formName.trim() !== "";
  const stepOk = [watchOk, conditionOk, nameOk][step];

  return (
    <WizardDialog
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="Add trigger"
      description="Create a trigger in three steps: what to watch, the condition, and its name and details."
      steps={STEPS}
      step={step}
      onStepChange={setStep}
      canContinue={stepOk}
      onSubmit={onAdd}
      submitLabel="Add trigger"
      submitting={saving}
      summary={
        <>
          <WizardSummaryTitle
            title={formName.trim() || "New trigger"}
            detail={expression}
            dotColor={severity?.color}
          />
          <div className="flex flex-col gap-2.5 text-[0.8125rem] leading-relaxed text-text-muted">
            {watchOk ? (
              <p className="m-0">
                Watches{" "}
                <b className="font-semibold text-text">{selectedItem?.name ?? formItemKey}</b> on{" "}
                <b className="font-semibold text-text">{formHost}</b>.
              </p>
            ) : (
              <p className="m-0">Pick a host and an item to watch.</p>
            )}
            {plainEnglish && conditionOk && <p className="m-0">{plainEnglish}</p>}
            {severity && watchOk && (
              <p className="m-0">
                Severity: <b className="font-semibold text-text">{severity.label}</b>.
              </p>
            )}
          </div>
          <WizardChecks
            checks={[
              { ok: watchOk, label: "Host and item chosen" },
              { ok: watchOk && conditionOk, label: "Condition set" },
              { ok: nameOk, label: "Trigger named" },
            ]}
          />
        </>
      }
    >
      {step === 0 && (
        <>
          <WizardStepHeader
            title="What should this trigger watch?"
            hint="Pick the host, then one of its items. The trigger fires based on that item's latest value."
          />
          <WizardField label="Host *">
            <Combobox
              aria-label="Host"
              value={formHost}
              onChange={(v) => {
                setFormHost(v);
              }}
              placeholder="Select a host"
              options={hosts.map((h) => ({ value: h.host, label: h.host }))}
            />
          </WizardField>
          <WizardField
            label="Item *"
            hint={
              formHost && !formHostItemsLoading && formHostItems.length === 0
                ? "This host has no items yet — add one on the Items page first."
                : itemLabel
            }
          >
            <Combobox
              aria-label="Item"
              value={formItemKey}
              onChange={(v) => {
                setFormItemKey(v);
                const item = formHostItems.find((i) => i.key_ === v);
                if (item) onItemSelected(item);
              }}
              loading={formHostItemsLoading}
              disabled={!formHost || formHostItemsLoading}
              placeholder={formHostItemsLoading ? "Loading…" : "Select an item"}
              options={formHostItems.map((i) => ({
                value: i.key_,
                label: `${i.name} (${i.key_})`,
              }))}
            />
            {selectedItem && isTextItem(selectedItem) && (
              <span className="mt-1">
                <Badge variant="neutral">text item — matches a pattern</Badge>
              </span>
            )}
          </WizardField>
        </>
      )}

      {step === 1 && (
        <>
          <WizardStepHeader
            title="When should it fire?"
            hint={
              isStringItem
                ? "This item holds text, so the trigger matches a pattern in its latest value."
                : "Compare the item's latest value with a threshold."
            }
          />
          {isStringItem ? (
            <div className="flex gap-3">
              <div className="w-[190px] shrink-0">
                <WizardField label="Match type">
                  <Select value={formMatchType} onValueChange={setFormMatchType}>
                    <SelectTrigger aria-label="Match type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="like">contains</SelectItem>
                      <SelectItem value="notlike">does not contain</SelectItem>
                      <SelectItem value="regexp">matches regex</SelectItem>
                      <SelectItem value="notregexp">does not match regex</SelectItem>
                    </SelectContent>
                  </Select>
                </WizardField>
              </div>
              <div className="flex-1">
                <WizardField label="Pattern *" htmlFor="wiz-trg-pattern">
                  <Input
                    id="wiz-trg-pattern"
                    value={formPattern}
                    onChange={(e) => setFormPattern(e.target.value)}
                    className="font-mono"
                    autoFocus
                  />
                </WizardField>
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <div className="w-[130px] shrink-0">
                <WizardField label="Operator">
                  <Select value={formOperator} onValueChange={setFormOperator}>
                    <SelectTrigger aria-label="Operator">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {operators.map((op) => (
                        <SelectItem key={op.value} value={op.value}>
                          {op.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </WizardField>
              </div>
              <div className="flex-1">
                <WizardField label="Threshold *" htmlFor="wiz-trg-threshold">
                  <Input
                    id="wiz-trg-threshold"
                    type="number"
                    value={formThreshold}
                    onChange={(e) => setFormThreshold(e.target.value)}
                    className="font-mono"
                    autoFocus
                  />
                </WizardField>
              </div>
            </div>
          )}
          {plainEnglish && (
            <p className="m-0 rounded-[var(--radius-md)] border border-border px-4 py-3 text-[0.8125rem] text-text-muted">
              {plainEnglish}
            </p>
          )}
          <WizardField label="Severity">
            <div className="flex flex-wrap gap-1.5">
              {SEVERITY_CONFIG.map((s) => {
                const active = formSeverity === s.severity;
                return (
                  <button
                    key={s.severity}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFormSeverity(s.severity)}
                    className={cn(
                      "cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors",
                    )}
                    style={{
                      borderColor: s.color,
                      color: active ? "#fff" : s.color,
                      backgroundColor: active ? s.color : "transparent",
                    }}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </WizardField>
        </>
      )}

      {step === 2 && (
        <>
          <WizardStepHeader
            title="Name it"
            hint="How this trigger appears in lists and in the Problems view when it fires."
          />
          <WizardField label="Name *" htmlFor="wiz-trg-name">
            <Input
              id="wiz-trg-name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder={selectedItem ? `${selectedItem.name} on ${formHost}` : undefined}
              autoFocus
            />
          </WizardField>
          <WizardField
            label="Event name"
            htmlFor="wiz-trg-event"
            hint="Optional — shown in the Problems view when this trigger fires."
          >
            <Input
              id="wiz-trg-event"
              value={formEventName}
              onChange={(e) => setFormEventName(e.target.value)}
            />
          </WizardField>
          <WizardField label="Description" htmlFor="wiz-trg-desc">
            <Textarea
              id="wiz-trg-desc"
              value={formComments}
              onChange={(e) => setFormComments(e.target.value)}
              rows={3}
              placeholder="Optional notes about this trigger"
            />
          </WizardField>
        </>
      )}
    </WizardDialog>
  );
};
