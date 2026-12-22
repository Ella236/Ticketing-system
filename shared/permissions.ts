export const DEFAULT_PERMISSIONS = {
  tickets: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "Edit" },
  modules: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
  notes: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
  reports: { Owner: "Modify", Admin: "Modify", User: "View", Reporter: "View" },
  members: { Owner: "Modify", Admin: "Modify", User: "View", Reporter: "View" },
  files: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "Edit" },
} as const;

export type PermissionArea = keyof typeof DEFAULT_PERMISSIONS;
