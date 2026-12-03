"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import type { Host } from "../../../app/api";
import { api } from "../../../app/api";
import type { BulkResult } from "../shared";
import { BulkResults, httpMethods } from "../shared";
import {
  BulkModeToggle,
  CommonFields,
  EnabledSwitch,
  Field,
  HostSelect,
  InlineItemsList,
  KeyValueListEditor,
  MultiHostSelect,
  type PanelProps,
  SwitchRow,
  TeamTagSwitch,
  TextField,
  TriggerToggleFields,
  useCommonItemState,
} from "./shared";

const RequestBodyFields = ({
  postBodyType,
  onPostBodyTypeChange,
  postBody,
  onPostBodyChange,
}: {
  postBodyType: number;
  onPostBodyTypeChange: (v: number) => void;
  postBody: string;
  onPostBodyChange: (v: string) => void;
}) => (
  <>
    <Field label="Request body type">
      {(id) => (
        <Select value={String(postBodyType)} onValueChange={(v) => onPostBodyTypeChange(Number(v))}>
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Raw</SelectItem>
            <SelectItem value="2">JSON</SelectItem>
            <SelectItem value="3">XML</SelectItem>
          </SelectContent>
        </Select>
      )}
    </Field>
    <Field label="Request body">
      {(id) => (
        <Textarea
          id={id}
          rows={3}
          value={postBody}
          onChange={(e) => onPostBodyChange(e.target.value)}
          placeholder={
            postBodyType === 2
              ? '{"key": "value"}'
              : postBodyType === 3
                ? "<root><key>value</key></root>"
                : "raw body content"
          }
        />
      )}
    </Field>
  </>
);

const AuthCredentialFields = ({
  username,
  onUsernameChange,
  password,
  onPasswordChange,
}: {
  username: string;
  onUsernameChange: (v: string) => void;
  password: string;
  onPasswordChange: (v: string) => void;
}) => (
  <div className="flex flex-col gap-4 sm:flex-row">
    <Field label="Username" className="flex min-w-0 flex-1 flex-col gap-1.5">
      {(id) => (
        <Input
          id={id}
          autoComplete="off"
          value={username}
          onChange={(e) => onUsernameChange(e.target.value)}
        />
      )}
    </Field>
    <Field label="Password" className="flex min-w-0 flex-1 flex-col gap-1.5">
      {(id) => (
        <Input
          id={id}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
        />
      )}
    </Field>
  </div>
);

const RegexPreprocessingFields = ({
  regexPattern,
  onRegexPatternChange,
  regexOutput,
  onRegexOutputChange,
  regexNoMatch,
  onRegexNoMatchChange,
}: {
  regexPattern: string;
  onRegexPatternChange: (v: string) => void;
  regexOutput: string;
  onRegexOutputChange: (v: string) => void;
  regexNoMatch: string;
  onRegexNoMatchChange: (v: string) => void;
}) => (
  <div className="flex flex-col gap-4">
    <TextField
      label="Pattern *"
      value={regexPattern}
      onChange={onRegexPatternChange}
      placeholder='"status":"(ok|healthy)"'
      hint="PCRE regex — use a capture group ( ) to extract a value"
    />
    <div className="flex flex-col gap-4 sm:flex-row">
      <TextField
        label="Output"
        value={regexOutput}
        onChange={onRegexOutputChange}
        placeholder="\1"
        hint="\1 = first capture group"
        className="flex min-w-0 flex-1 flex-col gap-1.5"
      />
      <TextField
        label="Value if no match"
        value={regexNoMatch}
        onChange={onRegexNoMatchChange}
        placeholder="0"
        className="flex min-w-0 flex-1 flex-col gap-1.5"
      />
    </div>
  </div>
);

