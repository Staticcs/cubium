# Economy simulation

Gold numbers per day, averaged over the last 30 of 180 days. The pot, yields, cuts, fees and upkeep are the game's own. Player behaviour is assumed: bots use all their energy every day, casual players log in about 1 day in 3, regulars 3 in 4, owners 4 in 5.

```
5000 players, 180 days. Averages cover the last 30 days.
scenario                          |   pot/day |  paid/day |  spent/day | Gold held | peak held | Gold/pt | bots | earned a day: bot casual regular owner | plots lapsed
Normal: 20% bots                  |   145,000 |   145,000 |   145,091 | 1,338,328 | 1,351,280 | 0.322 |  45% |   65    7   34   50 | 0
Bot flood: 60% bots               |   145,000 |   145,000 |   144,618 | 1,377,148 | 1,393,775 | 0.194 |  80% |   39    4   21   30 | 0
No bots                           |   145,000 |   145,000 |   145,098 | 1,126,597 | 1,138,030 | 0.479 |   0% |  NaN   11   52   73 | 0
80% of players leave on day 60    |    45,000 |    45,000 |    42,555 | 2,035,145 | 2,035,145 | 0.499 |  45% |   35    4   19   27 | 0
Hype spike x5 for 10 days         |    45,000 |    45,000 |    43,052 | 2,045,203 | 2,045,203 | 0.500 |  45% |   26    3   14   20 | 0
Small server: 100 players         |    22,500 |     8,749 |     8,769 |    85,183 |    91,337 | 1.000 |  46% |  201   23  105  156 | 0
Mid server: 1,000 players         |    45,000 |    45,000 |    45,401 |   433,533 |   605,491 | 0.506 |  45% |  122   13   64   93 | 0

For contrast, the same town with NO pot cap (1 Gold per point, unlimited):
Uncapped rewards                  |1,000,125,000 |   450,001 |   450,310 | 4,270,624 | 4,304,516 | 1.000 |  45% |  201   22  106  155 | 0
```
