/* Phone / journal content. Three optional explanation layers for each thing the player has seen in the world.
   Rule: say what the game actually runs. No invented statistics. */
export const LAYERS = [['everyday', 'Everyday'], ['student', 'Student'], ['engineer', 'Engineer']];
export const ENTRIES = [
  { id: 'welcome', title: 'Welcome to the neighbourhood', hint: '', always: true,
    everyday: 'A made-up Mumbai neighbourhood: a railway station, a busy road, chawls, chai and vada pav. Wander. Talk to people. Nothing here is compulsory.',
    student: 'Some things you meet here run real algorithms: routing, forecasting, signal control. They are optional, and each one explains itself in this phone when you meet it.',
    engineer: 'Everything runs in your browser from static files. No server, no account, nothing leaves your device. The AI parts are small, real implementations (Dijkstra, exhaustive search, least squares, a queue-based controller), not scripted outcomes.' },
  { id: 'dabba', title: 'Tiffin deliveries: which order?', hint: 'Look for the Tiffin Kitchen near the station.',
    everyday: 'A delivery round is a puzzle: five stops, many possible orders. A good order wastes the least walking. Computers do not guess; they count the walking for each order and keep the shortest.',
    student: 'Five stops can be visited in 5! = 120 orders. For each pair of stops the game first finds the shortest walk along the footpaths (Dijkstra). Then it checks all 120 orders. Ten stops would be 3.6 million orders; twenty-five would be about 1.6 × 10^25. That growth is why real delivery apps use shortcuts such as "go to the nearest stop next", which is quick but not always best.',
    engineer: 'Legs: Dijkstra over the footpath graph; every road crossing adds a 6 m wait penalty. Order: exhaustive search over permutations (guarded to n ≤ 8). The phone\'s route helper is nearest-neighbour; the result card also reports it so you can see the gap. This is the travelling-salesman family (NP-hard); production systems use heuristics like 2-opt or solvers such as OR-Tools. Grading uses the cost of the ORDER you chose, not how fast you ran.' },
  { id: 'signal', title: 'The junction: fixed timer or smarter?', hint: 'The signal box is next to the traffic constable.',
    everyday: 'A fixed timer gives each road the same green even when one road is empty. A smarter light looks at how many vehicles are waiting and shares the time to match.',
    student: 'The pilot measures "stopped delay": seconds a vehicle spends waiting before the stop line. It averages that for every vehicle that crosses, first with the fixed 16 s / 16 s split, then with a queue-based split. One 75-second trial is noisy, so run it twice before you believe it.',
    engineer: 'The adaptive controller here is a hand-written rule: split a 32 s green budget in proportion to (queue + 1) for each axis, clamp to 8–26 s, and end a green early when its queue is empty and the other side waits. It is NOT reinforcement learning. RL would treat queue lengths as the state, phase changes as actions and negative delay as the reward, and learn the policy by trial in simulation, which needs far more trials than a play session and a safety layer so it can never show two greens. Traffic itself is an Intelligent Driver Model car-following sim.' },
  { id: 'stall', title: 'Vada pav: how many to make?', hint: 'Ask the vada pav vendor about his notebook.',
    everyday: 'Too few and customers go away; too many and food is wasted. The vendor\'s notebook has past days: how much it rained and how many he sold. Rain changes demand, so rain can help predict it.',
    student: 'The line is the simplest prediction. The curve can bend, which matters here: demand rises with light rain, then falls when streets flood. A curve always fits the old days at least as well as a line, so judge models on days they have NOT seen: the "leave one out" error hides one day, fits the rest, and tests on the hidden day. Extrapolating a line to heavy rain predicts a crowd that never comes.',
    engineer: 'Least squares via the normal equations (Gaussian elimination, partial pivoting) for degree 1 and 2. Validation: leave-one-out RMSE on 10 days. The hidden truth is a concave quadratic with noise (σ ≈ 5), so degree 2 is the right shape; a higher degree on 10 points would overfit. Profit uses ₹15 price and ₹6 cost, so under-making loses ₹9 per missed sale while over-making loses ₹6 per wasted one: the asymmetry means the best quantity is not exactly the predicted demand.' },
  { id: 'rain', title: 'One rain, three problems', hint: 'Notice how rain changes the street.',
    everyday: 'The same monsoon shower changes the vendor\'s sales, slows the traffic and sends people to the bus shelters. Predicting rain well helps many small decisions at once.',
    student: 'Rain is a shared variable in this city. Vendor demand depends on it, pedestrians react to it, and in heavy rain vehicles drive more slowly. Real forecasts are probabilistic: "60% chance" is a claim about many similar days, not about this one.',
    engineer: 'Weather is a simple state machine (target intensity with smoothing and occasional showers). Heavy rain scales vehicle desired speed by 0.85 in the IDM. This is a toy; real nowcasting uses radar sequences and ensembles.' },
  { id: 'biz', title: 'Running a stall: how many to make?', hint: 'Open a cart (green “Pitch to let” signs) and plan a day on the phone.',
    everyday: 'Every morning you guess how many to make. Make too many and food is wasted; too few and customers leave. The phone shows a forecast of the rain, a suggested number, and the notebook of your past days.',
    student: 'The suggestion is a line or curve fitted to your own past days (rain against units sold). Two honest catches. First, a day you SOLD OUT does not show real demand, only what you made, so the fit leaves those days out. Second, a missed sale costs more than a spare one, so the best number is a bit above the prediction. The forecast is also wrong by about 6 mm, and that error is added in too.',
    engineer: 'suggestQty: least squares on non-stock-out days (right-censored demand), degree chosen by leave-one-out RMSE (2 only with at least 5 distinct rain values and 6 points). Safety stock is the newsvendor quantile: z(critical ratio (price−unit)/price) × σ, where σ combines the fit RMSE with slope × forecast error (σ_f ≈ 6 mm). This is a toy: real demand also depends on weekday, festivals and competitors, and a Tobit model or a quantile regression would be the next step.' },
  { id: 'balls', title: 'Lost cricket balls', hint: 'Kids play at the maidan, far south-east.',
    everyday: 'Kids lose cricket balls all over the neighbourhood. Find them and take them back to the maidan.', student: 'A small collecting side-quest: exploring is its own reward.', engineer: 'Eight fixed spawn points, saved in your local save file.' },
];
export const NUDGES = [
  'Tip: the tiffin kitchen near the station always needs a hand.',
  'Tip: an auto-rickshaw is parked near the station. Press E beside it.',
  'Tip: the tailor sells clothes you can wear. Looks never limit what you can do.',
  'Tip: kids lost cricket balls all over the area. Look for red dots on the minimap.',
];
