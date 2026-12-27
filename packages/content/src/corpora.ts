/**
 * Real-world corpora for stage 5 (PRD §10.4). Every item carries source,
 * licence, and attribution (§22.3); all V1 passages are written by us
 * (licence 'ours') so the licence audit is trivial. Passages are 40–400
 * chars. Stage-5 selection is by charProfile - selection, not injection.
 */

export type Domain =
  | 'general' | 'work_email' | 'prose'
  | 'code_js' | 'code_py' | 'code_ts' | 'code_sql'
  | 'terminal' | 'numbers' | 'data_entry' | 'punctuation_heavy' | 'chat';

export interface CorpusItem {
  text: string;
  domain: Domain;
  source: string;
  licence: 'ours' | 'public-domain' | 'CC0' | 'CC-BY';
  attribution: string | null;
}

const ours = (domain: Domain, texts: string[]): CorpusItem[] =>
  texts.map((text) => ({ text, domain, source: 'typing-trainer', licence: 'ours', attribution: null }));

export const CORPUS: readonly CorpusItem[] = [
  ...ours('general', [
    "I'll send the document over tomorrow morning, once the last section is reviewed.",
    'The meeting moved to Thursday at ten, so we have two extra days to prepare the draft.',
    'She left the keys with the neighbour and took the early train into the city.',
    'The forecast says rain all weekend, which means the repairs will have to wait.',
    'Please bring the receipts from the trip so we can sort out the expenses this week.',
    'The library closes at eight on weekdays, but the reading room stays open later.',
    'He wrote the address on the back of an envelope and promptly lost the envelope.',
    'The recipe calls for two cups of flour, a pinch of salt, and far more patience than I have.',
    'Traffic was light for a Monday, and the drive across town took barely twenty minutes.',
    'They repainted the hallway over the weekend; the whole floor still smells faintly of it.',
    'The kettle clicked off just as the doorbell rang, and neither of them got the attention it wanted.',
    'We took the coast road because the map said it was shorter, and the map was wrong.',
    'Leave the window open a little; the room gets stuffy once the oven has been on for an hour.',
    'My brother plays the same three songs on the piano, and somehow they keep getting better.',
    'The shop on the corner sells good bread before nine and nothing worth eating after ten.',
    'It took two people and a borrowed ladder to get the kite out of the tree.',
    'Every drawer in that kitchen has at least one key that opens nothing anybody can remember.',
    'She checked the timetable, checked her watch, and started to run.',
    'The new neighbours have a dog the size of a small pony and a cat that is clearly in charge.',
    'Nobody admits to finishing the milk, but the empty carton is always back in the fridge.',
    'If you water the plants on Sunday, they will forgive you for the rest of the week.',
    'The bus was late, the rain was early, and my umbrella was safe and dry at home.',
    'He keeps a list of good ideas in his pocket and a list of better ones on the back of it.',
    'They spent the afternoon building a shelf and the evening finding out why it leaned.',
    'The best seat in the cafe is by the window, two tables away from the coffee machine.',
    'A long walk will not solve the problem, but it usually makes the problem a sensible size.',
    'The museum is free on the first Sunday of the month, so go early or go on a Tuesday.',
    'I packed for cold weather, warm weather and rain, and then forgot my shoes.',
    'There were nine of us in the queue and only one person who knew what it was for.',
    'Turn left at the bakery, go past the blue door, and stop when you can smell the sea.',
    'The lights went out at seven, and by half past the whole street was sharing candles.',
    'We agreed to meet halfway, which turned out to be a petrol station with excellent soup.',
    'The clock in the hall runs ten minutes fast, and everyone has quietly agreed to believe it.',
    'Her handwriting is so neat that people keep asking which font it is.',
    'The trick with old bicycles is to listen to them; they always complain before they break.',
    'He learned to cook from his grandmother, who measured everything by eye and nothing by weight.',
    'The garden looked finished in June, and by August it had ideas of its own.',
    'Someone had labelled every box in the attic, and every label said the same thing: misc.',
    'The ferry leaves on the hour, unless the captain is talking to someone on the dock.',
    'It was the kind of quiet morning that makes you put the phone down and look outside.',
  ]),
  ...ours('work_email', [
    'Hi Sarah, just following up on our conversation from Tuesday. Could you review the latest version before Friday?',
    'Thanks for the quick turnaround. One small request: could we align the totals with the March report?',
    'Looping in Daniel, who owns the rollout schedule. Daniel, any concerns about the June date?',
    'Quick reminder that the survey closes at noon tomorrow. It takes about four minutes to complete.',
    'The client asked for a short summary of the changes, ideally one page, before the call on Monday.',
    'I have moved our check-in to 3:30 so it does not clash with the all-hands. Same link as usual.',
    'Attached is the revised proposal with the updated pricing. Sections two and five changed the most.',
    'No action needed on your side yet; I will follow up once legal signs off on the wording.',
    'Hi all, the review is moving to Wednesday at two. The agenda is unchanged, and the notes from last week are linked below.',
    'Thanks for flagging this. I can reproduce it on my side and should have a fix ready by the end of the day.',
    'Could you confirm the final headcount by Thursday? The venue needs a number before they can hold the room.',
    'I have added comments to the draft, mostly small things. The second section is the only one that needs a rethink.',
    'Just a heads up that I am out on Friday. Priya has the context and can approve anything urgent.',
    'We are close on the budget. If the travel line drops by ten percent, the rest of the plan works as written.',
    'Good news from the pilot: three of the four teams want to continue, and the fourth asked for a longer trial.',
    'Before we commit to a date, can someone check how long the last migration actually took?',
    'Sorry for the slow reply; the short answer is yes, and the longer answer is in the attached document.',
    'Please use the new template from Monday. The old one still works, but the totals no longer update.',
    'Happy to jump on a quick call if that is easier. Otherwise, a yes or no on the first question is enough for now.',
    'I would rather ship the smaller version this week than the complete version next month. Any objections?',
  ]),
  ...ours('prose', [
    'The tide went out slowly, uncovering a long ribbon of wet sand that held the sky like a mirror.',
    'By the third week the routine had settled into something almost comfortable, the way a coat softens with wear.',
    'The house at the end of the lane had been empty for years, though the garden behaved as if someone still cared.',
    'He read the letter twice, folded it carefully, and then stood for a long time at the window saying nothing.',
    'Winter arrived without ceremony that year, a grey morning like any other, except the puddles had turned to glass.',
    'What she remembered afterwards was not the argument but the silence that followed it, patient and enormous.',
    'The train crossed the river just after dawn, and for a moment the whole carriage was the colour of honey.',
    'There is a particular quiet that belongs to libraries and to snowfall, and the town that morning had both.',
    'The lighthouse had been dark for a decade, but the gulls still circled it at dusk as though waiting for the signal.',
    'Rain found the one loose tile on the roof and wrote its slow opinion on the ceiling below.',
    'She had a way of closing doors so gently that people only noticed later that she had gone.',
    'All summer the river ran low and green, and boys walked across it carrying their shoes.',
    'The old clockmaker trusted no machine he could not hear, and he could hear them all.',
    'Snow fell through the night without a sound, and in the morning every road was a rumour.',
    'He had spent forty years learning the names of trees, and in the end he preferred to simply sit beneath them.',
    'There was dust on the piano and a single clean space where someone had rested their hand.',
    'The market woke before the city did, with crates and lamps and voices still rough from sleep.',
    'From the hill you could see three villages and the thin white road that had made them quarrel.',
    'The photograph showed eleven people laughing at something just beyond the edge of the frame.',
    'Fog came in from the harbour each evening and returned the streets to the century before.',
    'The letters stopped in March, and by May nobody mentioned them, and that was how they knew.',
    'She sharpened the pencil, looked at the blank page, and sharpened the pencil again.',
    'Behind the theatre was an alley where the actors smoked and were, briefly, nobody at all.',
    'The bridge hummed in high wind, one long low note that the ferrymen used to tell the weather.',
    'Evening settled over the orchard, and the ladders leaned in the branches like patient visitors.',
    'He counted the stairs without meaning to, as he had every night since he was seven.',
    'The library smelled of rain and paper, and somewhere near the back a radiator was telling a long story.',
    'A lamp was still burning in the bakery, a small square of gold in the blue hour before the trams.',
    'Nothing in the valley moved quickly except the shadows of clouds, and even they seemed to pause at the church.',
    'What the map called a road was really an agreement between two hedges.',
    'The violin had crossed an ocean twice, and it still went flat whenever the wind turned east.',
    'They walked home the long way, saying little, each privately pleased that the other had not hurried.',
    'Morning came up grey and then silver and then, all at once, so bright that the whole street squinted.',
    'The house kept its secrets the way old houses do, in creaks, in draughts, and in one locked cupboard.',
    'By the time the kettle had boiled he had forgiven everyone, including the kettle.',
    'Every autumn the lake gave back something it had taken: an oar, a hat, a small red boat.',
  ]),
  ...ours('code_js', [
    'const user = await fetchUser(userId);\nif (!user) throw new Error("not found");',
    'const totals = orders.reduce((sum, o) => sum + o.amount, 0);',
    'export function debounce(fn, ms) {\n  let id;\n  return (...args) => {\n    clearTimeout(id);\n    id = setTimeout(() => fn(...args), ms);\n  };\n}',
    'const seen = new Set();\nfor (const item of items) {\n  if (seen.has(item.id)) continue;\n  seen.add(item.id);\n}',
    'window.addEventListener("resize", () => {\n  layout.update({ width: window.innerWidth });\n});',
    'const { data, error } = await supabase.from("sessions").select("*").eq("user_id", uid);',
    'const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));',
    'const unique = [...new Set(tags.map((t) => t.trim().toLowerCase()))];',
    'try {',
    '  await save(draft);',
    '} catch (err) {',
    '  console.error("save failed", err);',
    '}',
    'const { name, email = "none" } = props.user ?? {};',
    'button.addEventListener("click", () => setOpen((prev) => !prev));',
    'const byDate = items.sort((a, b) => b.createdAt - a.createdAt);',
    'for (const [key, value] of Object.entries(config)) {',
    '  env[key] = String(value);',
    '}',
    'if (!res.ok) {',
    '  throw new Error(`Request failed: ${res.status}`);',
    '}',
  ]),
  ...ours('code_ts', [
    'interface Session {\n  id: string;\n  startedAt: number;\n  blocks: Block[];\n}',
    'function isDefined<T>(value: T | undefined): value is T {\n  return value !== undefined;\n}',
    'type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };',
    'const byId = new Map<string, User>(users.map((u) => [u.id, u]));',
    'export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));',
    'type Status = "idle" | "loading" | "done" | "error";',
    'export function first<T>(xs: readonly T[]): T | null {',
    '  return xs[0] ?? null;',
    '}',
    'const total: number = cart.items.reduce((n, i) => n + i.price * i.qty, 0);',
    'interface Props {',
    '  label: string;',
    '  onSelect?: (id: string) => void;',
    '}',
    'const isReady = (s: State): s is ReadyState => s.kind === "ready";',
    'export const routes = { home: "/", user: (id: string) => `/users/${id}` } as const;',
  ]),
  ...ours('code_py', [
    'def mean(xs):\n    return sum(xs) / len(xs) if xs else 0.0',
    'with open(path) as f:\n    rows = [line.strip().split(",") for line in f]',
    'scores = {name: compute(name) for name in names if name not in skip}',
    'class Point:\n    def __init__(self, x, y):\n        self.x = x\n        self.y = y',
    'for i, row in enumerate(rows):\n    if not row:\n        continue\n    process(row, index=i)',
    'names = sorted({user.name.strip().title() for user in users})',
    'def chunked(xs, n):',
    '    for i in range(0, len(xs), n):',
    '        yield xs[i:i + n]',
    'total = sum(line["price"] * line["qty"] for line in order["lines"])',
    'if __name__ == "__main__":',
    '    main(sys.argv[1:])',
    'result = {k: v for k, v in data.items() if v is not None}',
    'print(f"{done}/{total} files processed in {elapsed:.2f}s")',
  ]),
  ...ours('code_sql', [
    'select user_id, count(*) as sessions from sessions group by user_id order by sessions desc;',
    "update profiles set goal_wpm = 90 where id = '7f3a' and goal_wpm < 90;",
    'create index on session_blocks (session_id, ordinal);',
    'select s.id, b.wpm_net from sessions s join session_blocks b on b.session_id = s.id where b.kind =',
    'select date(created_at) as day, sum(total) from orders group by day order by day desc limit 30;',
    "insert into tags (name, slug) values ('Field notes', 'field-notes');",
    'delete from sessions where expires_at < now();',
    "select name, email from users where email like '%@example.com' order by name;",
  ]),
  ...ours('terminal', [
    'git checkout -b feature/authentication',
    'pnpm install && pnpm test --filter engine',
    'curl -s https://api.example.com/v1/status | jq .uptime',
    'docker compose up -d --build web worker',
    'grep -rn "TODO" src/ --include="*.ts" | wc -l',
    'tar -czf backup-2026-08.tar.gz ./data && mv backup-2026-08.tar.gz /mnt/archive/',
    'git commit -m "Fix rounding in totals" && git push origin main',
    'ls -la ~/projects | grep -v node_modules',
    'npm run build -- --mode production',
    'ssh deploy@10.0.4.12 "systemctl restart web"',
    'find . -name "*.log" -mtime +7 -delete',
    'git log --oneline --since="2 weeks ago" | head -20',
    'python3 -m venv .venv && source .venv/bin/activate',
    'chmod +x ./scripts/release.sh && ./scripts/release.sh --dry-run',
  ]),
  ...ours('numbers', [
    'Invoice 2026-0417 totals $1,249.99 including 8.875% tax; due by 2026-09-15.',
    'The server at 10.24.18.53 responded in 42 ms, down from 118 ms last week.',
    'Order 3 units at $18.50 and 12 units at $4.25 for a subtotal of $106.50.',
    'Flight 447 departs at 06:35, lands at 09:12, gate B24, seat 17C.',
    'Between 1998 and 2024 the population grew from 61,400 to 87,900, a rise of 43%.',
    'Room 214 holds 36 people, room 310 holds 85, and room 7 holds a broken printer.',
    'Add 250 g of flour, 125 ml of milk, and 2 eggs; bake at 180 for 25 to 30 minutes.',
    'The marathon starts at 07:15, and the cut-off is 6 hours 30 minutes, or 13:45.',
    'Version 4.12.3 fixed 18 bugs, closed 7 requests, and cut start-up from 2.8 s to 1.1 s.',
    'Call 555-0142 before 5:30 p.m., or 555-0199 after hours; quote order 60318.',
    'The mountain is 2,962 m high, and the last 400 m took us 1 hour and 50 minutes.',
    'Rent rose 3.5% to $1,840, while the electricity bill fell from $96.20 to $81.75.',
    'Page 47, line 12: replace 1,050 with 1,500, and update the total to 9,275.',
  ]),
  ...ours('data_entry', [
    'INV-2026-08471 SGD 1,284.50 +65 6123 4567',
    'REF: AC-2210-B; QTY: 144; UNIT: 3.75; TOTAL: 540.00',
    'Case 88-3921, filed 2026-03-08, status: OPEN, assignee: R. Ortega',
    'SKU 7745-XL, bin C-12, count 36, reorder at 12',
    'TXN 004417 2026-08-25 14:32 -82.45 GROCERY OAKFIELD',
    'PO-55102; VENDOR: 0387; NET 30; AMOUNT: 2,410.75; TAX: 192.86',
    'ID 90214, DOB 1988-11-02, ZONE 4, STATUS: ACTIVE, TIER: B',
    'BATCH 7731 / LINE 04 / QTY 1,250 / REJECT 13 / YIELD 98.96%',
    '2026-10-19 09:42 SITE-12 TEMP 21.4 HUM 48 PRESS 1013.2',
    'SHIP TO: UNIT 9, 44 HARBOUR RD; WEIGHT: 12.6 KG; BOXES: 3',
    'ACCT 5520-118; DEBIT 640.00; CREDIT 0.00; BAL 3,117.45',
  ]),
  ...ours('punctuation_heavy', [
    '"Wait - you\'re telling me it actually works?" she asked. "Define \'works\'," he said.',
    "It wasn't the plan (there was no plan); it was luck - plus, admittedly, three rewrites.",
    'The rules are simple: show up; do the work; don\'t argue with the referee - ever.',
    "Here's the odd part: the error occurs on Tuesdays - and only Tuesdays - at 9:14 a.m.",
    'She packed everything: maps, batteries, the "good" rope, and (of course) the cat.',
    'Three things matter here: the lock, the hinge, and - oddly enough - the paint.',
    '"Is it broken?" she asked. "Not broken," he said; "resting."',
    "Read the label (twice), shake the bottle, and don't - under any circumstances - tilt it.",
    "We'd planned for rain; we hadn't planned for hail, wind, frogs, or Uncle Pete's speech.",
    "\"If it's Tuesday,\" he muttered, \"then where's everybody gone?\" Nobody answered; nobody was there.",
    "It's not a bug, it's a feature; it's not late, it's 'fashionably scheduled'.",
    "Yes, it's true: the cat's name is Mr. Buttons; no, he won't answer to it.",
    "Who left the door open? Who's going to close it? And why - honestly - is there a goat?",
    "The menu offered: soup (hot), soup (cold), and \"today's surprise\" (also soup).",
    "\"Wait, wait, wait,\" she said. \"You've had the map this whole time?\"",
    "Bring a coat, a torch, two sandwiches, and - if there's room - the other sandwich.",
    "He'd say it's simple: measure twice, cut once, and blame the ruler.",
  ]),
  ...ours('chat', [
    'hey are we still on for tonight? i can be there by 7 if the trains behave',
    'lol no worries, it happens. send it over when you get a chance',
    'ok so update: the thing works now. no idea why. not touching it again',
    'can you grab milk on the way back? and maybe something for dinner idk',
    'omg the demo went so well?? they asked for a second meeting next week',
    'just got here, grabbing a table near the back. want me to order for you?',
    'wait which link? the first one is dead and the second one is a recipe for soup',
    'that is the best thing i have read all week, sending it to everyone i know',
    'running ten min late sorry!! save me some fries',
    'ok new plan, we skip the queue, eat first, and come back when it is quiet',
    'did you see the score?? i looked away for two minutes and missed everything',
    'no rush at all, whenever you get a sec. it is more funny than urgent',
    'i set three alarms and slept through all of them, honestly impressive',
    'can we do sunday instead? saturday turned into a whole thing',
    'brb the dog has stolen a sock and he looks very proud of it',
    'haha yes exactly that. same energy as the time you got lost in the car park',
    'gg, one more round? i was just warming up and i need to redeem myself',
    'pretty sure i left my charger at yours, black one with tape on it',
    'good luck today! you know this stuff, just take it slow at the start',
  ]),
];

