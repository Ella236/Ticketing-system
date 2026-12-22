export const detectionSeverity: Record<string, "Critical" | "High" | "Medium"> = {
  dep_fail: "High",
  wd_fail: "High",
  dup_txn: "Medium",
  reversal_fail: "High",
  transfer_fail: "High",
  loan_disb: "High",
  loan_repay: "High",
  interest: "Medium",
  journal: "Critical",
  gl_post: "Critical",
  trial: "Critical",
  suspense: "Medium",
  eod: "Critical",
  mobile_sync: "Medium",
  sms: "Medium",
  audit: "Critical",
  vault: "High",
  till: "Medium",
};

export const applicationIds = ["core", "portal", "mobile", "teller", "reports", "sms"];
