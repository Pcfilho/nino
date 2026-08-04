# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| --------------------------- | --------------------- | ----------------------------------------- |
| `needs-triage`               | `needs-triage`         | Maintainer needs to evaluate this issue   |
| `needs-info`                 | `needs-info`           | Waiting on reporter for more information  |
| `ready-for-agent`            | `ready-for-agent`      | Fully specified, ready for an AFK agent   |
| `ready-for-human`            | `ready-for-human`      | Requires human implementation             |
| `wontfix`                    | `wontfix`              | Will not be actioned                      |

All five labels exist in the repo (created 2026-07-02). Other labels are **classification only**:
`area:*`, `type:*`, `v3`, `icebox`, `manual-paulo`, `sprint-log`. Priority/estimate/status labels
(`p0-p3`, `est:*`, `status:*`) were **deleted** — that data lives exclusively in the Project board
fields (see `docs/agents/github-workflow.md`, "Fonte de verdade: board-only"). Never recreate them.

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the right-hand column to match whatever vocabulary you actually use.
