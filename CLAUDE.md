@AGENTS.md

# CutPlan Studio

Furniture configurator for flat-pack ordering in Dhaka. A customer designs a cabinet, table, kitchen or home layout. The app calculates boards, cut lists, cutting sheets and drawings.

## Read first

1. **[docs/TASKS.md](docs/TASKS.md)**: current state, pending tasks, completed work and rules that must stay true. Read it before starting any task.
2. [docs/HISTORY.md](docs/HISTORY.md): everything that happened, in date order, with what is left. Read it once if you are new to the project.
3. [docs/reference-study/tracker.md](docs/reference-study/tracker.md): decisions and results behind the click editor and templates. It is long, so search it instead of reading all of it.
4. [DESIGN.md](DESIGN.md) before changing how anything looks, and [PRODUCT.md](PRODUCT.md) for the product's purpose.
5. [docs/README.md](docs/README.md) for older history. Its "latest" labels are out of date.

## Keep the record current

When you finish, postpone or discover work, update `docs/TASKS.md` in the same change: the task's status, the commits, the test result and one line in the session log. Put design decisions in the tracker.

## History in short

- **October 2026:** 22 numbered phases built the base app: drafts, sign-in, cloud projects, catalog, calculator, quotes and production review. Launch and manufacturing are not approved.
- **December 2026:** 72 reference-based templates, built-in cabinets, Home and Kitchen (pull requests 1 and 2).
- **23 December 2026:** the click editor replaced the long form for cabinets (pull request 3). Pick a part, click a space, adjust it in place. The old form is under **Advanced**.
- **28 December 2026:** floor plan import, 3D home and whole-home export (pull request 5), then one look for the whole app (T-16).

## Ask the owner before you

- apply a migration or change any hosted database;
- push, open a pull request or merge. **Merging into `main` deploys the live site;**
- upgrade a main dependency such as Next.js, or change `ENGINE_VERSION`.

Before touching a database, confirm it is CutPlan's. The owner's Supabase account also holds a different app, `360-material-library`. See T-01 and T-02 in the task record.

## Never commit

- `.env.local`, credentials or customer data. The GitHub repository is public.
- The owner's local folders and files: `Referances/`, `exports/`, `outputs/`, `cutplan-studio-main.zip`. Do not delete them either.

## Commands

| Purpose | Command |
| --- | --- |
| Run the app at http://127.0.0.1:3100 | `npm run dev` |
| Unit tests | `npm run test:unit` |
| Types and lint | `npm run typecheck`, `npm run lint` |
| Production build | `npm run build` |
| Browser tests (installed Chrome) | `npm run test:e2e`, or `npx playwright test <name>` for one file |

- `npm run build` stops with `SecurityFatalError` when the installed Next.js has a known security problem. Tell the owner, then run it again.
- 27 browser tests are known failures (T-05). A failure outside that list is new.
- `npm run check:docs` fails on a checkout without the reference videos (T-08).
- Tests need Node.js 24 or newer. They import TypeScript files directly.

## Working on cabinets

- Click edits belong in `src/lib/furniture/cabinet-actions.ts`. Screens call them and never build a design themselves.
- The workspace is in `src/components/furniture/studio/`, and its 3D scene is `src/components/three/studio-scene.ts`.
- A new saved option needs the calculator's allowlist, a new migration and a test. Otherwise cloud saves are rejected.
- The full file map and rules are in `docs/TASKS.md`.
