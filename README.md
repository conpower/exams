# Exam editor

A small typed-essay exam system for locked-down iPads. Runs on Cloudflare Workers and D1.

- Students open a private link (`/e/<token>`): a plain editor with paste blocked, optional accent buttons, autosave every 5 seconds, a server-controlled timer and auto-submit.
- Teachers use `/teacher`: create exams, add students (one link each), watch live status, reopen a student for 15 minutes, print all scripts (then Save as PDF).
- Every save is kept as a snapshot in the `saves` table. Paste attempts and page switches are counted per student.

## Deploy (about 15 minutes)

1. Put this folder in a GitHub repo.
2. Install Node, then in the folder run `npm install` and `npx wrangler login`.
3. Create the database: `npx wrangler d1 create exam-db --location weur` (Western Europe). Copy the `database_id` it prints into `wrangler.toml`.
4. Create the tables: `npm run db:remote`
5. Set the teacher password: `npx wrangler secret put ADMIN_KEY` (choose a long one).
6. Deploy: `npm run deploy`. Cloudflare gives you a `*.workers.dev` address. You can attach your own domain in the Cloudflare dashboard.
7. Optional auto-deploy from GitHub: in the Cloudflare dashboard go to Workers & Pages, open the Worker, then Settings, Builds, and connect the repo. Add the `ADMIN_KEY` secret there too.

Local testing: copy `.dev.vars.example` to `.dev.vars`, run `npm run db:local`, then `npm run dev`.

## Running an exam

1. Open `/teacher`, enter the admin key, create the exam (times use the teacher's browser clock, the server enforces them), add students.
2. Copy all links into a mail merge or onto cards, one per student.
3. Lock the iPads in Jamf: App Lock on Safari, web content filter allowing only your Worker domain, and the restrictions profile (autocorrect, predictive text, dictation, Writing Tools, screenshots, AirDrop off).
4. After the exam, use Print all scripts and Save as PDF.

## Known limits

- Plain text only in this version (paragraphs are kept, no bold or lists).
- The server decides open and close times. Saves are accepted for 20 seconds after closing, so the auto-submit can land.
- Paste blocking is in the page. The Jamf lock is what stops students leaving the page.
- The admin key is the only teacher protection. For stronger protection put Cloudflare Access in front of `/teacher*` and `/api/admin/*`.
- Delete old exams' data on a schedule that matches your school's data policy.
- Do a dry run with a few real iPads and hardware keyboards before relying on it.
