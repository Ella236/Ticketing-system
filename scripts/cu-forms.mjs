// Writes shared/cuForms.ts: the forms the console uses to change a product or a
// setting at a credit union, taken from the core banking API's own description
// so that a form never offers a field the server would refuse.
//
//   node scripts/cu-forms.mjs <path to the core banking openapi.json>
//
// Run it again whenever the core banking API changes one of these routes.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CATALOGUE = [
  { id: "savings-products", group: "Products", title: "Savings products", list: "/v1/savings/products", method: "PATCH", path: "/v1/savings/products/{key}", send: "changed" },
  { id: "share-products", group: "Products", title: "Share products", list: "/v1/shares/products", method: "PATCH", path: "/v1/shares/products/{key}", send: "changed" },
  { id: "loan-products", group: "Products", title: "Loan products", list: "/v1/loans/products", method: "PUT", path: "/v1/loans/products/{key}", send: "whole" },
  { id: "deposit-products", group: "Products", title: "Time deposit products", list: "/v1/time-deposits/products", method: "PUT", path: "/v1/time-deposits/products/{key}", send: "whole" },
  { id: "cheques", group: "Settings", title: "Cheques", read: "/v1/cheques/settings", method: "PUT", path: "/v1/cheques/settings", send: "whole" },
  { id: "split-transactions", group: "Settings", title: "Split transactions", read: "/v1/organization/settings/split-transactions", method: "PUT", path: "/v1/organization/settings/split-transactions", send: "whole" },
  { id: "loan-threshold", group: "Settings", title: "Loan committee threshold", read: "/v1/organization/settings/loan-approval-threshold", method: "PUT", path: "/v1/organization/settings/loan-approval-threshold", send: "whole" },
  { id: "payroll", group: "Settings", title: "Payroll: PAYE and SSNIT", read: "/v1/payroll/settings", method: "PUT", path: "/v1/payroll/settings", send: "whole" },
  { id: "member-reminders", group: "Settings", title: "Member reminders", read: "/v1/member-reminders/settings", method: "PUT", path: "/v1/member-reminders/settings", send: "whole" },
  { id: "member-channels", group: "Settings", title: "Member channels", read: "/v1/member-channels/settings", method: "PUT", path: "/v1/member-channels/settings", send: "whole" },
  { id: "staff-watch", group: "Settings", title: "Staff watch", read: "/v1/staff-watch/settings", method: "PUT", path: "/v1/staff-watch/settings", send: "whole" },
];

const source = process.argv[2];
if (!source) {
  console.error("Give the path to the core banking openapi.json.");
  process.exit(2);
}
const spec = JSON.parse(readFileSync(source, "utf8"));
const schemas = spec.components.schemas;
const named = (schema) => (schema?.$ref ? schemas[schema.$ref.split("/").pop()] : schema);
const jsonOf = (part) => part?.content?.["application/json"]?.schema;

