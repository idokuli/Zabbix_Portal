// Plain-English explanations for Zabbix item keys and trigger expressions —
// parsed from the key/expression syntax itself (function + bracketed params),
// not a per-item hand-written lookup, so it covers any item using a known
// Zabbix key pattern rather than just the ones in this app's seed data.
// Unknown keys/expressions return undefined and the caller shows nothing —
// never fabricate a guess for a pattern we don't actually recognize.

const splitParams = (raw: string): string[] => {
  const match = raw.match(/\[(.*)\]$/);
  if (!match) {
    return [];
  }
  return match[1].split(",").map((p) => p.trim());
};

const baseKey = (key: string): string => key.replace(/\[.*\]$/, "");

const FS_MODE_LABEL: Record<string, string> = {
  free: "Free space",
  used: "Used space",
  total: "Total size",
  pfree: "Percentage of free space",
  pused: "Percentage of used space",
};

const MEM_MODE_LABEL: Record<string, string> = {
  free: "Amount of free memory",
  used: "Amount of used memory",
  total: "Total amount of memory",
  available: "Amount of available memory",
  pused: "Percentage of used memory",
  pavailable: "Percentage of available memory",
};

const SWAP_MODE_LABEL: Record<string, string> = {
  free: "Free swap space",
  used: "Used swap space",
  total: "Total swap size",
  pfree: "Percentage of free swap space",
  pused: "Percentage of used swap space",
};

const INODE_MODE_LABEL: Record<string, string> = {
  free: "Free inodes",
  used: "Used inodes",
  total: "Total number of inodes",
  pfree: "Percentage of free inodes",
  pused: "Percentage of used inodes",
};

const CPU_MODE_LABEL: Record<string, string> = {
  avg1: "1-minute average CPU load",
  avg5: "5-minute average CPU load",
  avg15: "15-minute average CPU load",
};

export const explainItemKey = (key: string): string | undefined => {
  const key_ = baseKey(key);
  const params = splitParams(key);

  switch (key_) {
    case "system.cpu.load":
      return params[1] ? (CPU_MODE_LABEL[params[1]] ?? "CPU load average") : "CPU load average";
    case "agent.ping":
      return "Whether the Zabbix agent on this host is alive and responding";
    case "vm.memory.size": {
      const label = params[0] ? (MEM_MODE_LABEL[params[0]] ?? "Memory size") : "Total memory size";
      return label;
    }
    case "vfs.fs.size": {
      const path = params[0] || "the filesystem";
      const label = params[1] ? (FS_MODE_LABEL[params[1]] ?? "Disk space") : "Disk space";
      return `${label} on ${path}`;
    }
    case "net.if.in":
      return params[0]
        ? `Incoming network traffic on interface ${params[0]}`
        : "Incoming network traffic";
    case "net.if.out":
      return params[0]
        ? `Outgoing network traffic on interface ${params[0]}`
        : "Outgoing network traffic";
    case "system.uptime":
      return "How long the system has been running since its last reboot";
    case "proc.num":
      return params[0]
        ? `Number of running "${params[0]}" processes`
        : "Number of running processes";
    case "net.tcp.service":
      return params[0]
        ? `Whether the ${params[0].toUpperCase()} service is responding`
        : "Whether a network service is responding";
    case "net.tcp.port":
      return params[1]
        ? `Whether TCP port ${params[1]} is open and accepting connections`
        : "Whether a TCP port is open";
    case "web.test.time":
      return params[0]
        ? `Response time for the "${params[0]}" web scenario`
        : "Web scenario response time";
    case "system.hostname":
      return "The host's configured hostname";
    case "vfs.file.exists":
      return params[0] ? `Whether the file ${params[0]} exists` : "Whether a file exists";
    case "kernel.maxfiles":
      return "Maximum number of file descriptors supported by the OS";
    case "system.cpu.util":
      // system.cpu.util[<cpu>,<type>,<mode>] — the type is the 2nd parameter.
      return params[1] ? `CPU ${params[1]} utilization` : "CPU utilization";
    case "system.cpu.num":
      return "Number of CPUs";
    case "system.swap.size":
      // system.swap.size[<device>,<type>] — the type is the 2nd parameter.
      return params[1] ? (SWAP_MODE_LABEL[params[1]] ?? "Swap space") : "Free swap space";
    case "vfs.fs.inode": {
      const path = params[0] || "the filesystem";
      const label = params[1] ? (INODE_MODE_LABEL[params[1]] ?? "Inodes") : "Number of inodes";
      return `${label} on ${path}`;
    }
    case "net.if.total":
      return params[0]
        ? `Total (incoming and outgoing) network traffic on interface ${params[0]}`
        : "Total (incoming and outgoing) network traffic";
    case "system.users.num":
      return "Number of users logged in";
    case "vm.memory.utilization":
      return "Percentage of memory in use";
    default:
      return undefined;
  }
};

