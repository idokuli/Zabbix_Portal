"use client";
import {
  Cpu,
  Database,
  FolderOpen,
  Globe,
  HeartPulse,
  Network,
  Router,
  Terminal,
} from "lucide-react";
import type { ReactNode } from "react";
import { AgentItemPanel } from "./panels/AgentItemPanel";
import { DatabasePanel } from "./panels/DatabasePanel";
import {
  BrowserItemPanel,
  CalculatedItemPanel,
  DependentItemPanel,
  ExternalItemPanel,
  InternalItemPanel,
  IpmiItemPanel,
  JmxItemPanel,
  SshItemPanel,
  TelnetItemPanel,
  TrapperItemPanel,
  ZabbixScriptItemPanel,
} from "./panels/GenericItemPanels";
import { HttpItemPanel } from "./panels/HttpItemPanel";
import { ScriptPanel } from "./panels/ScriptPanel";
import {
  FileWatchPanel,
  ProcessPanel,
  ServicePanel,
  WindowsServicePanel,
} from "./panels/ServiceFilePanel";
import { SnmpPanel, SnmpTrapPanel } from "./panels/SnmpPanel";
import type { PanelProps } from "./panels/shared";
import { Banner } from "./panels/shared";

export type ItemType =
  | "agent"
  | "http"
  | "service"
  | "winsvc"
  | "process"
  | "script"
  | "filewatch"
  | "database"
  | "snmp"
  | "snmptrap"
  | "internal"
  | "trapper"
  | "external"
  | "ipmi"
  | "ssh"
  | "telnet"
  | "jmx"
  | "calculated"
  | "dependent"
  | "scriptitem"
  | "browser";

export const ITEM_TYPE_META: {
  value: ItemType;
  label: string;
  icon: ReactNode;
  alert?: ReactNode;
}[] = [
  { value: "agent", label: "Zabbix Agent", icon: <Router className="size-4" /> },
  {
    value: "http",
    label: "HTTP Agent",
    icon: <Globe className="size-4" />,
    alert: (
      <Banner tone="info">
        The <strong>Zabbix server</strong> makes the HTTP request. The host does not need a Zabbix
        agent.
      </Banner>
    ),
  },
  {
    value: "service",
    label: "Service Check",
    icon: <Network className="size-4" />,
    alert: (
      <Banner tone="info">
        The Zabbix server tests reachability (ICMP / TCP). The host needs an{" "}
        <strong>agent interface</strong> but not necessarily a running agent.
      </Banner>
    ),
  },
  {
    value: "winsvc",
    label: "Windows Service",
    icon: <HeartPulse className="size-4" />,
    alert: (
      <Banner tone="info">
        Uses <strong>service.info[name,state]</strong> — Windows-only. The Zabbix agent must be
        installed on the host. Use the internal service name, not the display name.
      </Banner>
    ),
  },
  {
    value: "process",
    label: "Process Monitor",
    icon: <HeartPulse className="size-4" />,
    alert: (
      <Banner tone="info">
        Uses <strong>proc.num[]</strong> to count matching processes. Filter by name, OS user, or
        command line. A trigger fires when the count drops to 0.
      </Banner>
    ),
  },
  {
    value: "script",
    label: "Script Check",
    icon: <Terminal className="size-4" />,
    alert: (
      <Banner tone="warning">
        Runs a command via the Zabbix agent (<code>system.run</code>). Requires{" "}
        <strong>EnableRemoteCommands=1</strong> in the agent config.
      </Banner>
    ),
  },
  {
    value: "filewatch",
    label: "File Watch",
    icon: <FolderOpen className="size-4" />,
    alert: (
      <Banner tone="info">
        Monitors a file using standard agent keys — no remote commands needed. Optionally
        auto-creates a trigger.
      </Banner>
    ),
  },
  { value: "database", label: "Database Monitor", icon: <Database className="size-4" /> },
  {
    value: "snmp",
    label: "SNMP Agent",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="info">
        Polls the host via <strong>SNMP</strong>. The host must have an SNMP interface configured in
        Zabbix.
      </Banner>
    ),
  },
  {
    value: "snmptrap",
    label: "SNMP Trap",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="info">
        Receives <strong>SNMP traps</strong> sent to the Zabbix server. The server must have its
        SNMP trap receiver configured.
      </Banner>
    ),
  },
  {
    value: "internal",
    label: "Zabbix Internal",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="info">
        Monitors the <strong>Zabbix server/proxy itself</strong>. No agent or host interface needed.
      </Banner>
    ),
  },
  {
    value: "trapper",
    label: "Zabbix Trapper",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="info">
        Accepts values <strong>pushed by zabbix_sender</strong>. The host sends data on its own
        schedule.
      </Banner>
    ),
  },
  {
    value: "external",
    label: "External Check",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="warning">
        Runs an <strong>external script</strong> on the Zabbix server (in{" "}
        <code>ExternalScripts</code> dir).
      </Banner>
    ),
  },
  {
    value: "ipmi",
    label: "IPMI Agent",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="info">
        Polls hardware sensors via <strong>IPMI/BMC</strong>. The host must have an IPMI interface
        configured.
      </Banner>
    ),
  },
  {
    value: "ssh",
    label: "SSH Agent",
    icon: <Terminal className="size-4" />,
    alert: (
      <Banner tone="warning">
        Connects via <strong>SSH</strong> and runs a shell command. Credentials are stored in the
        item config.
      </Banner>
    ),
  },
  {
    value: "telnet",
    label: "Telnet Agent",
    icon: <Terminal className="size-4" />,
    alert: (
      <Banner tone="warning">
        Connects via <strong>Telnet</strong> and runs a command. Not recommended — no encryption.
        Use SSH when possible.
      </Banner>
    ),
  },
  {
    value: "jmx",
    label: "JMX Agent",
    icon: <Router className="size-4" />,
    alert: (
      <Banner tone="info">
        Polls a Java application via <strong>JMX</strong>. Requires the Zabbix Java Gateway and a
        JMX interface on the host.
      </Banner>
    ),
  },
  {
    value: "calculated",
    label: "Calculated",
    icon: <Cpu className="size-4" />,
    alert: (
      <Banner tone="info">
        Computes a value from other Zabbix items using a <strong>mathematical formula</strong>.
      </Banner>
    ),
  },
  {
    value: "dependent",
    label: "Dependent Item",
    icon: <Cpu className="size-4" />,
    alert: (
      <Banner tone="info">
        Derives its value from a <strong>master item</strong> via preprocessing.
      </Banner>
    ),
  },
  {
    value: "scriptitem",
    label: "Zabbix Script (JS)",
    icon: <Terminal className="size-4" />,
    alert: (
      <Banner tone="info">
        Executes a <strong>JavaScript snippet</strong> inside Zabbix (Duktape engine).
      </Banner>
    ),
  },
  {
    value: "browser",
    label: "Browser (JS)",
    icon: <Globe className="size-4" />,
    alert: (
      <Banner tone="info">
        Runs a <strong>browser automation script</strong> (JS / WebDriver BiDi). Requires Zabbix
        7.0+ with a browser monitoring proxy.
      </Banner>
    ),
  },
];

