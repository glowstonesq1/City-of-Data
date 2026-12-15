/* Hand-written story beats. Content is data: edit here, `node --test tests/web/story.test.js` validates it.
   Axes: trade (business), route (logistics + data), civic (neighbourhood), trust (fairness/honesty).
   Respectful by rule (D-13/D-14): fictional people and businesses, no glamorised crime, nobody is a stereotype.
   A beat: { id, ch, who, when, text[], choices[{t, cost?, req?, defer?, act?, fx}], fx?, branches? }.
   fx: { cash, rep:{axis:n}, flags:[..], xp, give:['biz:cart@maidan'|'auto'], mail, clearOwed, act } */

export const CAST = ['Kamla Aaji', 'Chotu Kaka', 'Dnyaneshwar', 'Sakharam', 'Constable Pawar', 'Salim bhai', 'Meera Apte', 'Janaki tai', 'Mr Chitnis', 'Dinkar Seth'];
/** Flags the game itself sets (not a beat): district visits and finished activities. */
export const SYSTEM_FLAGS = ['v_girni', 'v_kinara', 'done_dabba', 'done_signal', 'done_stall', 'umbrella_used'];
export const CHAPTERS = [
  { id: 1, title: 'Arrival', blurb: 'A key, a room and a job board.' },
  { id: 2, title: 'Three doors', blurb: 'Four people offer to teach you a different part of the city.' },
  { id: 3, title: 'First results', blurb: 'What you did last week starts to matter.' },
  { id: 4, title: 'Roots', blurb: 'A bigger home, if you want one.' },
  { id: 5, title: 'A shortcut', blurb: 'Someone offers an easier way.' },
  { id: 6, title: 'The maidan', blurb: 'The cricket ground is not guaranteed.' },
  { id: 7, title: 'Your Mumbai', blurb: 'Where all of it adds up.' },
];

