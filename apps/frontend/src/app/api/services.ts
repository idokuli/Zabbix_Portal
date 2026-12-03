import { apiFetch } from "./fetch";

// Only what the alert-rule dialog still uses ("service" rules pick a health monitor).
export const servicesApi = {
  listHealthMonitors: (hostid?: string) =>
    apiFetch<{
      monitors: Array<{
        itemid: string;
        name: string;
        host: string;
        hostid: string;
        url: string;
        expected: string;
        running: boolean;
        working: boolean;
        last_value: string | null;
        last_check: number | null;
        proc_itemid: string | null;
        has_proc_check: boolean;
      }>;
    }>(`/health-monitors${hostid ? `?hostid=${hostid}` : ""}`),
};