const UPPER = new Set(["gl", "wht", "paye", "ssnit", "sms", "pin", "otp", "id", "ussd", "lpp"]);
const label = (name) =>
  name
    .replace(/^is_/, "")
    .split("_")
    .map((word, index) => (UPPER.has(word) ? word.toUpperCase() : index === 0 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");

// The kinds a property may be, with "this or that" unfolded to any depth.
const kindsOf = (property) =>
  (property.anyOf ?? [property]).flatMap((option) => {
    const real = named(option);
    return real.anyOf ? kindsOf(real) : [real];
  });

// One property as an input, or null when a plain input cannot hold it.
function field(name, property, required, under) {
  const options = kindsOf(property);
  const nullable = options.some((option) => option.type === "null");
  const real = options.filter((option) => option.type !== "null");
  const types = new Set(real.map((option) => option.type));
  const base = { name, label: label(name), required, nullable, ...(under ? { under } : {}) };
  const help = (property.description ?? real.find((option) => option.description)?.description ?? "").trim();
  const withHelp = (extra) => ({ ...base, ...extra, ...(help ? { help } : {}) });
  const choices = real.find((option) => Array.isArray(option.enum))?.enum;
  if (choices && real.length === 1) return withHelp({ kind: "choice", choices: choices.map(String) });
  if (real.length === 1 && types.has("boolean")) return withHelp({ kind: "flag" });
  if (real.length === 1 && types.has("integer")) return withHelp({ kind: "whole" });
  if (types.has("number") && [...types].every((type) => type === "number" || type === "string"))
    return withHelp({ kind: "decimal" });
  if (real.length === 1 && types.has("string")) {
    const max = real[0].maxLength;
    return withHelp({ kind: "text", ...(max ? { max } : {}) });
  }
  if (real.length === 1 && types.has("array") && named(real[0].items)?.type === "string")
    return withHelp({ kind: "list" });
  return null;
}

const forms = CATALOGUE.map((entry) => {
  const route = entry.path.replace("{key}", "{code}");
  const operation = spec.paths[route]?.[entry.method.toLowerCase()];
  if (!operation) throw new Error(`${entry.method} ${route} is not in the API description.`);
  const body = named(jsonOf(operation.requestBody));
  if (!body?.properties) throw new Error(`${entry.method} ${route} takes no object.`);
  const fields = [];
  const skipped = [];
  // Sent back as it was read: the server refuses a save made over someone else's.
  const carries = [];
  const take = (object, under) => {
    const required = new Set(object.required ?? []);
    for (const [name, property] of Object.entries(object.properties)) {
      // The address names the product; a form must not offer to change it.
      if (entry.list && !under && name === "code") continue;
      if (!under && name === "revision") {
        carries.push(name);
        continue;
      }
      const inner = named(property);
      if (!under && inner?.properties) {
        take(inner, name);
        continue;
      }
      const made = field(name, property, required.has(name), under);
      if (made) fields.push(made);
      else skipped.push(label(name));
    }
  };
  take(body);
  // What a thing is called comes first, switches last; the rest keep the API's order.
  const place = (item) =>
    item.kind === "flag" ? 3 : item.name === "name" ? 0 : item.name === "description" ? 1 : 2;
  fields.sort((a, b) => place(a) - place(b));
  const readFrom = entry.list ?? entry.read;
  const answer = jsonOf(spec.paths[readFrom]?.get?.responses?.["200"]);
  if (!answer) throw new Error(`GET ${readFrom} is not in the API description.`);
  if (entry.list) {
    const item = named(answer.items ?? {});
    for (const need of ["code"])
      if (!item?.properties?.[need]) throw new Error(`${readFrom} items have no "${need}".`);
  }
  return {
    ...entry,
    summary: operation.summary ?? entry.title,
    ...(entry.list ? { key: "code" } : {}),
    carries,
    fields,
    skipped,
  };
});

const text = `// Generated by scripts/cu-forms.mjs from the core banking API description
// (version ${spec.info.version}). Do not edit by hand: run the script again.

export type FixField = {
  name: string;
  label: string;
  kind: "flag" | "whole" | "decimal" | "text" | "choice" | "list";
  required: boolean;
  nullable: boolean;
  choices?: string[];
  max?: number;
  help?: string;
  // The object of the request this field sits in, when not at the top.
  under?: string;
};

export type FixForm = {
  id: string;
  group: "Products" | "Settings";
  title: string;
  summary: string;
  // A list of things to pick one from (and the field that names each), or one object.
  list?: string;
  key?: string;
  read?: string;
  method: "PUT" | "PATCH";
  path: string;
  // "changed": only what was edited is sent. "whole": the server replaces all of it.
  send: "changed" | "whole";
  // Read and sent back unchanged, such as the revision that was opened.
  carries: string[];
  fields: FixField[];
  // What the server accepts here that a plain form cannot hold.
  skipped: string[];
};

export const FIX_FORMS: FixForm[] = ${JSON.stringify(forms, null, 2)};
`;
const target = resolve(dirname(fileURLToPath(import.meta.url)), "../shared/cuForms.ts");
writeFileSync(target, text);
console.log(`${forms.length} forms, ${forms.reduce((sum, form) => sum + form.fields.length, 0)} fields -> ${target}`);
for (const form of forms) if (form.skipped.length) console.log(`  ${form.id}: left out ${form.skipped.join(", ")}`);
