import { explainItemKey, explainTriggerExpression } from "../app/zabbixKeyGlossary";

describe("explainTriggerExpression", () => {
  it("explains a plain comparison", () => {
    expect(explainTriggerExpression("last(/{HOST}/system.cpu.load)>5")).toBe(
      "Fires when the most recent value of CPU load average is greater than 5",
    );
  });

  it("explains nodata with its period", () => {
    expect(explainTriggerExpression("nodata(/{HOST}/agent.ping,5m)=1")).toBe(
      'Fires when "Whether the Zabbix agent on this host is alive and responding" has reported no data for 5m',
    );
  });

  it("keeps commas inside the key's brackets together and reads the time window", () => {
    expect(explainTriggerExpression("min(/web-01/vfs.fs.size[/var,pfree],5m)<10")).toBe(
      "Fires when the minimum value of Percentage of free space on /var over the last 5m is less than 10",
    );
  });

  it("names a user macro instead of treating it as a number", () => {
    expect(
      explainTriggerExpression(
        'min(/h/vfs.fs.size[/var,pfree],5m)<{$VFS.FS.PFREE.MIN.CRIT:"/var"}',
      ),
    ).toBe(
      'Fires when the minimum value of Percentage of free space on /var over the last 5m is less than the macro {$VFS.FS.PFREE.MIN.CRIT:"/var"}',
    );
  });

  it("handles a host name with spaces", () => {
    expect(explainTriggerExpression("last(/Linux by Zabbix agent/system.cpu.num)>1")).toBe(
      "Fires when the most recent value of Number of CPUs is greater than 1",
    );
  });

  it("explains conditions joined with and", () => {
    expect(
      explainTriggerExpression(
        "last(/h/system.swap.size[,pfree])<{$SWAP.PFREE.MIN.WARN} and last(/h/system.swap.size[,total])>0",
      ),
    ).toBe(
      "Fires when the most recent value of Percentage of free swap space is less than the macro {$SWAP.PFREE.MIN.WARN} and the most recent value of Total swap size is greater than 0",
    );
  });

  it("keeps parenthesised groups", () => {
    expect(
      explainTriggerExpression(
        "(last(/h/agent.ping)=0 or last(/h/system.uptime)<600) and last(/h/system.cpu.num)>1",
      ),
    ).toBe(
      "Fires when (the most recent value of Whether the Zabbix agent on this host is alive and responding equals 0 or the most recent value of How long the system has been running since its last reboot is less than 600) and the most recent value of Number of CPUs is greater than 1",
    );
  });

  it("reads the Nth most recent value and a count window", () => {
    expect(explainTriggerExpression("last(/h/system.uptime,#2)<600")).toBe(
      "Fires when the 2nd most recent value of How long the system has been running since its last reboot is less than 600",
    );
    expect(explainTriggerExpression("avg(/h/system.cpu.util,#3)>90")).toBe(
      "Fires when the average value of CPU utilization over the last 3 values is greater than 90",
    );
  });

  it("explains this portal's own text triggers, positive and negative", () => {
    expect(explainTriggerExpression('find(/h/log.file,,"like","error")=1')).toBe(
      'Fires when the latest value of "log.file" contains "error"',
    );
    expect(explainTriggerExpression('find(/h/log.file,,"like","error")=0')).toBe(
      'Fires when the latest value of "log.file" does not contain "error"',
    );
  });

  it("explains the classic (pre-6.2) syntax", () => {
    expect(explainTriggerExpression("{web-01:system.cpu.load[all,avg1].last()}>5")).toBe(
      "Fires when the most recent value of 1-minute average CPU load is greater than 5",
    );
    expect(explainTriggerExpression("{web-01:system.cpu.util.avg(5m)}>90")).toBe(
      "Fires when the average value of CPU utilization over the last 5m is greater than 90",
    );
  });

  it("quotes an unknown key as written instead of guessing", () => {
    expect(explainTriggerExpression("last(/h/custom.metric)>3")).toBe(
      'Fires when the most recent value of "custom.metric" is greater than 3',
    );
  });

  it("returns nothing for shapes it does not understand", () => {
    expect(explainTriggerExpression("last(/h/a)/last(/h/b)>3")).toBeUndefined();
    expect(explainTriggerExpression("not last(/h/agent.ping)=1")).toBeUndefined();
    expect(
      explainTriggerExpression("last(/h/agent.ping)=0 and length(last(/h/x))>0"),
    ).toBeUndefined();
    expect(explainTriggerExpression("nodata(/h/agent.ping,5m)>1")).toBeUndefined();
    expect(explainTriggerExpression("")).toBeUndefined();
  });
});

describe("explainItemKey additions", () => {
  it("explains common template keys", () => {
    expect(explainItemKey("system.cpu.util")).toBe("CPU utilization");
    expect(explainItemKey("system.cpu.util[,iowait]")).toBe("CPU iowait utilization");
    expect(explainItemKey("system.swap.size[,pfree]")).toBe("Percentage of free swap space");
    expect(explainItemKey("vfs.fs.inode[/,pused]")).toBe("Percentage of used inodes on /");
    expect(explainItemKey("net.if.total[eth0]")).toBe(
      "Total (incoming and outgoing) network traffic on interface eth0",
    );
  });
});
