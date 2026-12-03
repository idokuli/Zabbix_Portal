"use client";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { api } from "../../../app/api";
import { agentServiceTypes, icmpTypes, serviceTypes, severities } from "../shared";
import {
  Banner,
  CommonFields,
  Field,
  HostSelect,
  InlineItemsList,
  type PanelProps,
  SwitchRow,
  TextField,
  TriggerToggleFields,
  useCommonItemState,
} from "./shared";

// Mirrors the value_type column of _SERVICE_MAP in Item_Manager/http_service.py, so the
// trigger toggle shows the right numeric threshold UI for each service type.
const SERVICE_VALUE_TYPE: Record<string, number> = {
  icmp_ping: 3,
  icmp_loss: 0,
  icmp_time: 0,
  http: 3,
  https: 3,
  ssh: 3,
  smtp: 3,
  ftp: 3,
  tcp_port: 3,
};

export const ServicePanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [svcType, setSvcType] = useState("icmp_ping");
  const [svcPort, setSvcPort] = useState("");
  const [svcItemName, setSvcItemName] = useState("");
  const [agentName, setAgentName] = useState(""); // process name or Windows service name
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const isAgentType = agentServiceTypes.has(svcType);
  const selectedServiceType = serviceTypes.find((s) => s.value === svcType);

  useEffect(() => {
    const found = serviceTypes.find((s) => s.value === svcType);
    setSvcPort(found?.port != null ? String(found.port) : "");
    setSvcItemName("");
    setAgentName("");
  }, [svcType]);

  const isDisabled = saving || !hostname || (isAgentType && !agentName.trim());

  const submitLinuxProcess = () =>
    api.addProcessItem({
      hostname,
      process_name: agentName.trim(),
      item_name: svcItemName || undefined,
      delay: common.delay,
      history: common.history,
      trends: common.trends,
      description: common.description || undefined,
    });

  const submitWindowsService = () =>
    api.addWindowsServiceItem({
      hostname,
      service_name: agentName.trim(),
      item_name: svcItemName || undefined,
      delay: common.delay,
      history: common.history,
      trends: common.trends,
      description: common.description || undefined,
    });

  const submitGenericService = () =>
    api.addServiceItem({
      hostname,
      service_type: svcType,
      port: svcPort ? Number(svcPort) : null,
      item_name: svcItemName || undefined,
      delay: common.delay,
      history: common.history,
      trends: common.trends,
      description: common.description || undefined,
      ...common.triggerFields(),
    });

  const onSubmit = async () => {
    setSaving(true);
    try {
      if (svcType === "linux_process") {
        await submitLinuxProcess();
      } else if (svcType === "windows_service") {
        await submitWindowsService();
      } else {
        await submitGenericService();
      }
      showToast("Item added successfully.", "success");
      setSvcItemName("");
      setAgentName("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />

      <Field label="Service type *" hint={selectedServiceType?.description}>
        {(id) => (
          <Select value={svcType} onValueChange={setSvcType}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {serviceTypes.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

      {isAgentType && (
        <TextField
          label={svcType === "windows_service" ? "Service name *" : "Process name *"}
          value={agentName}
          onChange={setAgentName}
          placeholder={
            svcType === "windows_service"
              ? "e.g. W3SVC, nginx, MSSQLSERVER"
              : "e.g. nginx, java, python3"
          }
          hint={
            svcType === "windows_service"
              ? "Internal service name — run 'sc query' or 'Get-Service' to find it"
              : "Exact process name as shown in ps/top"
          }
        />
      )}

      {!(icmpTypes.has(svcType) || isAgentType) && (
        <Field label="Port" hint="Auto-filled from service type — override if needed">
          {(id) => (
            <Input
              id={id}
              type="number"
              value={svcPort}
              onChange={(e) => setSvcPort(e.target.value)}
              placeholder="e.g. 80"
            />
          )}
        </Field>
      )}
      <TextField
        label="Item name (optional)"
        value={svcItemName}
        onChange={setSvcItemName}
        placeholder="Leave blank for auto-generated name"
      />

      <Separator />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />

      {!isAgentType && (
        <TriggerToggleFields
          valueType={SERVICE_VALUE_TYPE[svcType] ?? 3}
          createTrigger={common.createTrigger}
          setCreateTrigger={common.setCreateTrigger}
          triggerOperator={common.triggerOperator}
          setTriggerOperator={common.setTriggerOperator}
          triggerThreshold={common.triggerThreshold}
          setTriggerThreshold={common.setTriggerThreshold}
          triggerPattern={common.triggerPattern}
          setTriggerPattern={common.setTriggerPattern}
          triggerMatchType={common.triggerMatchType}
          setTriggerMatchType={common.setTriggerMatchType}
          triggerPriority={common.triggerPriority}
          setTriggerPriority={common.setTriggerPriority}
        />
      )}

      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Adding…
            </>
          ) : (
            "Add item"
          )}
        </Button>
      </div>
      <InlineItemsList hostname={hostname} />
    </div>
  );
};

export const WindowsServicePanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [itemName, setItemName] = useState("");
  const [createTrigger, setCreateTrigger] = useState(true);
  const [triggerPriority, setTriggerPriority] = useState(3);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const isDisabled = saving || !hostname || !serviceName.trim();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addWindowsServiceItem({
        hostname,
        service_name: serviceName.trim(),
        item_name: itemName.trim() || undefined,
        create_trigger: createTrigger,
        trigger_priority: triggerPriority,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
      });
      showToast("Windows service monitor item added successfully.", "success");
      setServiceName("");
      setItemName("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />

      <TextField
        label="Service name *"
        value={serviceName}
        onChange={setServiceName}
        placeholder="e.g. wuauserv, W3SVC, MSSQLSERVER"
        hint="Use the internal service name (not display name). Run 'sc query' or 'Get-Service' to find it."
      />

      <TextField
        label="Item name (optional)"
        value={itemName}
        onChange={setItemName}
        placeholder="Leave blank for auto-generated name"
      />

      <SwitchRow
        checked={createTrigger}
        onChange={setCreateTrigger}
        label="Auto-create trigger (fires when service is not running)"
      />

      {createTrigger && (
        <Field label="Trigger severity">
          {(id) => (
            <Select
              value={String(triggerPriority)}
              onValueChange={(v) => setTriggerPriority(Number(v))}
            >
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {severities.map((s) => (
                  <SelectItem key={s.value} value={String(s.value)}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}

      <Banner tone="info">
        Uses <strong>service.info[name,state]</strong> — Windows-only Zabbix agent key. Returns 0
        when running. The Zabbix agent must be installed on the Windows host.
      </Banner>

      <Separator />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />

      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Adding…
            </>
          ) : (
            "Add service monitor"
          )}
        </Button>
      </div>
      <InlineItemsList hostname={hostname} />
    </div>
  );
};

export const ProcessPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [processName, setProcessName] = useState("");
  const [runAsUser, setRunAsUser] = useState("");
  const [cmdlineRegex, setCmdlineRegex] = useState("");
  const [state, setState] = useState("all");
  const [itemName, setItemName] = useState("");
  const [createTrigger, setCreateTrigger] = useState(true);
  const [triggerPriority, setTriggerPriority] = useState(3);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const isDisabled = saving || !hostname || !processName.trim();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addProcessItem({
        hostname,
        process_name: processName.trim(),
        run_as_user: runAsUser.trim() || undefined,
        cmdline_regex: cmdlineRegex.trim() || undefined,
        state,
        item_name: itemName.trim() || undefined,
        create_trigger: createTrigger,
        trigger_priority: triggerPriority,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
      });
      showToast("Process monitor item added successfully.", "success");
      setProcessName("");
      setRunAsUser("");
      setCmdlineRegex("");
      setItemName("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />

      <TextField
        label="Process name *"
        value={processName}
        onChange={setProcessName}
        placeholder="e.g. nginx, java, python3"
        hint="Exact process name as shown in ps/top"
      />

      <TextField
        label="Run as user (optional)"
        value={runAsUser}
        onChange={setRunAsUser}
        placeholder="e.g. www-data, root"
        hint="Filter by the OS user running the process"
      />

      <TextField
        label="Command-line regex (optional)"
        value={cmdlineRegex}
        onChange={setCmdlineRegex}
        placeholder="e.g. /etc/nginx/nginx.conf"
        hint="Regex matched against the full command line"
      />

      <Field label="Process state">
        {(id) => (
          <Select value={state} onValueChange={setState}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="run">Running</SelectItem>
              <SelectItem value="sleep">Sleeping</SelectItem>
              <SelectItem value="zomb">Zombie</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>

      <TextField
        label="Item name (optional)"
        value={itemName}
        onChange={setItemName}
        placeholder="Leave blank for auto-generated name"
      />

      <SwitchRow
        checked={createTrigger}
        onChange={setCreateTrigger}
        label="Auto-create trigger (fires when process count = 0)"
      />

      {createTrigger && (
        <Field label="Trigger severity">
          {(id) => (
            <Select
              value={String(triggerPriority)}
              onValueChange={(v) => setTriggerPriority(Number(v))}
            >
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {severities.map((s) => (
                  <SelectItem key={s.value} value={String(s.value)}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}

      <Banner tone="info">
        Uses Zabbix agent key <code>proc.num[name,user,state,cmdline]</code>. The Zabbix agent must
        be running on the host.
      </Banner>

      <Separator />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />

      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Adding…
            </>
          ) : (
            "Add process monitor"
          )}
        </Button>
      </div>
      <InlineItemsList hostname={hostname} />
    </div>
  );
};

const FILE_WATCH_CHECK_TYPES = [
  {
    value: "checksum",
    label: "MD5 checksum — detects content changes",
    hint: "Zabbix key: vfs.file.md5sum[path]",
  },
  {
    value: "mtime",
    label: "Modification time — detects any write",
    hint: "Zabbix key: vfs.file.time[path,modify]",
  },
  {
    value: "size",
    label: "File size — detects additions / truncation",
    hint: "Zabbix key: vfs.file.size[path]",
  },
  {
    value: "exists",
    label: "File existence — detects creation / deletion",
    hint: "Zabbix key: vfs.file.exists[path]",
  },
  {
    value: "folder_latest",
    label: "Latest modified file in folder",
    hint: "Uses system.run — requires EnableRemoteCommands=1",
  },
] as const;

export const FileWatchPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [filePath, setFilePath] = useState("");
  const [checkType, setCheckType] = useState<
    "checksum" | "mtime" | "size" | "exists" | "folder_latest"
  >("checksum");
  const [folderOs, setFolderOs] = useState<"linux" | "windows">("linux");
  const [itemName, setItemName] = useState("");
  const [createTrigger, setCreateTrigger] = useState(true);
  const [triggerName, setTriggerName] = useState("");
  const [triggerPriority, setTriggerPriority] = useState(2);
  const [triggerType, setTriggerType] = useState<"change" | "age">("change");
  const [maxAgeMinutes, setMaxAgeMinutes] = useState(60);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const isDisabled = saving || !hostname || !filePath;
  const selectedCheckType = FILE_WATCH_CHECK_TYPES.find((c) => c.value === checkType);

  const onSubmit = async () => {
    setSaving(true);
    try {
      const res = await api.addFileWatchItem({
        hostname,
        file_path: filePath,
        check_type: checkType,
        folder_os: folderOs,
        item_name: itemName || undefined,
        create_trigger: createTrigger,
        trigger_name: triggerName || undefined,
        trigger_priority: triggerPriority,
        trigger_type: triggerType,
        max_age_minutes: maxAgeMinutes,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
      });
      if (res.trigger_error) {
        showToast(`Item created, but trigger failed: ${res.trigger_error}`, "error");
      } else {
        showToast("Item added successfully.", "success");
      }
      setFilePath("");
      setItemName("");
      setTriggerName("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />

      <TextField
        label="File path *"
        value={filePath}
        onChange={setFilePath}
        placeholder="e.g. /var/log/app.log  or  C:\logs\app.log"
        hint="Absolute path to the file on the host"
      />

      <Field label="What to check" hint={selectedCheckType?.hint}>
        {(id) => (
          <Select
            value={checkType}
            onValueChange={(v) => {
              setCheckType(v as typeof checkType);
              setTriggerType("change");
            }}
          >
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILE_WATCH_CHECK_TYPES.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>

      {checkType === "folder_latest" && (
        <>
          <Banner tone="warning">
            This check uses <code>system.run</code>. Make sure{" "}
            <strong>EnableRemoteCommands=1</strong> is set in the Zabbix agent config.
          </Banner>
          <Field label="Host OS">
            {(id) => (
              <Select value={folderOs} onValueChange={(v) => setFolderOs(v as "linux" | "windows")}>
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="linux">Linux / macOS (bash + find)</SelectItem>
                  <SelectItem value="windows">Windows (PowerShell)</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>
        </>
      )}

      <TextField
        label="Item name (optional)"
        value={itemName}
        onChange={setItemName}
        placeholder="Leave blank for auto-generated name"
      />

      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />

      <Separator />

      {checkType !== "folder_latest" && (
        <SwitchRow
          checked={createTrigger}
          onChange={setCreateTrigger}
          label="Auto-create trigger"
        />
      )}

      {createTrigger && checkType !== "folder_latest" && (
        <div className="flex flex-col gap-4">
          {checkType === "mtime" && (
            <Field label="Trigger type">
              {(id) => (
                <Select
                  value={triggerType}
                  onValueChange={(v) => setTriggerType(v as "change" | "age")}
                >
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="change">File changed — fires when mtime changes</SelectItem>
                    <SelectItem value="age">
                      File too old — fires when not updated in X minutes
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
          {triggerType === "age" && checkType === "mtime" && (
            <Field label="Max age (minutes)">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  value={maxAgeMinutes}
                  onChange={(e) => setMaxAgeMinutes(Number(e.target.value))}
                />
              )}
            </Field>
          )}
          <TextField
            label="Trigger name"
            value={triggerName}
            onChange={setTriggerName}
            placeholder={
              triggerType === "age"
                ? `File not updated in ${maxAgeMinutes}m: ${filePath || "/path/to/file"} on {HOST.NAME}`
                : `File changed: ${filePath || "/path/to/file"} on {HOST.NAME}`
            }
            hint="Leave blank to use the default name above"
          />
          <Field label="Severity">
            {(id) => (
              <Select
                value={String(triggerPriority)}
                onValueChange={(v) => setTriggerPriority(Number(v))}
              >
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {severities.map((s) => (
                    <SelectItem key={s.value} value={String(s.value)}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        </div>
      )}

      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Adding…
            </>
          ) : (
            "Add item"
          )}
        </Button>
      </div>
      <InlineItemsList hostname={hostname} />
    </div>
  );
};
