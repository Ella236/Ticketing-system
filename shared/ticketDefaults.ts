type Priority = "Low" | "Medium" | "High" | "Critical";

export const MODULES = [
  "Member",
  "Member Approval",
  "SMS Management",
  "Mobile Banking",
  "General Ledger",
  "Transaction",
  "Approval Center",
  "Till Management",
  "Vault Management",
  "Loan",
  "Protection Scheme",
  "Time Deposit",
  "Shares",
  "Savings",
  "Fees and Commission",
  "Deductions",
  "Limit Management",
  "Audit Trail",
  "User Management",
  "Settings",
  "Assets and Depreciation",
];

export const DEFAULT_SETTINGS = {
  sla: { Critical: 1, High: 2, Medium: 5, Low: 10 },
  replies: [
    {
      id: "r1",
      title: "Request more details",
      body: "Thanks for raising this. Could you share the exact steps, the account affected, and a screenshot of what you see?",
    },
    {
      id: "r2",
      title: "Fix deployed",
      body: "A fix has been deployed. Please try again and let us know if the issue persists.",
    },
    {
      id: "r3",
      title: "Waiting on another team",
      body: "We are waiting on input from another team and will update this ticket as soon as we hear back.",
    },
  ],
  tags: [
    "access",
    "compliance",
    "customer-impact",
    "export",
    "mobile",
    "performance",
    "regression",
  ],
  rules: [
    {
      id: "a1",
      field: "priority",
      value: "Critical",
      action: "tag",
      target: "customer-impact",
      enabled: true,
    },
    {
      id: "a2",
      field: "category",
      value: "Access / Login",
      action: "priority",
      target: "High",
      enabled: true,
    },
  ],
} as const;

export const RESPONSE_HOURS: Record<Priority, number> = {
  Critical: 1,
  High: 4,
  Medium: 8,
  Low: 24,
};
export const STARTER_STEPS: Record<string, string[]> = {
  Bug: ["Reproduce the problem", "Find the cause", "Fix and verify with the reporter"],
  "Access / Login": [
    "Confirm the member's identity",
    "Check role and approval status",
    "Restore access and confirm",
  ],
  Performance: ["Measure the slow step", "Find the bottleneck", "Confirm the improvement"],
  "Feature Request": [
    "Clarify the need with the reporter",
    "Estimate the work",
    "Decide and reply",
  ],
  Other: ["Clarify what is needed", "Agree next steps with the reporter"],
};

export function inferFromText(text: string, knownTags: readonly string[]) {
  const lower = text.toLowerCase();
  const category = /log ?in|password|access|locked out|permission|cannot reach|can't reach/.test(
    lower,
  )
    ? "Access / Login"
    : /slow|timeout|latency|late|performance|lag/.test(lower)
      ? "Performance"
      : /error|fail|bug|broken|crash|wrong|incorrect|mismatch|stuck/.test(lower)
        ? "Bug"
        : /feature|would like|could we|please add|request/.test(lower)
          ? "Feature Request"
          : undefined;
  const priority: Priority | undefined =
    /outage|is down|critical|urgent|all members|all users|production/.test(lower)
      ? "Critical"
      : /blocked|cannot|can't|fails|failing|asap|stuck/.test(lower)
        ? "High"
        : undefined;
  const hints: [RegExp, string][] = [
    [/\bsms\b/, "SMS Management"],
    [/\botp\b|mobile/, "Mobile Banking"],
    [/ledger/, "General Ledger"],
    [/\bloan/, "Loan"],
    [/\btill\b/, "Till Management"],
    [/vault/, "Vault Management"],
    [/fee|commission/, "Fees and Commission"],
  ];
  const module =
    [...MODULES]
      .sort((a, b) => b.length - a.length)
      .find((name) =>
        new RegExp(`\\b${name.toLowerCase().replace(/[^a-z ]/g, ".")}\\b`).test(lower),
      ) ?? hints.find(([pattern]) => pattern.test(lower))?.[1];
  return {
    category,
    priority,
    module,
    tags: knownTags.filter((tag) => lower.includes(tag.toLowerCase())),
  };
}