export const BEATS = [
  /* ---------- 1. Arrival ---------- */
  { id: 'a1_aaji', ch: 1, who: 'Kamla Aaji', when: {}, text: ['So you are the new one. Room 7 is yours: one window, one fan, ₹30 a day.', 'Pay when your pockets allow. The tap is shared and the roof leaks only a little.'], choices: [
    { t: 'I will pay every night, Aaji. Thank you.', fx: { flags: ['has_room', 'pays_rent'], rep: { trust: 1 }, xp: 5 } },
    { t: 'Can rent wait until I have earned something?', fx: { flags: ['has_room', 'rent_later'], xp: 5 } }] },
  { id: 'a2_chai', ch: 1, who: 'Chotu Kaka', when: { flags: ['has_room'] }, text: ['New in Mumbai? Chai first, plans later.', 'See that board by my tapri? Little jobs: parcels, errands, even a lost bag. Nobody asks where you are from.'], choices: [
    { t: 'Have a chai (₹10) and ask who hires newcomers', cost: 10, fx: { flags: ['board_known', 'chai_friend'], xp: 5 } },
    { t: 'Just show me the board', fx: { flags: ['board_known'], xp: 3 } }] },
  { id: 'a3_first', ch: 1, who: 'Kamla Aaji', when: { gigs: 1, flags: ['has_room'] }, text: ['I heard you carried a parcel across the neighbourhood and it arrived. In this city people remember who shows up.', 'You have a little money now. What do you do with the first of it?'], choices: [
    { t: 'Put ₹50 in Aaji’s rent box', cost: 50, fx: { clearOwed: true, flags: ['saver'], rep: { trust: 1 } } },
    { t: 'Buy a proper umbrella (₹40)', cost: 40, fx: { flags: ['umbrella'] } },
    { t: 'Keep it. I will decide later.', fx: {} }] },

  /* ---------- 2. Three doors ---------- */
  { id: 'b1_dabba', ch: 2, who: 'Dnyaneshwar', when: { flags: ['has_room'], gigs: 2 }, text: ['Five tiffins, one round. Do it your way first. Afterwards I will show you what the numbers say.', 'Lunch for half the ward depends on boxes arriving in the right order.'], choices: [
    { t: 'Start a round now', act: 'dabba', fx: { flags: ['mentor_route'], rep: { route: 2 }, xp: 10 } },
    { t: 'Explain the dabba chain first', fx: { flags: ['mentor_route'], rep: { route: 1 }, xp: 6 } },
    { t: 'Not today', defer: true, fx: {} }] },
  { id: 'b1_vada', ch: 2, who: 'Sakharam', when: { flags: ['has_room'], gigs: 2 }, text: ['Rain days I sell more. Dry days, fewer. The trick is guessing how many to make before the sky decides.', 'Look at my little notebook of sales and tell me what you see.'], choices: [
    { t: 'Open the notebook with me', act: 'vendor', fx: { flags: ['mentor_trade'], rep: { trade: 2 }, xp: 10 } },
    { t: 'What does a cart like this cost to run?', fx: { flags: ['mentor_trade'], rep: { trade: 1 }, xp: 6 } },
    { t: 'Not today', defer: true, fx: {} }] },
  { id: 'b1_signal', ch: 2, who: 'Constable Pawar', when: { flags: ['has_room'], gigs: 2 }, text: ['Sixteen seconds each side, whether anyone is waiting or not. At eight in the evening that is a jam. At midnight it is a joke.', 'The box is not locked to people who ask nicely.'], choices: [
    { t: 'Show me the controller box', act: 'signal', fx: { flags: ['mentor_civic'], rep: { civic: 2 }, xp: 10 } },
    { t: 'Why not just add more police?', fx: { flags: ['mentor_civic'], rep: { civic: 1 }, xp: 6 } },
    { t: 'Not today', defer: true, fx: {} }] },
  { id: 'b1_data', ch: 2, who: 'Meera Apte', when: { flags: ['has_room', 'v_girni'], gigs: 3 }, text: ['The BEST depot wants a feeder loop between the halt, the mill lane and the market. Nobody agrees on the order of stops.', 'I do not want your opinion. I want your route and its length in metres.'], choices: [
    { t: 'Show me how you measure a route', fx: { flags: ['mentor_tech'], rep: { route: 2 }, xp: 12 } },
    { t: 'I am only a beginner', fx: { flags: ['mentor_tech'], rep: { route: 1 }, xp: 6 } },
    { t: 'Not today', defer: true, fx: {} }] },
  { id: 'b1_janaki', ch: 2, who: 'Janaki tai', when: { flags: ['has_room', 'v_kinara'], gigs: 3 }, text: ['The boats come in at four. By six the price has changed twice and nobody on the pier agrees why.', 'Come, hold this scale. You will learn more in an hour here than from any shop.'], choices: [
    { t: 'Help weigh and write the prices', fx: { flags: ['kinara_friend'], rep: { trade: 1, civic: 1 }, xp: 12 } },
    { t: 'I only came to look', fx: { flags: ['kinara_friend'], xp: 4 } },
    { t: 'Not today', defer: true, fx: {} }] },

  /* ---------- 3. First results ---------- */
  { id: 'c1_union', ch: 3, who: 'Dnyaneshwar', when: { flags: ['done_dabba'] }, text: ['You did the round and the clock did not lie. In our line, nobody drops a box. That is the whole rule.', 'The mandal can vouch for you. Bigger rounds, steadier pay. There is a small fee for the shared cycle shed.'], choices: [
    { t: 'Join the mandal (₹200)', cost: 200, fx: { flags: ['mandal'], rep: { route: 2, trust: 1 }, xp: 20 } },
    { t: 'Not yet', defer: true, fx: {} }] },
  { id: 'c1_cart', ch: 3, who: 'Sakharam', when: { flags: ['done_stall'] }, text: ['You counted what I only felt. I have an old second cart gathering dust. Maidan gate, good evening trade.', 'Take it. I would rather see it work than rust.'], choices: [
    { t: 'Buy the cart (₹900)', cost: 900, fx: { give: ['biz:cart@maidan'], flags: ['cart_owner'], rep: { trade: 2 }, xp: 25 } },
    { t: 'Remind him I did his stock sums for free (₹700)', cost: 700, req: { rep: { trust: 1 } }, fx: { give: ['biz:cart@maidan'], flags: ['cart_owner'], rep: { trade: 2 }, xp: 25 } },
    { t: 'Not yet', defer: true, fx: {} }] },
  { id: 'c1_pawar', ch: 3, who: 'Constable Pawar', when: { flags: ['done_signal'] }, text: ['Same junction, fewer horns. The ward meeting is next week. They will ask if smarter lights are worth the money.', 'Say what you saw. Numbers, not adjectives.'], choices: [
    { t: 'I will speak and show the delay numbers', fx: { flags: ['spoke_ward'], rep: { civic: 2, trust: 1 }, xp: 20 } },
    { t: 'You present it, Pawar-saab', fx: { rep: { civic: 1 }, xp: 8 } }] },
  { id: 'c2_meera', ch: 3, who: 'Meera Apte', when: { flags: ['mentor_tech'], gigs: 7 }, text: ['You have done a few multi-drop rounds now. Do you notice the "nearest next" shortcut is not always best?', 'Take the kit. It will show you the exact best order after every round, so you can see the gap.'], choices: [
    { t: 'Take the route kit', fx: { flags: ['routekit'], rep: { route: 2 }, xp: 15 } },
    { t: 'Not today', defer: true, fx: {} }] },
  { id: 'c2_janaki', ch: 3, who: 'Janaki tai', when: { flags: ['kinara_friend'], gigs: 9 }, text: ['The co-op keeps a price sheet in a drawer. Customers think it is a secret. It should not be.', 'What do you think?'], choices: [
    { t: 'Put the prices on a board where everyone can read it', fx: { flags: ['open_prices'], rep: { trust: 2, civic: 1 }, xp: 18 } },
    { t: 'Keep it between the traders', fx: { rep: { trade: 1, trust: -1 }, xp: 8 } }] },

  /* ---------- 4. Roots ---------- */
  { id: 'd1_chitnis', ch: 4, who: 'Mr Chitnis', when: { rank: 2, day: 3 }, text: ['Chitnis Estates. Everyone starts in a chawl room, and some of the best people never leave it. No shame either way.', 'When you want a door of your own, a bigger room or a window to the sea, come and see me. I will not rush you.'], choices: [
    { t: 'Show me what is available', act: 'homes', fx: { flags: ['estate_known'], xp: 5 } },
    { t: 'Maybe later', fx: { flags: ['estate_known'] } }] },
  { id: 'd2_moved', ch: 4, who: 'Kamla Aaji', when: { home: 1 }, text: ['Moved up! Take the pickle jar. I made too much and nobody else appreciates mango.', 'Room 7 will be here if you ever want it. Even if you only come to complain about the tap.'], choices: [
    { t: 'I will visit every week, Aaji', fx: { flags: ['aaji_friend'], rep: { trust: 1 }, xp: 10 } },
    { t: 'Thank you for everything', fx: { xp: 5 } }] },

  /* ---------- 5. A shortcut ---------- */
  { id: 'e1_dinkar', ch: 5, who: 'Dinkar Seth', when: { day: 6, rank: 2, flags: ['v_girni'] }, text: ['You have a good little operation going. It could be bigger. Cheaper oil, no labels, helpers paid by the hour, never by the day.', 'Half the price, nobody checks. I will even buy your cart route off you today.'], choices: [
    { t: 'Take the cheap oil deal (+₹1500)', fx: { cash: 1500, flags: ['shortcut'], rep: { trade: 1, trust: -3 }, xp: 5 } },
    { t: 'No. Safe oil, fair wages', fx: { flags: ['refused_shortcut'], rep: { trust: 2 }, xp: 15 } },
    { t: 'Fair terms, in writing. A real partnership.', req: { rep: { trade: 4 } }, fx: { cash: 500, flags: ['partner'], rep: { trade: 2, trust: 1 }, xp: 25 } }] },
  { id: 'e2_fallout', ch: 5, who: 'Kamla Aaji', when: { flags: ['shortcut'], beats: ['e1_dinkar'], day: 8 }, text: ['The ward inspector was at three stalls on Girni lane today. One of them was the oil you bought.', 'People ate it, beta. Two kids fell sick. They are fine now, but their mothers know whose cart it was.'], choices: [
    { t: 'Pay the ₹800 fine, switch suppliers, say sorry in person', cost: 800, fx: { flags: ['redeemed'], rep: { trust: 3 }, xp: 15 } },
    { t: 'Blame the supplier and carry on', fx: { rep: { trust: -2 } } }] },

  /* ---------- 6. The maidan ---------- */
  { id: 'f1_maidan', ch: 6, who: 'Constable Pawar', when: { day: 8, rank: 2 }, text: ['A developer wants to fence the maidan for parking. The ward meets in three days.', 'The kids have nowhere else. But shouting will not save it. People turning up will.'], choices: [
    { t: 'Collect signatures from the parents', fx: { flags: ['petition'], rep: { civic: 2 }, xp: 15 } },
    { t: 'Fund a ward cricket tournament (₹500)', cost: 500, fx: { flags: ['tournament'], rep: { civic: 3, trust: 1 }, xp: 25 } },
    { t: 'It is not my fight', fx: { flags: ['stayed_out'] } }] },
  { id: 'f2_vote', ch: 6, who: 'Constable Pawar', when: { beats: ['f1_maidan'], day: 10 }, text: ['The meeting is done.'], branches: [
    { when: { rep: { civic: 6 } }, text: ['The hall was full. The kids’ drawings were on the wall. They voted to keep the maidan open.', 'You did that, in your own small way.'], fx: { flags: ['maidan_saved'], xp: 40 } },
    { when: {}, text: ['Not enough people came. The fence goes up for a trial year. We will try again.', 'It is not the end. It is just not today.'], fx: { flags: ['maidan_lost'], xp: 15 } }] },

  /* ---------- side ---------- */
  { id: 's_auto', ch: 3, who: 'Salim bhai', when: { rank: 1, gigs: 3 }, text: ['The stand auto is everybody’s and nobody’s. Own one and the whole fare is yours, and no one tells you when to park.', 'I have a good one. Rebuilt the engine myself.'], choices: [
    { t: 'Buy the auto (₹1200)', cost: 1200, fx: { give: ['auto'], flags: ['own_auto'], rep: { route: 1 }, xp: 20 } },
    { t: 'Not yet', defer: true, fx: {} }] },

  /* ---------- 7. Your Mumbai ---------- */
  { id: 'z_finale', ch: 7, who: 'Kamla Aaji', when: { day: 12, rank: 3, gigs: 20 }, text: ['Come, sit. Tea is on me for once.', 'You came with a bag and a name. Look at what the neighbourhood says about you now.'], ending: true, choices: [{ t: 'Listen', fx: { xp: 50 } }] },
  { id: 'z_after', ch: 7, who: 'Kamla Aaji', when: { beats: ['z_finale'] }, text: ['The city does not end at an ending, beta. There is always another parcel, another rain, another room that needs fixing.'], choices: [{ t: 'Back to work', fx: { xp: 5 } }], repeat: true },
];

/** Epilogues, chosen by computeEnding in story.js. */
export const ENDINGS = {
  owner: { title: 'Sahyadri Snacks', text: 'Your cart became a stall, your stall a shop. The line outside at six is the same people who laughed at your first forecast. You pay your helpers well and they stay.' },
  routes: { title: 'The route maker', text: 'The BEST depot took your feeder loop and put it on the map. Meera’s team has a desk with your name on a card. You can still do a perfect tiffin round in your sleep.' },
  anchor: { title: 'Neighbourhood anchor', text: 'When something breaks in this ward, people ask where you are. The maidan is still loud on Sundays. It was never your money that saved it. It was your habit of turning up.' },
  mumbaikar: { title: 'A Mumbaikar', text: 'You did a bit of everything and none of it for show. The city has a place for people like that: on the train, in the queue, at the chai tapri, quietly keeping things moving.' },
  quick: { title: 'Quick money, quiet street', text: 'The shortcut paid. The street got quieter around you. Money is easy to count. The rest takes longer. There is still time to start again.' },
};
