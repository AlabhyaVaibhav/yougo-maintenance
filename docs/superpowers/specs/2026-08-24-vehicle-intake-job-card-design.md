# Vehicle Intake & Job Card System — Design Spec

Date: 2026-08-24
Status: Approved (POC scope)

## Context

YouGo Mobility (Kolkata) is building a fleet management system, in collaboration
with Sharad, spanning four pillars: vehicle management, driver management,
kilometer tracking, and vehicle maintenance. This spec covers the **first POC**:
a vehicle intake and workshop job-card system.

## Goals (POC scope)

- Identify an incoming vehicle by scanning a QR code.
- Record a structured inspection (checklist, notes, photos, odometer reading).
- Let the Workshop Manager turn an inspection into a job card broken into
  individual tasks, each assigned to a specific technician.
- Let technicians see and update the status of only their own assigned tasks.
- Track parts/labor cost per task, entered by the Workshop Manager.

## Non-goals (deferred to later iterations)

- External customer vehicles (POC covers YouGo's own fleet only; the data
  model should not actively block adding this later, but no UI/flow for it
  now).
- Driver management, broader km tracking beyond the intake odometer reading,
  and scheduled/preventive maintenance planning — separate pillars, separate
  specs.
- Offline-first support for poor shop-floor connectivity (see "Approaches
  considered" below).
- Integration with the existing gomygps.in GPS tracking platform.
- Notifications (push/SMS/email) to technicians when assigned a task.

## Roles

| Role | Permissions |
|---|---|
| Intake/Inspector | Scan vehicle QR to create an intake record; run the inspection (checklist, notes, photos, odometer) |
| Workshop Manager | View inspections; create job cards; break into tasks; assign tasks to technicians; enter/edit task cost (parts + labor); monitor all job cards; close completed job cards |
| Technician | View only their own assigned tasks; update task status (pending → in progress → done) |

One person may hold multiple roles (e.g. the same staff member could be both
Intake/Inspector and a Technician), but permissions are role-based, not
person-based.

## Data model (core entities)

- **vehicles** — `id`, `registration_number`, `model`, `qr_code_value`, `created_at`
- **profiles** — `id`, `name`, `role` (`intake_inspector` | `workshop_manager` | `technician`), contact info
- **intakes** — `id`, `vehicle_id`, `scanned_by` (profile), `odometer_km`, `arrived_at`
- **inspections** — `id`, `intake_id`, `inspector_id`, `notes`, `created_at`
- **inspection_checklist_items** — `id`, `inspection_id`, `item_name`, `status` (`ok` | `issue`), `notes`
- **inspection_photos** — `id`, `inspection_id`, `url`
- **job_cards** — `id`, `intake_id`, `created_by` (workshop manager), `status` (`open` | `in_progress` | `completed` | `closed`), `created_at`
- **job_card_tasks** — `id`, `job_card_id`, `description`, `assigned_to` (technician profile), `status` (`pending` | `in_progress` | `done`), `parts_cost`, `labor_cost`, `updated_at`

Task total cost = `parts_cost + labor_cost`. Job card total cost = sum of its
tasks' total costs.

**Assumption (flag for review):** cost fields are a single editable
parts/labor pair per task, filled in and adjustable by the Workshop Manager
at any point in the task's lifecycle (e.g. estimated when assigning, refined
once work is done) — there are not separate "estimated" and "actual" cost
fields. If Sharad wants estimate-vs-actual tracked separately, that's a small
schema addition (two pairs of fields instead of one) and can be adjusted
before implementation.

## Workflow

1. Intake/Inspector scans the vehicle's QR code → creates an `intake` record
   (vehicle identified, odometer captured, arrival timestamp).
2. Same person runs the inspection: structured checklist + free-text notes +
   photos → `inspection` record linked to the intake.
3. Workshop Manager reviews the inspection, creates a `job_card` linked to
   the intake, and adds tasks — each with a description, an assigned
   technician, and parts/labor cost.
4. Each Technician logs in and sees only tasks assigned to them; they update
   status as work progresses (pending → in progress → done).
5. Once all tasks on a job card are done, the Workshop Manager reviews and
   closes the job card.

## Architecture

Single Next.js (App Router, TypeScript) application serving two responsive
surfaces from one codebase:

- An installable PWA view for Intake/Inspector and Technician roles, used on
  phones/tablets on the shop floor.
- A dashboard view for the Workshop Manager, used primarily on desktop.

Supabase provides Postgres (data), Auth (login + role stored on `profiles`),
and Storage (inspection photos). `next-pwa`/Serwist provides installability.
QR scanning uses the device camera via a browser-based QR library
(`html5-qrcode`) — no native app build required. Hosted on Vercel (app) +
Supabase (backend services).

### Approaches considered

- **Chosen:** Single Next.js app + Supabase, as above. Fastest path to a
  working POC that still extends naturally into the full fleet system.
- **Rejected (for now):** Split offline-first PWA (Vite + IndexedDB sync
  queue) and separate dashboard behind a shared API. More resilient to poor
  shop-floor connectivity, but more infrastructure than a POC justifies —
  revisit if connectivity turns out to be a real problem in practice.
- **Rejected:** No-code prototype (Airtable/Retool) to validate the workflow
  before writing real code. Fastest sanity check, but can't do camera-based
  QR scanning and is throwaway — this system is meant to become the real
  fleet management app, not be discarded.

## Error handling

- QR scan failure or unrecognized code → fall back to manual vehicle
  search/select.
- Camera permission denied → fall back to manual entry; checklist and notes
  still work, photos are skipped.
- Network flakiness on shop floor → optimistic UI with retry-on-failure for
  form submissions. No full offline queue in this POC (see "Approaches
  considered").

## Testing

- Unit tests for core state-transition logic (task status transitions, job
  card completion/closure rules, cost totals).
- One Playwright end-to-end happy-path test: scan → inspect → create job
  card → assign tasks → complete tasks → close job card.

## Open questions for Sharad / future iterations

- Should cost tracking distinguish estimated vs. actual cost, or is a single
  editable figure per task sufficient? (Current assumption: single figure,
  see above.)
- What should the structured inspection checklist actually contain
  (item list) for YouGo's vehicle types?
- When this extends to external customer vehicles, do job cards need
  customer-facing status visibility (e.g. a tracking link)?
