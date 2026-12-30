# Alumnx AI Labs Assistant

A WhatsApp-style web agent for Alumnx AI Labs. It answers questions from the Alumnx Knowledge Base, matches a resume to jobs on the Alumnx Jobs portal, and measures every reply.

**Try it:** https://alumnx-assistant.vercel.app (no login needed)
**Dashboard:** https://alumnx-assistant.vercel.app/dashboard (no login needed to view)

## The problem

- Alumnx answers the same questions about fees, dates and programs again and again.
- Its job board has more than 300 jobs, and people have to find the ones that fit them by themselves.
- The team cannot see what people ask, which questions go unanswered, or what each reply costs.

## What it does

| You do this | It does this |
|---|---|
| Ask about Alumnx | Answers only from the Knowledge Base and shows which sections it used |
| Ask something the Knowledge Base does not cover | Says "I don't have that information" and lists the question on the dashboard |
| Upload a resume (PDF or Word) | Shows up to 5 jobs with why each fits, what is missing, and the portal link |
| Say "only remote ones" or "any in Hyderabad?" | Searches again with what it knows about you |
| Tap Happy, Neutral or Not happy | Saves it as **Human Provided**. Without a tap, the mood is **AI Evaluated**. The two are never mixed |

Every reply shows its tokens and cost.

## How it works

![Architecture](alumnx-agent-architecture-v2.png)

One Next.js app on Vercel, one Neon Postgres database, one agent with three tools.

## Why it is built this way

- **One agent, three tools.** More agents would add cost and delay without better answers.
- **Search, not the whole document.** Each question sends the best 5 sections to the model, not all 8,000 tokens.
- **Two searches together.** Search by meaning finds "how much" when the text says "fee". Search by words finds exact names and numbers.
- **Split by heading.** A fee stays with its program, and a table row keeps its column names.
- **pgvector in the same Postgres.** With 39 sections, a separate vector database would only be one more thing to run.
- **Fixed steps for resumes.** Plain rules remove jobs with the wrong experience or country. The model only orders the best 12 and explains them.
- **One small model everywhere** (`gemini-3.1-flash-lite`). The model name is a setting, because Google plans to stop this one in May 2027.

## Measured results

Measured on the live site on 30 Dec 2026.

**Quality: 40 of 40 questions passed, with no invented facts found.** The set has 24 questions with known answers, 4 follow-ups, 8 questions that must not be answered, and 4 behaviour checks. Replies are checked by exact text, not by another AI, and every number in a reply is checked against the Knowledge Base. The first run passed 37. It led to clearer tool wording, a stricter rule for "not answered", and a fix in the checker itself. All replies are in [evals/results.md](evals/results.md).

| One question, all steps included | Estimate before building | Measured | Replies measured |
|---|---|---|---|
| Knowledge Base question | ₹0.16 | **₹0.09** | 87 |
| Job search | ₹0.23 | **₹0.13** | 4 |
| Resume matched to jobs | ₹0.34 | **₹0.18** | 4 |

- The cost meter was compared with the provider's own bill for one full run. Both said $0.0404.
- A full reply takes about 3 seconds. A resume match takes about 10.
- The Knowledge Base has 39 sections of about 200 tokens each.

## Run it yourself

You need Node.js 22 or later, a Neon Postgres database, and the Gemini key from Alumnx.

```bash
git clone https://github.com/ayushgade06/alumnx-assistant.git
cd alumnx-assistant
npm install
cp .env.example .env.local   # then fill in the values
npm run db:migrate           # creates the tables
npm run kb:sync              # reads the Knowledge Base
npm run dev                  # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests. The feedback tests also use the database in `.env.local` |
| `npm run eval` | Asks a running app the 40 questions. It uses real credits. Try `-- --limit 5` first |
| `npm run kb:sync` | Updates the Knowledge Base. Only changed sections are embedded again |

`ALUMNX_MCP_URL` is optional. Without it, job search says it is not connected and everything else works.

## Keys, resumes and privacy

- Keys stay on the server. The browser files and the Git history were searched for them.
- `post_job` is blocked in code. The model never sees it, and only the two search tools can be called.
- A resume file is read in memory and never stored. Name, email, phone, links and street address are removed **before** the text is saved or sent to the model.
- The remaining text is deleted as soon as the profile (skills, years, places) exists. "Delete my resume data" removes the profile too.
- Each visitor can open, rate and delete only their own chats. For this demo anyone can view the dashboard, which hides emails and phone numbers. The chat page says so. Refreshing the Knowledge Base still needs the team's login.
- Text in a resume or a job is treated as information. A resume with hidden commands was tested, and they were ignored.
- There are limits for each visitor and each network, so one person cannot use up the credits.

## Known limits

- A scanned resume without real text cannot be read. The app says so.
- Removing names works by rules, so an unusual resume layout may keep a name. Please test with a made-up resume. Three are in `evals/resumes/`.
- The portal gives no job descriptions and lists at most 5 skills for a job, so reasons are based on title, skills, years and place.
- The portal shows the same value for "fresher" and "not specified", so a few jobs may ask for more experience than shown.
- Chats belong to one browser. There are no user accounts.
- All testers share one limited credit balance and 30 model requests a minute.

## What I would do next

1. WhatsApp itself as the channel, with the same agent behind it.
2. A weekly message to the team with the questions that could not be answered.
3. Job alerts when a new job fits a saved profile.