export interface CharProfile {
  /** Set of characters the passage contains. */
  chars: Set<string>;
  /** Bigram counts within the passage. */
  bigrams: Map<string, number>;
  length: number;
}

export function charProfile(text: string): CharProfile {
  const chars = new Set<string>();
  const bigrams = new Map<string, number>();
  for (let i = 0; i < text.length; i++) {
    chars.add(text[i]!);
    if (i > 0) {
      const bg = text[i - 1]! + text[i]!;
      bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
    }
  }
  return { chars, bigrams, length: text.length };
}

export function corpusByDomain(domain: Domain): CorpusItem[] {
  return CORPUS.filter((c) => c.domain === domain);
}

// --- Typing Profiles (PRD §3.4, §10.4 domain mixes) -----------------------

export type TypingProfileId =
  | 'developer' | 'writer' | 'student' | 'office' | 'data_entry' | 'gamer' | 'competitive';

export const PROFILE_MIX: Record<TypingProfileId, Partial<Record<Domain, number>>> = {
  developer: { code_ts: 0.20, code_js: 0.15, code_py: 0.05, code_sql: 0.05, terminal: 0.15, general: 0.20, punctuation_heavy: 0.10, numbers: 0.10 },
  writer: { prose: 0.50, general: 0.25, punctuation_heavy: 0.20, numbers: 0.05 },
  student: { prose: 0.35, general: 0.30, punctuation_heavy: 0.20, numbers: 0.15 },
  office: { work_email: 0.45, general: 0.25, numbers: 0.20, punctuation_heavy: 0.10 },
  data_entry: { data_entry: 0.50, numbers: 0.35, general: 0.15 },
  gamer: { chat: 0.45, general: 0.35, punctuation_heavy: 0.20 },
  competitive: { prose: 0.40, general: 0.40, punctuation_heavy: 0.20 },
};
