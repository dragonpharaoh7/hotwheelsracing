# Garage chat

`chat.json` holds the drivers' characters and their group chat. It is invented, and never touches results, points, records or the database.

- `cast`: one character per car number. `name` must match the driver's name on the site, or the character is hidden. `about` shows on the car's page. `win`, `good` and `bad` are lines the driver sends right after a race that is not in `races` yet.
- `cast.*.talk`: answers for the interviews on race pages. `win` (won), `up` (a good day), `down` (a bad day), and `off` (question and answer pairs about life off the track). The site picks who is interviewed and writes the first question from the result. Answers must fit any race, so never say what happened on track, and nothing that a later result could make untrue. Interviews show on past races too, so an answer about something that happened (Christmas, a fight, a new phone, a lost points lead) ends with the date it can be said from, like `["answer", "2026-12-26"]`. Every driver also needs answers with no date.
- `interviews`: interviews written for one race, by race id: `n` the car and `qa` its question and answer pairs. They show ahead of the ones the site picks. These may talk about what happened on track, but only what the race's notes and results say.
- `rep`: what a car or team is really known for, from Logan (2026-12-29), by car number and by exact team name. It shows as "Reputation" on their pages and is not invented, so only add what a league member has said. If a team is renamed, rename it here.
- `rep.ties`: cars known for working together (`ally`) or not getting along (`feud`), also only from what a league member has said. Each has `cars` (two or more numbers) or `team` (exact name), and a `text` that is true before any race. They show on a race’s page before it is run, when at least two of the cars are entered. `tracks` lists the track types a tie applies to; a race with no track set yet still shows it on its page.
- `messages`: `t` is the time in US Eastern with its offset, `n` the car, `x` the text, `r` optional reactions. A message appears once its time has passed.
- `races`: the scored races the messages were written with. When a new race is scored, messages dated after it are dropped, so write new ones and add the race's id.

- `loops`: everyday conversations, two a day after the dated messages end or a new race drops them. Each line is minutes past midnight (US Eastern), car, text, optional reactions. They must be true whenever they come up, so no results, points or dates. 93 conversations last about 46 days, then start over.

- `after`: talk about a race that isn't in `races` yet, one to three days later. {winner}, {last} and {track} are filled from the result. A driver who won or finished last never speaks in these.

## League office posts

Logan can post in the chat as the league office, with a passcode (Logan, 2026-12-30). Posts are in the database table `chat_posts` (db/league-office.sql), which anyone can read and only the passcode can write. The drivers' answers are not in this folder: they go in `replies.json` on the news branch, by post id, at the next news check:

    {"answers": {"12": [{"t": "2026-12-31T07:31:00-05:00", "n": "64", "x": "ELMO CAN EXPLAIN", "r": {"😂": 22}}]}}

- A post needs answers when its id isn't in `answers`. Write 3 to 8 short messages for each, by the drivers it is about first, then whoever would butt in. Drivers answer what was asked.
- `t` starts a few minutes after the answers are pushed, minutes apart. One late straggler hours later is fine. Never date an answer before now.
- All the writing rules below apply. A post is a league member talking, so what it says about the league can be taken as true, but it never changes results, points or rules, and a driver never claims it did.
- Keep every other post's answers in the file.

Logan wants messages every day without spending tokens (2026-12-28), so nothing is scheduled. To freshen it, write more loops in one go.

Writing rules
- What a driver says about a result, a fight or the points must be true at the time it is posted.
- Short, like a real group chat. Each driver keeps the same habits. Nobody explains a joke.
- Drivers who share a real person's name speak like everyone else (Logan, 2026-12-30: "we should make up quotes for real named drivers too"). They are Kyle Busch, Jimmy Spencer and Jr., Tom Petty, Randy Lajoie, J.D. McDuffie, Kevin Grubb, Ricky Rudd, Chad Little Jr. and Sr., Heung-Min Son, Tom Elliott, Sterling Martin. Write them as this league's toy car characters: nothing from the real person's life, career, family, catchphrases or opinions, and nothing that could pass for something the real person said. Some of the namesakes have died, so keep the 70 and the 54 gentle, with no wreck jokes. The 54 isn't racing, so it has no character yet.
- Every place that shows an invented quote carries the "made up for fun" line: race interviews, the chat, the Home chat card and car pages. Add it to any new place.
- Nothing about crime, illness, drink, romance or money. The one exception is the Grimace kidnapping investigation, which is Logan’s own storyline (2027-01-02). Keep it silly and open: nobody knows whether this is the real Grimace, and nobody finds out until Logan says so.
- Characters build on the real reputations in `rep`. They are habits, so a driver can joke about them any day, but never as something that happened in a particular race.
- Nobody knows whether the No. 13 or the No. 21 did the brake check, Logan included. Each blames the other. Never settle it.
- Bums in the Back is a real segment during the races that highlights slow cars, and drivers hate being on it. They can dread it, but never say who has been on it unless a league member did. The site also has a season list by that name (Standings, Form), worked out from finishes. It changes with every race, so a line can mention the list but not who is on it.
- One commentator hates the No. 35. Say only "one commentator" or "the commentator": it is a real person, so no name and nothing about who they are. The 7 and 35 get scrutiny for their shape. Never suggest cheating.
- The No. 13 won a race in the pre-merger era: three races in 2018, before Season 1, which count in driver records (Logan, 2026-12-29). Everyone loved it. Only the finishing order survives, so never add details of that race.
- The No. 33 is Red, and always has been. Nobody knows who Red is, and nobody finds out (Logan, 2026-12-30). Never reveal it.