export const ItemPanel = ({
  itemType,
  panelProps,
}: {
  itemType: ItemType;
  panelProps: PanelProps;
}) => {
  switch (itemType) {
    case "agent":
      return <AgentItemPanel {...panelProps} />;
    case "http":
      return <HttpItemPanel {...panelProps} />;
    case "service":
      return <ServicePanel {...panelProps} />;
    case "winsvc":
      return <WindowsServicePanel {...panelProps} />;
    case "process":
      return <ProcessPanel {...panelProps} />;
    case "filewatch":
      return <FileWatchPanel {...panelProps} />;
    case "script":
      return <ScriptPanel {...panelProps} />;
    case "database":
      return <DatabasePanel {...panelProps} />;
    case "snmp":
      return <SnmpPanel {...panelProps} />;
    case "snmptrap":
      return <SnmpTrapPanel {...panelProps} />;
    case "internal":
      return <InternalItemPanel {...panelProps} />;
    case "trapper":
      return <TrapperItemPanel {...panelProps} />;
    case "external":
      return <ExternalItemPanel {...panelProps} />;
    case "ipmi":
      return <IpmiItemPanel {...panelProps} />;
    case "ssh":
      return <SshItemPanel {...panelProps} />;
    case "telnet":
      return <TelnetItemPanel {...panelProps} />;
    case "jmx":
      return <JmxItemPanel {...panelProps} />;
    case "calculated":
      return <CalculatedItemPanel {...panelProps} />;
    case "dependent":
      return <DependentItemPanel {...panelProps} />;
    case "scriptitem":
      return <ZabbixScriptItemPanel {...panelProps} />;
    case "browser":
      return <BrowserItemPanel {...panelProps} />;
    default:
      return null;
  }
};

// Where each check runs, used to group the type picker in the Add item wizard. The blurbs
// restate what each type's own banner already says, in a few words, so a card is readable
// without opening the type.
export const ITEM_TYPE_GROUPS = [
  { id: "host", label: "Run by the agent on the host" },
  { id: "server", label: "Run by the Zabbix server" },
  { id: "device", label: "Devices and remote shells" },
  { id: "other", label: "Other sources" },
] as const;

export type ItemTypeGroupId = (typeof ITEM_TYPE_GROUPS)[number]["id"];

export const ITEM_TYPE_INFO: Record<ItemType, { group: ItemTypeGroupId; blurb: string }> = {
  agent: { group: "host", blurb: "Values collected by the Zabbix agent" },
  winsvc: { group: "host", blurb: "State of a Windows service" },
  process: { group: "host", blurb: "Count of running processes that match a filter" },
  filewatch: { group: "host", blurb: "Watch a file using standard agent keys" },
  script: { group: "host", blurb: "Output of a command run through the agent" },
  http: { group: "server", blurb: "The server makes an HTTP request" },
  service: { group: "server", blurb: "Reachability check (ICMP or TCP)" },
  external: { group: "server", blurb: "Run a script from the server's ExternalScripts folder" },
  internal: { group: "server", blurb: "Monitor the Zabbix server or proxy itself" },
  scriptitem: { group: "server", blurb: "Run a JavaScript snippet inside Zabbix" },
  browser: { group: "server", blurb: "Run a browser automation script" },
  snmp: { group: "device", blurb: "Poll a device over SNMP" },
  snmptrap: { group: "device", blurb: "Receive SNMP traps sent to the server" },
  ipmi: { group: "device", blurb: "Read hardware sensors over IPMI" },
  jmx: { group: "device", blurb: "Poll a Java application over JMX" },
  ssh: { group: "device", blurb: "Run a command over SSH" },
  telnet: { group: "device", blurb: "Run a command over Telnet (unencrypted)" },
  database: { group: "other", blurb: "Query a database (ODBC or Zabbix agent 2)" },
  trapper: { group: "other", blurb: "Accept values pushed by zabbix_sender" },
  calculated: { group: "other", blurb: "Compute a value from other items with a formula" },
  dependent: { group: "other", blurb: "Derive a value from a master item" },
};
