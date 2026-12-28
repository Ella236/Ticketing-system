# Core banking console

Support works in a credit union's core banking from IssueDesk, without a sign-in at the credit
union. The page is **Monitoring › Core banking**.

## What it does

| Tab | What it shows or does |
|---|---|
| Overview | The credit union's day: what needs attention, entries by channel, sign-ins, errors, end of day |
| Entries | Every money entry, from the counter, mobile bankers and journals, in one list |
| Trace | The whole story of one entry: who entered it, who approved it, the ledger lines, the messages sent |
| Audit trail | The credit union's own audit trail, searchable |
| Usage & errors | Who uses the application, which screens, which errors, how fast the server answers |
| Mobile bankers | Each banker's day, what waits for approval, what was recorded on the phones |
| Fixes | Users (unlock, reset password, sign out, activate, deactivate), products, settings, reversing a receipt or a journal, the approval queue |
| Open the app | A link that opens the credit union's own application already signed in as support |
| Access log | Administrators only: every session opened from here and every change sent |

## Two kinds of session

**Looking** opens by itself for anyone whose permission reaches core banking. It lasts eight
hours and can only read (and run reports). Nothing it does changes the credit union's data.

**Changing** is opened with **Make a change**. It asks for:

1. a ticket: one of the credit union's open tickets, or the number of any other open ticket;
2. a reason of ten characters or more;
3. your IssueDesk password, again.

It lasts one hour and cannot be made longer. While it is open, the session works at the credit
union as its support user with the rights of a full administrator, at every branch. Every change
it sends is written in three places: the credit union's own record (Settings › Support access,
and its audit trail, with your name and the ticket number), an internal note on the ticket, and
the audit log here.

A change-session may approve work it raised itself. That is what "full administrator everywhere"
means, and it is why the ticket, the reason and the password are asked for.

## Who may do what

Settings › Permissions has an area **Core Banking (credit unions)**:

| Level | Meaning |
|---|---|
| View | Cannot open the page |
| Edit | May look |
| Modify | May look and change |

The defaults: Owner and Admin may change, User may look, Reporter never. A Reporter cannot be
given access, whatever the setting says.

## What each credit union needs

In **Settings › Integrations**, on the credit union's row:

- **API address**: where its core banking server answers, for example `https://api.example-cu.org`.
- **Tenant name**: the name its server knows it by.
- **Application address** (optional): where its staff open the application. Needed only for
  **Open the app**.

On the credit union's server:

- the database update `0030` (support access);
- `QSS_TENANT_<ID>_ISSUEDESK_SECRET`: the credit union's secret from the Show secret button. It
  is the same secret that already signs its tickets;
- a user named `support` (or the name set in `QSS_TENANT_<ID>_SUPPORT_USER`). The session works
  as this user. If it is missing or deactivated, the credit union refuses and says so.

On this workspace's Convex deployment: `CORE_BANKING_MASTER_SECRET` (it already exists where
tickets from core banking work).

The credit union can switch support access off in its own Settings › Support access. Every open
session ends at once, and none can be opened until it is switched on again.

## How it is built

- The browser never holds a secret or a token of a credit union. `convex/cuAccess.ts` signs the
  request that opens a session, keeps the access token in the `cuSessions` table, and passes on
  what the page asked for.
- `read` passes on only GET requests, and POST to reports. `change` passes on POST, PUT, PATCH
  and DELETE, only through a change-session, and writes each one to `cuChanges`, the audit log
  and the ticket, whatever the answer was.
- Sign-in, password and support-session addresses of the credit union are closed to both.
- `shared/cuAccess.ts` holds the rules with no network in them (who may do what, which addresses
  are open, how a request is built). `shared/cuFixes.ts` turns a form into the request.
- The product and settings forms are not written by hand. `scripts/cu-forms.mjs` writes
  `shared/cuForms.ts` from the core banking API's own description:

  ```
  node scripts/cu-forms.mjs ../qss-backend/tests/contract/openapi.json
  ```

  Run it again when one of those routes changes in core banking. A field the script cannot show
  as a plain input is listed in the form's `skipped`, and a test fails while any is.

## Tests

```
node --test shared/cuAccess.test.ts shared/cuFixes.test.ts shared/coreBanking.test.ts
npm run typecheck
```

## Known limits

- IssueDesk has no second sign-in step. The password asked for when a change-session opens is the
  same one that signs in, so a stolen password can open one. Adding a second step to IssueDesk
  sign-in closes this.
- A new password set for a user is shown once and written nowhere. Give it by phone or in person.
- The lists show the first page the server gives (100 rows in most). Narrow the search for more.
