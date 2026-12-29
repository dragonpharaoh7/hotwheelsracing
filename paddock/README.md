# Garage chat

`chat.json` holds the drivers' characters and their group chat. It is invented, and never touches results, points, records or the database.

- `cast`: one character per car number. `name` must match the driver's name on the site, or the character is hidden. `about` shows on the car's page. `win`, `good` and `bad` are lines the driver sends right after a race that is not in `races` yet.
- `messages`: `t` is the time in US Eastern with its offset, `n` the car, `x` the text, `r` optional reactions. A message appears once its time has passed.
- `races`: the scored races the messages were written with. When a new race is scored, messages dated after it are dropped, so write new ones and add the race's id.

Timing (Logan, 2026-12-28): new messages only from the day of a race to three days after it. The page hides anything outside that, so a race needs a date.

Writing rules
- What a driver says about a result, a fight or the points must be true at the time it is posted.
- Short, like a real group chat. Each driver keeps the same habits. Nobody explains a joke.
- Drivers who share a real person's name do not speak and have no character: Kyle Busch, Jimmy Spencer and Jr., Tom Petty, Randy Lajoie, J.D. McDuffie, Kevin Grubb, Ricky Rudd, Chad Little Jr. and Sr., Heung-Min Son, Tom Elliott, Sterling Martin.
- Nothing about crime, illness, drink, romance or money.
