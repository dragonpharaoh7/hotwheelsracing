# Garage chat

`chat.json` holds the drivers' characters and their group chat. It is invented, and never touches results, points, records or the database.

- `cast`: one character per car number. `name` must match the driver's name on the site, or the character is hidden. `about` shows on the car's page. `win`, `good` and `bad` are lines the driver sends right after a race that is not in `races` yet.
- `cast.*.talk`: answers for the interviews on race pages. `win` (won), `up` (a good day), `down` (a bad day), and `off` (question and answer pairs about life off the track). The site picks who is interviewed and writes the first question from the result. Answers must fit any race, so never say what happened on track, and nothing that a later result could make untrue. Interviews show on past races too, so an answer about something that happened (Christmas, a fight, a new phone, a lost points lead) ends with the date it can be said from, like `["answer", "2026-12-26"]`. Every driver also needs answers with no date.
- `messages`: `t` is the time in US Eastern with its offset, `n` the car, `x` the text, `r` optional reactions. A message appears once its time has passed.
- `races`: the scored races the messages were written with. When a new race is scored, messages dated after it are dropped, so write new ones and add the race's id.

- `loops`: everyday conversations, two a day after the dated messages end or a new race drops them. Each line is minutes past midnight (US Eastern), car, text, optional reactions. They must be true whenever they come up, so no results, points or dates. 62 conversations last 31 days, then start over.

- `after`: talk about a race that isn't in `races` yet, one to three days later. {winner}, {last} and {track} are filled from the result. A driver who won or finished last never speaks in these.

Logan wants messages every day without spending tokens (2026-12-28), so nothing is scheduled. To freshen it, write more loops in one go.

Writing rules
- What a driver says about a result, a fight or the points must be true at the time it is posted.
- Short, like a real group chat. Each driver keeps the same habits. Nobody explains a joke.
- Drivers who share a real person's name do not speak and have no character: Kyle Busch, Jimmy Spencer and Jr., Tom Petty, Randy Lajoie, J.D. McDuffie, Kevin Grubb, Ricky Rudd, Chad Little Jr. and Sr., Heung-Min Son, Tom Elliott, Sterling Martin.
- Nothing about crime, illness, drink, romance or money.
