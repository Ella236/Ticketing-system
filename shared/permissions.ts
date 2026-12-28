export const DEFAULT_PERMISSIONS = {
  tickets: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "Edit" },
  modules: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
  notes: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
  reports: { Owner: "Modify", Admin: "Modify", User: "View", Reporter: "View" },
  members: { Owner: "Modify", Admin: "Modify", User: "View", Reporter: "View" },
  files: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "Edit" },
  // Working in a credit union's core banking: View opens nothing, Edit looks
  // (monitor and trace), Modify changes. A Reporter never gets in, whatever is set.
  coreBanking: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
} as const;

export type PermissionArea = keyof typeof DEFAULT_PERMISSIONS;