export const HttpItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [url, setUrl] = useState("");
  const [method, setMethod] = useState(0);
  const [statusCodes, setStatusCodes] = useState("200");
  const [timeout, setTimeout] = useState("15s");
  const [verifyTLS, setVerifyTLS] = useState(true);
  const [verifyHost, setVerifyHost] = useState(true);
  const [followRedirects, setFollowRedirects] = useState(true);
  const [postBody, setPostBody] = useState("");
  const [postBodyType, setPostBodyType] = useState(0);
  const [retrieveMode, setRetrieveMode] = useState(0);
  const [valueType, setValueType] = useState(4);
  const [headers, setHeaders] = useState<{ _key: string; name: string; value: string }[]>([]);
  const [queryFields, setQueryFields] = useState<{ _key: string; name: string; value: string }[]>(
    [],
  );
  const [proxy, setProxy] = useState("");
  const [sslCertFile, setSslCertFile] = useState("");
  const [sslKeyFile, setSslKeyFile] = useState("");
  const [sslKeyPassword, setSslKeyPassword] = useState("");
  const [convertToJson, setConvertToJson] = useState(false);
  const [allowTraps, setAllowTraps] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [authType, setAuthType] = useState(0);
  const [authUsername, setAuthUsername] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [regexEnabled, setRegexEnabled] = useState(false);
  const [regexPattern, setRegexPattern] = useState("");
  const [regexOutput, setRegexOutput] = useState("\\1");
  const [regexNoMatch, setRegexNoMatch] = useState("0");
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkHosts, setBulkHosts] = useState<Host[]>([]);
  const [bulkResults, setBulkResults] = useState<BulkResult[]>([]);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState({ defaultTrends: "0d" });

  const isDisabled = saving || (bulkMode ? bulkHosts.length === 0 : !hostname) || !itemName || !url;

  const submitBulk = async () => {
    const result = await api.bulkAddItems({
      hostnames: bulkHosts.map((h) => h.host),
      item_type: "http",
      item_name: itemName,
      url,
      request_method: method,
      status_codes: statusCodes,
      timeout,
      verify_peer: verifyTLS,
      follow_redirects: followRedirects,
      posts: postBody,
      value_type: valueType,
      apply_team_tag: common.applyTeamTag,
    });
    setBulkResults(result.results);
    showToast(result.message, result.results.some((r) => r.error) ? "error" : "success");
  };

  const buildHttpAuthFields = () => ({
    authtype: authType,
    username: authType ? authUsername : undefined,
    password: authType ? authPassword : undefined,
  });

  const buildHttpRegexFields = () => ({
    regex_preprocessing: regexEnabled,
    regex_pattern: regexEnabled ? regexPattern : undefined,
    regex_output: regexEnabled ? regexOutput : undefined,
    regex_no_match_value: regexEnabled ? regexNoMatch : undefined,
  });

  const buildHttpSslFields = () => ({
    ssl_cert_file: sslCertFile || undefined,
    ssl_key_file: sslKeyFile || undefined,
    ssl_key_password: sslKeyFile && sslKeyPassword ? sslKeyPassword : undefined,
  });

  const buildHeadersAndQueryFields = () => ({
    headers:
      headers
        .filter((h) => h.name)
        .map((h) => `${h.name}: ${h.value}`)
        .join("\n") || undefined,
    query_fields: (() => {
      const qf = queryFields.filter((q) => q.name).map(({ name, value }) => ({ name, value }));
      return qf.length > 0 ? qf : undefined;
    })(),
  });

  const submitSingle = async () => {
    await api.addHttpItem({
      hostname,
      item_name: itemName,
      url,
      request_method: method,
      status_codes: statusCodes,
      timeout,
      verify_peer: verifyTLS,
      verify_host: verifyHost,
      follow_redirects: followRedirects,
      posts: postBody || undefined,
      post_type: postBodyType,
      retrieve_mode: retrieveMode,
      value_type: valueType,
      ...buildHeadersAndQueryFields(),
      http_proxy: proxy || undefined,
      ...buildHttpAuthFields(),
      ...buildHttpSslFields(),
      convert_to_json: convertToJson || undefined,
      allow_traps: allowTraps || undefined,
      status: enabled ? 0 : 1,
      ...buildHttpRegexFields(),
      delay: common.delay,
      units: common.units || undefined,
      history: common.history,
      trends: common.trends,
      description: common.description || undefined,
      apply_team_tag: common.applyTeamTag,
      ...common.triggerFields(),
    });
    showToast("Item added successfully.", "success");
    setItemName("");
    setUrl("");
    setPostBody("");
    setHeaders([]);
    setQueryFields([]);
    setProxy("");
    setRetrieveMode(0);
    setPostBodyType(0);
    common.reset();
    onSuccess();
  };

  const onSubmit = async () => {
    setSaving(true);
    setBulkResults([]);
    try {
      if (bulkMode) {
        await submitBulk();
      } else {
        await submitSingle();
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <BulkModeToggle value={bulkMode} onChange={setBulkMode} />
      {bulkMode ? (
        <MultiHostSelect
          label="Hosts *"
          value={bulkHosts}
          onChange={setBulkHosts}
          hosts={hosts}
          hostsLoading={hostsLoading}
        />
      ) : (
        <HostSelect
          label="Host *"
          value={hostname}
          onChange={setHostname}
          hosts={hosts}
          hostsLoading={hostsLoading}
        />
      )}

      <TextField
        label="Item name *"
        value={itemName}
        onChange={setItemName}
        placeholder="e.g. API health check"
      />
      <TextField
        label="URL *"
        value={url}
        onChange={setUrl}
        placeholder="https://example.com/health"
      />

      <KeyValueListEditor
        label="Query fields (appended to URL as ?key=value)"
        namePlaceholder="name"
        addLabel="+ Add query field"
        items={queryFields}
        onChange={setQueryFields}
      />

      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Method" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select
              value={String(method)}
              onValueChange={(v) => {
                setMethod(Number(v));
                setPostBody("");
                setPostBodyType(0);
              }}
            >
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {httpMethods.map((m) => (
                  <SelectItem key={m.value} value={String(m.value)}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field
          label="Store as"
          hint={
            valueType === 0 ? "Stores response time in seconds" : "Stores full response body text"
          }
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        >
          {(id) => (
            <Select value={String(valueType)} onValueChange={(v) => setValueType(Number(v))}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Float — response time (s)</SelectItem>
                <SelectItem value="4">Text — response body</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Retrieve" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select value={String(retrieveMode)} onValueChange={(v) => setRetrieveMode(Number(v))}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Body only</SelectItem>
                <SelectItem value="1">Headers only</SelectItem>
                <SelectItem value="2">Body + headers</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <TextField
          label="Timeout"
          value={timeout}
          onChange={setTimeout}
          placeholder="15s"
          hint="e.g. 15s, 1m"
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
      </div>

      <TextField
        label="Required status codes"
        value={statusCodes}
        onChange={setStatusCodes}
        placeholder="200"
        hint="Comma-separated, e.g. 200,201,301. The item becomes unsupported if Zabbix gets a different code — alert on that state to catch bad responses."
      />

      <div className="flex flex-wrap gap-4">
        <SwitchRow checked={verifyTLS} onChange={setVerifyTLS} label="Verify TLS certificate" />
        <SwitchRow checked={verifyHost} onChange={setVerifyHost} label="Verify hostname" />
        <SwitchRow
          checked={followRedirects}
          onChange={setFollowRedirects}
          label="Follow redirects"
        />
      </div>

      {(method === 1 || method === 2) && (
        <RequestBodyFields
          postBodyType={postBodyType}
          onPostBodyTypeChange={setPostBodyType}
          postBody={postBody}
          onPostBodyChange={setPostBody}
        />
      )}

      <KeyValueListEditor
        label="Request headers"
        namePlaceholder="Header name"
        addLabel="+ Add header"
        items={headers}
        onChange={setHeaders}
      />

      <TextField
        label="HTTP proxy"
        value={proxy}
        onChange={setProxy}
        placeholder="http://proxy.example.com:3128"
        hint="Optional: leave empty to use direct connection"
      />

      <Separator />
      <p className="text-sm font-medium text-text-muted">SSL / TLS certificate</p>
      <div className="flex flex-col gap-4">
        <TextField
          label="SSL certificate file"
          value={sslCertFile}
          onChange={setSslCertFile}
          placeholder="/etc/ssl/client.crt"
          hint="Path to client-side certificate file."
        />
        <TextField
          label="SSL key file"
          value={sslKeyFile}
          onChange={setSslKeyFile}
          placeholder="/etc/ssl/client.key"
          hint="Path to client private key file."
        />
        {sslKeyFile && (
          <Field label="SSL key password">
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={sslKeyPassword}
                onChange={(e) => setSslKeyPassword(e.target.value)}
              />
            )}
          </Field>
        )}
      </div>

      <Separator />
      <Field label="Authentication">
        {(id) => (
          <Select
            value={String(authType)}
            onValueChange={(v) => {
              setAuthType(Number(v));
              setAuthUsername("");
              setAuthPassword("");
            }}
          >
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">None</SelectItem>
              <SelectItem value="1">Basic (username / password)</SelectItem>
              <SelectItem value="2">NTLM (Windows)</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      {authType > 0 && (
        <AuthCredentialFields
          username={authUsername}
          onUsernameChange={setAuthUsername}
          password={authPassword}
          onPasswordChange={setAuthPassword}
        />
      )}

      <Separator />
      <SwitchRow
        checked={regexEnabled}
        onChange={setRegexEnabled}
        label="Apply regex to response body (preprocessing)"
      />
      {regexEnabled && (
        <RegexPreprocessingFields
          regexPattern={regexPattern}
          onRegexPatternChange={setRegexPattern}
          regexOutput={regexOutput}
          onRegexOutputChange={setRegexOutput}
          regexNoMatch={regexNoMatch}
          onRegexNoMatchChange={setRegexNoMatch}
        />
      )}

      <Separator />
      <div className="flex flex-col gap-2">
        <SwitchRow checked={convertToJson} onChange={setConvertToJson} label="Convert to JSON" />
        <SwitchRow checked={allowTraps} onChange={setAllowTraps} label="Enable trapping" />
        <EnabledSwitch value={enabled} onChange={setEnabled} />
        <TeamTagSwitch value={common.applyTeamTag} onChange={common.setApplyTeamTag} />
      </div>

      <Separator />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        units={common.units}
        setUnits={common.setUnits}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
      />

      {!bulkMode && (
        <TriggerToggleFields
          valueType={valueType}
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

      {bulkResults.length > 0 && <BulkResults results={bulkResults} label="Bulk item add" />}

      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Adding…
            </>
          ) : bulkMode ? (
            "Add to all hosts"
          ) : (
            "Add item"
          )}
        </Button>
      </div>

      <InlineItemsList hostname={hostname} skip={bulkMode} />
    </div>
  );
};