// Zabbix's own comparison operators, spelled out.
export const OPERATOR_LABEL: Record<string, string> = {
  ">": "is greater than",
  "<": "is less than",
  ">=": "is at least",
  "<=": "is at most",
  "=": "equals",
  "<>": "is not equal to",
  "!=": "is not equal to",
};

// ── Expression scanning ────────────────────────────────────────────────────
// A trigger expression is not regular: item keys carry bracketed parameters that
// themselves contain commas, slashes and quotes (`vfs.fs.size[/var,pfree]`), and
// conditions are joined with `and` / `or`. So expressions are scanned character by
// character, tracking quotes and brackets, instead of being matched with one pattern.

type Scan = { quote: boolean; bracket: number; paren: number };

// Advances the scan state over `text[i]`; returns the index to continue from (it skips an
// escaped character inside quotes).
const step = (text: string, i: number, st: Scan): number => {
  const c = text[i];
  if (st.quote) {
    if (c === "\\") {
      return i + 1;
    }
    if (c === '"') {
      st.quote = false;
    }
    return i;
  }
  if (c === '"') {
    st.quote = true;
  } else if (c === "[") {
    st.bracket += 1;
  } else if (c === "]") {
    st.bracket = Math.max(0, st.bracket - 1);
  }
  return i;
};

// True when `text[i]` sits at the top level: not in quotes or brackets.
const atTop = (st: Scan) => !st.quote && st.bracket === 0;

// Index of the `)` that closes an already-open `(`, scanning from `from`; -1 if unbalanced.
const closingParen = (text: string, from: number): number => {
  const st: Scan = { quote: false, bracket: 0, paren: 0 };
  for (let i = from; i < text.length; i++) {
    i = step(text, i, st);
    const c = text[i];
    if (!atTop(st)) {
      continue;
    }
    if (c === "(") {
      st.paren += 1;
    } else if (c === ")") {
      if (st.paren === 0) {
        return i;
      }
      st.paren -= 1;
    }
  }
  return -1;
};

// Index of the `}` that closes an already-open classic `{host:key.func()}`; -1 if none.
const closingBrace = (text: string, from: number): number => {
  const st: Scan = { quote: false, bracket: 0, paren: 0 };
  for (let i = from; i < text.length; i++) {
    i = step(text, i, st);
    if (atTop(st) && text[i] === "}") {
      return i;
    }
  }
  return -1;
};

// Splits a function's argument list at its top-level commas: `a[b,c],5m` -> [`a[b,c]`, `5m`].
const splitArgs = (text: string): string[] => {
  const st: Scan = { quote: false, bracket: 0, paren: 0 };
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    i = step(text, i, st);
    const c = text[i];
    if (!atTop(st)) {
      continue;
    }
    if (c === "(") {
      st.paren += 1;
    } else if (c === ")") {
      st.paren -= 1;
    } else if (c === "," && st.paren === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out;
};

// Splits `A and B or C` at the top-level `and` / `or`; parenthesised groups stay whole.
const splitLogical = (expr: string): { terms: string[]; joiners: string[] } => {
  const st: Scan = { quote: false, bracket: 0, paren: 0 };
  const terms: string[] = [];
  const joiners: string[] = [];
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    i = step(expr, i, st);
    const c = expr[i];
    if (!atTop(st)) {
      continue;
    }
    if (c === "(") {
      st.paren += 1;
    } else if (c === ")") {
      st.paren -= 1;
    } else if (st.paren === 0 && c === " ") {
      const m = expr.slice(i).match(/^\s+(and|or)\s+/);
      if (m) {
        terms.push(expr.slice(start, i));
        joiners.push(m[1]);
        start = i + m[0].length;
        i = start - 1;
      }
    }
  }
  terms.push(expr.slice(start));
  return { terms, joiners };
};

// `(A and B)` -> `A and B`, only when the parentheses wrap the whole term.
const stripOuterParens = (term: string): string => {
  let t = term.trim();
  while (t.startsWith("(") && closingParen(t, 1) === t.length - 1) {
    t = t.slice(1, -1).trim();
  }
  return t;
};

type ParsedTerm = {
  func: string;
  key: string;
  params: string[];
  operator: string;
  value: string;
};

