import type { ActionDetail, ActionStep } from "../../app/api/actions";
import { SEVERITIES } from "../../app/severity";

export type ActionLookups = {
  users: Map<string, string>;
  groups: Map<string, string>;
  mediaTypes: Map<string, string>;
  hostGroups: Map<string, string>;
  hosts: Map<string, string>;
};

export const EMPTY_LOOKUPS: ActionLookups = {
  users: new Map(),
  groups: new Map(),
  mediaTypes: new Map(),
  hostGroups: new Map(),
  hosts: new Map(),
};

const nameOf = (m: Map<string, string>, id: string) => m.get(id) ?? `#${id}`;
const sevLabel = (v: string) => SEVERITIES[Number(v)]?.label ?? v;

const severityPhrase = (operator: number, value: string): string => {
  if (operator === 5) {
    return `of severity ${sevLabel(value)} or worse`;
  }
  if (operator === 6) {
    return `of severity ${sevLabel(value)} or lower`;
  }
  return `of severity exactly ${sevLabel(value)}`;
};

const recipients = (s: Pick<ActionStep, "user_ids" | "group_ids">, l: ActionLookups): string => {
  const names = [
    ...s.user_ids.map((id) => nameOf(l.users, id)),
    ...s.group_ids.map((id) => `${nameOf(l.groups, id)} (group)`),
  ];
  return names.length > 0 ? names.join(", ") : "nobody";
};

const channel = (mediatypeid: string, l: ActionLookups): string =>
  mediatypeid === "0" ? "any channel they have" : nameOf(l.mediaTypes, mediatypeid);

const whenClause = (d: ActionDetail, l: ActionLookups): string => {
  const sev = d.conditions.find((c) => c.type === "severity");
  const groups = d.conditions.filter((c) => c.type === "hostgroup");
  const hosts = d.conditions.filter((c) => c.type === "host");
  const where = [
    groups.length > 0
      ? `on hosts in ${groups.map((c) => nameOf(l.hostGroups, c.value)).join(" or ")}`
      : "",
    hosts.length > 0 ? `on ${hosts.map((c) => nameOf(l.hosts, c.value)).join(" or ")}` : "",
  ].filter(Boolean);
  const kind = sev ? `a problem ${severityPhrase(sev.operator, sev.value)}` : "any problem";
  return ["When", kind, "occurs", ...where].join(" ");
};

// One sentence describing what an action does, built from the structured detail the backend returns.
export const summarizeAction = (d: ActionDetail, escPeriod: string, l: ActionLookups): string => {
  const when = whenClause(d, l);
  if (!d.simple) {
    return `${when}. It also uses ${d.reasons.join(", ")}, so it is shown read-only here — edit it in Zabbix.`;
  }
  if (d.steps.length === 0) {
    return `${when}, nothing happens — nobody is set to be notified.`;
  }
  const [first, ...later] = d.steps;
  let text = `${when}, notify ${recipients(first as ActionStep, l)} via ${channel((first as ActionStep).mediatypeid, l)}`;
  for (const s of later) {
    text += `; if it's still unresolved after ${escPeriod}, also notify ${recipients(s, l)} via ${channel(s.mediatypeid, l)}`;
  }
  return `${text}. ${d.recovery_message ? "Sends a message when it recovers." : "No recovery message."}`;
};

// Whether the form-based builder can edit this action without losing any part of it.
export const uiEditable = (d: ActionDetail): { ok: boolean; why: string } => {
  if (!d.simple) {
    return { ok: false, why: d.reasons.join(", ") };
  }
  const sevs = d.conditions.filter((c) => c.type === "severity");
  if (sevs.length > 1 || sevs.some((c) => ![0, 5, 6].includes(c.operator))) {
    return { ok: false, why: "more than one severity condition, or an unusual one" };
  }
  if (d.conditions.some((c) => c.type !== "severity" && c.operator !== 0)) {
    return { ok: false, why: "a 'not in' condition" };
  }
  if (d.steps.length > 2 || d.steps.some((s, i) => s.step_from !== i + 1 || s.step_to !== i + 1)) {
    return { ok: false, why: "escalation steps that aren't a simple first and second step" };
  }
  return { ok: true, why: "" };
};