const COMPARISON_RE = /^(>=|<=|<>|!=|=|>|<)\s*([\s\S]+)$/;

// `last(/host/key[,params])>5` — the current (6.2+) syntax.
const parseModern = (term: string): ParsedTerm | undefined => {
  const m = term.match(/^(\w+)\(\s*\/[^/]*\/([\s\S]*)$/);
  if (!m) {
    return undefined;
  }
  const close = closingParen(m[2], 0);
  if (close < 0) {
    return undefined;
  }
  const cmp = m[2]
    .slice(close + 1)
    .trim()
    .match(COMPARISON_RE);
  if (!cmp) {
    return undefined;
  }
  const args = splitArgs(m[2].slice(0, close));
  return {
    func: m[1],
    key: args[0] ?? "",
    params: args.slice(1),
    operator: cmp[1],
    value: cmp[2].trim(),
  };
};

// `{host:key.last()}>5` — the classic syntax used below Zabbix 6.2.
const parseClassic = (term: string): ParsedTerm | undefined => {
  const m = term.match(/^\{[^:{}]+:([\s\S]*)$/);
  if (!m) {
    return undefined;
  }
  const close = closingBrace(m[1], 0);
  if (close < 0) {
    return undefined;
  }
  const inner = m[1].slice(0, close).match(/^([\s\S]*)\.(\w+)\(([^()]*)\)$/);
  const cmp = m[1]
    .slice(close + 1)
    .trim()
    .match(COMPARISON_RE);
  if (!(inner && cmp)) {
    return undefined;
  }
  return {
    func: inner[2],
    key: inner[1],
    params: inner[3].trim() ? splitArgs(inner[3]) : [],
    operator: cmp[1],
    value: cmp[2].trim(),
  };
};

// ── Wording ────────────────────────────────────────────────────────────────

// A known key reads as its plain-English label; an unknown one is quoted as written rather than
// guessed at, so the sentence stays true for any item.
const itemPhrase = (key: string): string => explainItemKey(key) ?? `"${key}"`;

// A value that is a user macro (`{$CPU.UTIL.CRIT}`) is only known to Zabbix, so say so.
const MACRO_RE = /^\{\$[^}]+\}$/;
const valuePhrase = (value: string): string =>
  MACRO_RE.test(value) ? `the macro ${value}` : value;

const stripQuotes = (v: string | undefined): string => (v ?? "").replace(/^"([\s\S]*)"$/, "$1");

// The time window of avg/min/max/sum/count/delta: `5m` -> "over the last 5m", `#3` -> "over the last 3 values".
const windowPhrase = (param: string | undefined): string => {
  if (!param) {
    return "";
  }
  const count = param.match(/^#(\d+)$/);
  if (count) {
    return ` over the last ${count[1]} value${count[1] === "1" ? "" : "s"}`;
  }
  if (/^\d+$/.test(param)) {
    return ` over the last ${param}s`;
  }
  return /^\d+[smhdw]$/.test(param) ? ` over the last ${param}` : "";
};

const ORDINAL: Record<string, string> = { "2": "2nd", "3": "3rd" };
const ordinal = (n: string) => ORDINAL[n] ?? `${n}th`;

const WINDOW_FUNCTION_LABEL: Record<string, string> = {
  avg: "the average value of",
  min: "the minimum value of",
  max: "the maximum value of",
  sum: "the sum of the values of",
  count: "the number of values of",
  delta: "the difference between the highest and lowest value of",
};

// find(/host/key,,"like","text")=1 — text match, as this portal's own text triggers are written.
const FIND_MODE: Record<string, [string, string]> = {
  like: ["contains", "does not contain"],
  regexp: ["matches the pattern", "does not match the pattern"],
  iregexp: ["matches the pattern (ignoring case)", "does not match the pattern (ignoring case)"],
  eq: ["equals", "does not equal"],
  ne: ["is not equal to", "equals"],
};

const explainFind = (t: ParsedTerm): string | undefined => {
  if (t.operator !== "=" || (t.value !== "1" && t.value !== "0")) {
    return undefined;
  }
  const mode = FIND_MODE[stripQuotes(t.params[1])];
  const pattern = stripQuotes(t.params[2]);
  if (!(mode && pattern)) {
    return undefined;
  }
  return `the latest value of ${itemPhrase(t.key)} ${mode[t.value === "1" ? 0 : 1]} "${pattern}"`;
};

// Anything without a numeric comparison of a value: nodata(), diff(), find().
const explainSpecial = (t: ParsedTerm): string | undefined => {
  if (t.func === "nodata") {
    if (t.operator !== "=" || t.value !== "1") {
      return undefined;
    }
    const wait = t.params[0] ? valuePhrase(t.params[0]) : "the configured period";
    return `"${explainItemKey(t.key) ?? t.key}" has reported no data for ${wait}`;
  }
  if (t.func === "diff") {
    return t.operator === "=" && t.value === "1"
      ? `the value of ${itemPhrase(t.key)} has changed since the previous value`
      : undefined;
  }
  return t.func === "find" ? explainFind(t) : undefined;
};

const explainComparison = (t: ParsedTerm): string | undefined => {
  const op = OPERATOR_LABEL[t.operator];
  if (!op) {
    return undefined;
  }
  const item = itemPhrase(t.key);
  const target = `${op} ${valuePhrase(t.value)}`;
  if (t.func === "last") {
    const nth = t.params[0]?.match(/^#(\d+)$/);
    const which =
      nth && nth[1] !== "1"
        ? `the ${ordinal(nth[1])} most recent value of`
        : "the most recent value of";
    return `${which} ${item} ${target}`;
  }
  if (t.func === "change") {
    return `the change since the previous value of ${item} ${target}`;
  }
  const label = WINDOW_FUNCTION_LABEL[t.func];
  return label ? `${label} ${item}${windowPhrase(t.params[0])} ${target}` : undefined;
};

const explainTerm = (term: string): string | undefined => {
  const t = parseModern(term) ?? parseClassic(term);
  if (!t) {
    return undefined;
  }
  return explainSpecial(t) ?? explainComparison(t);
};

// Explains `A and B` / `A or B` / `(A or B) and C`, recursing into parenthesised groups.
// Returns undefined as soon as any part is not understood — a half-explained rule would mislead.
const explainLogical = (expr: string): string | undefined => {
  const { terms, joiners } = splitLogical(expr);
  const parts: string[] = [];
  for (const raw of terms) {
    const inner = stripOuterParens(raw);
    const grouped = inner !== raw.trim();
    const text = grouped ? explainLogical(inner) : explainTerm(inner);
    if (!text) {
      return undefined;
    }
    parts.push(grouped && terms.length > 1 ? `(${text})` : text);
  }
  return parts.reduce((acc, part, i) => (i === 0 ? part : `${acc} ${joiners[i - 1]} ${part}`), "");
};

export const explainTriggerExpression = (expression: string): string | undefined => {
  const text = explainLogical(expression.trim());
  return text ? `Fires when ${text}` : undefined;
};

// Zabbix correlation condition types/operators — index order matches Zabbix's
// own enum, same convention DataCollection_Manager.py documents server-side.
const CORRELATION_COND_TYPE_LABEL: Record<string, string> = {
  "0": "old event's tag",
  "1": "new event's tag",
  "2": "new event's tag value",
  "3": "old event's tag value",
};
const CORRELATION_COND_OP_LABEL: Record<string, string> = {
  "0": "equals",
  "1": "does not equal",
  "2": "contains",
  "3": "does not contain",
};
const CORRELATION_EVALTYPE_JOIN: Record<string, string> = {
  "0": "and/or", // Zabbix "And/Or" — groups by condition type, ORs within a
  // group and ANDs between groups; not collapsible to a single word without
  // losing accuracy, so it's labeled honestly rather than guessed at.
  "1": "and",
  "2": "or",
};

// Builds a plain-English summary of an event correlation rule's conditions,
// e.g. "When new event's tag value "severity" equals "high" and old event's
// tag "host" equals "web-01"". Returns undefined for evaltype 3 (custom
// expression) or an empty condition list — nothing meaningful to summarize.
export const explainCorrelation = (
  conditions: Array<{ type: string; operator: string; tag?: string; value?: string }> | undefined,
  evaltype: string | undefined,
): string | undefined => {
  if (!conditions || conditions.length === 0) {
    return undefined;
  }
  const join = CORRELATION_EVALTYPE_JOIN[evaltype ?? "0"];
  if (!join) {
    return undefined;
  }
  const parts = conditions.map((c) => {
    const typeLabel = CORRELATION_COND_TYPE_LABEL[c.type];
    const opLabel = CORRELATION_COND_OP_LABEL[c.operator];
    if (!(typeLabel && opLabel)) {
      return undefined;
    }
    const tagPart = c.tag ? ` "${c.tag}"` : "";
    const valuePart = c.value ? ` "${c.value}"` : "";
    return `${typeLabel}${tagPart} ${opLabel}${valuePart}`;
  });
  if (parts.some((p) => !p)) {
    return undefined;
  }
  return `When ${parts.join(` ${join} `)}`;
};
