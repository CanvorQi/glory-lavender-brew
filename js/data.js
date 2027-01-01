// Game content, ported from the Unity project's ScriptableObjects.
// kind: herb (plant + brew) | grain (plant + grind) | product | dessert

export const ITEMS = {
  lavender: { name: 'Lavender', drink: 'Lavender Tea', kind: 'herb', base: 10, grow: 25, season: 'Summer', brew: 7, price: 22, color: '#b48be0', model: 'Flowers_2',
    taste: 'Lightly floral, a little woody, with a calming taste.', benefits: 'Reduces stress, calms the nerves and helps you relax.' },
  chamomile: { name: 'Chamomile', drink: 'Chamomile Tea', kind: 'herb', base: 10, grow: 15, season: 'Summer', brew: 4, price: 14, color: '#f3dc7a', model: 'Flowers_1',
    taste: 'A soft, slightly sweet, apple-like aroma.', benefits: 'Soothes the stomach, makes it easier to fall asleep and eases the tension of the day.' },
  linden: { name: 'Linden', drink: 'Linden Tea', kind: 'herb', base: 10, grow: 18, season: 'Summer', brew: 5, price: 15, color: '#f0cf7e', model: 'Plant_3',
    taste: 'A sweetish, floral and gentle aroma.', benefits: 'Eases coughs, relaxes you and helps you sleep well at night.' },
  sage: { name: 'Sage', drink: 'Sage Tea', kind: 'herb', base: 10, grow: 20, season: 'Summer', brew: 6, price: 18, color: '#e8796a', model: 'Plant_2',
    taste: 'Leaves a slightly bitter, woody and refreshing taste.', benefits: 'Soothes the throat and supports immunity; a favorite when you have a cold.' },
  mint: { name: 'Mint', drink: 'Mint Tea', kind: 'herb', base: 7, grow: 12, season: 'Spring', brew: 3, price: 16, color: '#8fcf7d', model: 'Bush',
    taste: 'Cool, bright and refreshing, with a clean finish that wakes up the whole mouth.', benefits: 'Settles the stomach after a meal, clears the head and gives a gentle lift on sleepy afternoons.',
    who: 'For anyone who needs a fresh start. Grows quickly, so it is a great first crop for a new farmer.' },
  lemonbalm: { name: 'Lemon Balm', drink: 'Lemon Balm Tea', kind: 'herb', base: 9, grow: 20, season: 'Spring', brew: 5, price: 19, color: '#d3d94f', model: 'Plant_3',
    taste: 'Soft and lemony with a light honey note, like sunshine in a cup.', benefits: 'Calms a restless mind, lifts the mood and helps with nervous tension.',
    who: 'For students before exams, worried parents and anyone carrying too much on their shoulders.' },
  hibiscus: { name: 'Hibiscus', drink: 'Hibiscus Tea', kind: 'herb', base: 12, grow: 30, season: 'Summer', brew: 6, price: 26, color: '#c42a5a', model: 'Bush',
    taste: 'Tart and fruity, a little like cranberries, with a deep ruby color.', benefits: 'Rich in antioxidants and wonderfully cooling on hot summer days.',
    who: 'For adventurous tea drinkers and anyone who wants something bold. Lovely served chilled.' },
  rosehip: { name: 'Rosehip', drink: 'Rosehip Tea', kind: 'herb', base: 13, grow: 34, season: 'Autumn', brew: 7, price: 28, color: '#db5233', model: 'Bush',
    taste: 'Fruity and slightly sour, with a warm, earthy sweetness.', benefits: 'Packed with vitamin C; the town swears by it to keep winter colds away.',
    who: 'For everyone getting ready for the cold months, especially the elderly and children.' },
  wheat: { name: 'Wheat', kind: 'grain', base: 4, grow: 20, season: 'Summer', price: 0, color: '#e6bf52', model: 'Grass_Big',
    taste: 'Starchy and slightly sweet when raw; toasted, it smells a little like hazelnuts.', benefits: 'Ground at the mill it turns into flour, the base of every dessert.',
    who: 'Grown on the farm and processed at the mill. The town farmers say the best seed is sown in early summer.' },
  flour: { name: 'Flour', kind: 'product', base: 9, price: 0, color: '#f4eede', taste: 'Freshly ground, fine and soft.',
    benefits: 'The main ingredient of cookies, cakes and buns.', who: 'Made from wheat at the mill. Keep it away from moisture.' },
  cookie: { name: 'Lavender Cookie', kind: 'dessert', base: 26, price: 18, color: '#c79eed', taste: 'Buttery and crisp; leaves a light, floral lavender scent.',
    benefits: 'A relaxing treat when served with lavender tea.', who: 'For afternoon tea drinkers and anyone who likes their sweets light.' },
  cake: { name: 'Chamomile Cake', kind: 'dessert', base: 30, price: 20, color: '#f8df72', taste: 'Soft and moist; a honeyed sweetness followed by the gentle aroma of chamomile.',
    benefits: 'Just right for anyone looking for a calming dessert in the evening.', who: 'Ideal for slices shared with the family. Kids love it.' },
  bun: { name: 'Linden Bun', kind: 'dessert', base: 28, price: 19, color: '#d9b873', taste: 'Fluffy and lightly sweet; the linden inside gives off a warm scent that recalls cold days.',
    benefits: 'A companion that warms you up on cold, rainy days.', who: 'For early commuters and anyone escaping the rain into the cafe.' },
  cracker: { name: 'Sage Crackers', kind: 'dessert', base: 22, price: 15, color: '#9eb880', taste: 'Salty and crunchy; the slightly bitter, herbal taste of sage stands out.',
    benefits: 'A light snack for those who do not like sweets.', who: 'For anyone who wants something salty with their tea, especially the early-rising workers of the town.' },
};
export const KIND_NAME = { herb: 'Herb', grain: 'Grain', product: 'Product', dessert: 'Dessert' };
// Always on the menu; other teas are ordered only once discovered.
export const BASE_MENU = ['lavender', 'chamomile', 'linden', 'sage'];
export const display = id => ITEMS[id].drink || ITEMS[id].name;
export const findItem = text => {
  const t = (text || '').toLowerCase();
  return Object.keys(ITEMS).find(id => id === t || ITEMS[id].name.toLowerCase() === t || (ITEMS[id].drink || '').toLowerCase() === t);
};

export const RECIPES = [
  { id: 'flour', tab: 'Grinding', in: { wheat: 2 }, out: 'flour', n: 1, time: 8, note: 'Two bundles of wheat make a bag of flour.' },
  { id: 'cookie', tab: 'Desserts', in: { flour: 2, lavender: 1 }, out: 'cookie', n: 2, time: 20, note: "The town's favorite treat to go with tea." },
  { id: 'cake', tab: 'Desserts', in: { flour: 2, chamomile: 1 }, out: 'cake', n: 2, time: 24, note: 'The soft companion of evening tea.' },
  { id: 'bun', tab: 'Desserts', in: { flour: 2, linden: 1 }, out: 'bun', n: 2, time: 22, note: 'The bun for rainy days.' },
  { id: 'cracker', tab: 'Desserts', in: { flour: 1, sage: 1 }, out: 'cracker', n: 2, time: 14, note: 'A salty option for those who do not like sweets.' },
];

export const QUESTS = [
  { title: 'Open the Shop', desc: 'Step into your cafe and press Build. Place 4 tables, a tea brewer and a cash register. The starter set is free.', goal: 'open', n: 1, gold: 20 },
  { title: 'First Customers', desc: 'Take orders, brew the tea at your brewer and serve 4 customers.', goal: 'serve', n: 4, gold: 20 },
  { title: 'Harvest Time', desc: 'Grow and harvest 3 plants on the farm, west of the square.', goal: 'harvest', n: 3, gold: 20 },
  { title: 'Curious Botanist', desc: 'Discover 6 entries in the Herbarium. Buy new herbs at the market or make things at the mill.', goal: 'discover', n: 6, gold: 25 },
  { title: 'The Miller', desc: 'At the mill, grind wheat into flour and bake desserts from it. Complete 3 productions.', goal: 'mill', n: 3, gold: 30 },
  { title: 'Master Barista', desc: 'Brew 10 teas.', goal: 'brew', n: 10, gold: 40 },
  { title: 'Wealthy Merchant', desc: 'Have 200 gold in your purse.', goal: 'gold', n: 200, gold: 0 },
  { title: 'Loyal Customers', desc: 'Serve 15 more customers.', goal: 'serve', n: 15, gold: 100 },
  { title: 'Cozy Corner', desc: 'Make the cafe cozier with decor and plants until it gives +8% tips.', goal: 'cozy', n: 8, gold: 40 },
  { title: 'Thoughtful Gifts', desc: 'Give 3 gifts to townsfolk. Talk to someone and choose "I brought you something".', goal: 'gift', n: 3, gold: 40 },
  { title: 'Sweet Tooth', desc: 'Serve 8 orders that come with a dessert.', goal: 'dessert', n: 8, gold: 60 },
  { title: 'Helping Hand', desc: 'Bring townsfolk what they ask for. Requests show up under your quest. Complete 3.', goal: 'request', n: 3, gold: 60 },
  { title: 'A Friend in Town', desc: 'Become good friends with someone in town. See how close you are in Journal > Townsfolk.', goal: 'friend', n: 5, gold: 60 },
  { title: 'Room to Grow', desc: 'Expand the cafe in Build mode (Room tab).', goal: 'expand', n: 1, gold: 50 },
  { title: 'Seasonal Menu', desc: 'Serve 10 seasonal specials. Each season a few teas sell for more.', goal: 'special', n: 10, gold: 70 },
  { title: 'Happy Guests', desc: 'Earn 100 gold in tips. Serve quickly and customers tip more.', goal: 'tips', n: 100, gold: 70 },
  { title: 'Cool Customers', desc: 'Serve 8 iced teas. You need an iced tea fridge.', goal: 'iced', n: 8, gold: 60 },
  { title: 'Festival Host', desc: 'The last day of every season is a festival. Serve 6 customers on a festival day.', goal: 'festival', n: 6, gold: 90 },
  { title: 'Town Favorite', desc: 'Become close friends with someone in town.', goal: 'friend', n: 8, gold: 120 },
  { title: 'Full Herbarium', desc: 'Discover every entry in the Herbarium.', goal: 'discover', n: Object.keys(ITEMS).length, gold: 100 },
  { title: 'Grand Cafe', desc: 'Expand the cafe to its largest size.', goal: 'expand', n: 2, gold: 150 },
  { title: 'Tea Tycoon', desc: 'Have 1000 gold in your purse.', goal: 'gold', n: 1000, gold: 0 },
  { title: 'Legend of the Valley', desc: 'Serve 100 more customers.', goal: 'serve', n: 100, gold: 300 },
];

// hearts = starting relationship (0-10), home = where they like to stand
// loves / likes = gifts that bring them closer; gift = how they react [love, like, other]
export const TOWNSFOLK = {
  Amelia: { job: 'Tailor', model: 'OldClassy_Female', hearts: 5, home: [11, -5], about: 'Warm-hearted and chatty, she gets along with everyone easily.',
    loves: ['bun', 'linden'], likes: ['cake', 'chamomile', 'lavender'],
    gift: ["For me? Darling, you remembered! This is exactly what I love.", "How sweet of you! I'll enjoy this with my afternoon sewing.", "Oh, a little present! Thank you, darling."] },
  Julian: { job: 'Painter', model: 'Casual3_Male', hearts: 2, home: [-6, 7], about: 'A dreamy introvert who rarely talks about anything but art.',
    loves: ['lavender', 'cookie'], likes: ['hibiscus', 'rosehip', 'cake'],
    gift: ["...This. The color of it. Thank you. Really.", "Oh. That's kind. I'll keep it next to my brushes.", "For me? Hm. Thank you."] },
  Gracie: { job: 'Researcher', model: 'Doctor_Female_Young', hearts: 2, home: [-24, 7], about: 'A likeable and optimistic person.',
    loves: ['chamomile', 'mint'], likes: ['lemonbalm', 'cake', 'hibiscus'],
    gift: ["No way! This is my absolute favorite! Can I hug you? I'm hugging you.", "Ooh, a new sample for my notebook! Thank you!", "A gift? Thank you, that's so nice!"] },
  Walter: { job: 'Carpenter', model: 'Worker_Male', hearts: 3, home: [19, 14], about: 'Quiet and hard-working, he lets his work do the talking.',
    loves: ['cracker', 'sage'], likes: ['bun', 'wheat'],
    gift: ["...Good. Very good. You know me.", "Thanks. That'll do nicely.", "Hm. Thanks."] },
  Melina: { job: 'Greengrocer', model: 'Casual3_Female', hearts: 4, home: [5, 7], about: 'Enterprising, she loves chatting with her customers.',
    loves: ['chamomile', 'rosehip'], likes: ['cookie', 'mint', 'lemonbalm'],
    gift: ["Top quality! You've got an eye for the good stuff, neighbor!", "Ooh, fresh! Thank you, I'll put it to good use.", "A gift for the greengrocer? How nice!"] },
  Conrad: { job: 'Fisherman', model: 'Pirate_Male', hearts: 1, home: [6, 19], about: 'Gruff and a man of few words, he keeps strangers at a distance.',
    loves: ['linden', 'cracker'], likes: ['bun', 'sage'],
    gift: ["...Hm. How did you know? Don't tell anyone I smiled.", "Not bad. I'll take it.", "What's this? ...Fine. Thanks."] },
  Sophie: { job: 'Teacher', model: 'Suit_Female', hearts: 6, home: [-11, -7], about: 'Cheerful and curious, she loves teaching everyone something.',
    loves: ['cookie', 'lavender'], likes: ['cake', 'lemonbalm', 'chamomile'],
    gift: ["My favorite! You get a gold star today!", "How lovely, thank you! I'll share it with the staff room. Maybe.", "Thank you! That's very thoughtful."] },
  Stefan: { job: 'Farmer', model: 'Cowboy_Male', hearts: 0, home: [-14, 11], about: 'Cool-headed and not much of a talker.',
    loves: ['sage', 'wheat'], likes: ['cracker', 'bun'],
    gift: ["...Good choice. Better than I expected. Thank you.", "Hm. Useful. Thanks.", "You didn't have to. But thanks."] },
  // indoor = the interior they work in; they stay there
  Rosa: { job: 'Innkeeper', model: 'Chef_Female', hearts: 4, home: [0, 0], indoor: 'inn', about: 'Runs the inn with a loud laugh and a soft heart. Knows every traveller who ever passed through.',
    loves: ['cake', 'chamomile'], likes: ['bun', 'cookie', 'linden'],
    gift: ["Oh, my favorite! You'll have a free room any night you like, sweetheart.", "How thoughtful! I'll put it out for the guests. Well, half of it.", "For me? Aren't you a dear."] },
  Bruno: { job: 'Blacksmith', model: 'Viking_Male', hearts: 2, home: [0, 0], indoor: 'forge', about: 'Big, loud and gentle with anything small. Hums while he hammers.',
    loves: ['bun', 'rosehip'], likes: ['cracker', 'sage', 'wheat'],
    gift: ["HA! Now THAT is a gift! You're alright, barista!", "Good, good. Fuel for the hammer.", "Oh! Er, thanks. Very kind."] },
  Henry: { job: 'Bank teller', model: 'Suit_Male', hearts: 3, home: [0, 0], indoor: 'bank', about: 'Precise, polite and secretly romantic. Counts coins the way other people count stars.',
    loves: ['lemonbalm', 'cookie'], likes: ['chamomile', 'mint', 'cake'],
    gift: ["This is... remarkably thoughtful. I shall record it as a great asset.", "Thank you. A sound investment in our friendship.", "How kind. I'll note it down."] },
  Hana: { job: 'Librarian', model: 'Kimono_Female', hearts: 3, home: [0, 0], indoor: 'library', about: 'Quiet, witty and always reading. Knows a book for every question and a question for every book.',
    loves: ['mint', 'hibiscus'], likes: ['lavender', 'lemonbalm', 'cookie'],
    gift: ["Oh! This is exactly what I would have chosen. Are you reading my mind?", "Lovely. It will keep me company between chapters.", "Thank you, that's sweet of you."] },
  Theo: { job: 'Beekeeper', model: 'Elf', hearts: 2, home: [6, 55], about: 'Dreamy and unhurried, he talks to his bees more than to people. His honey is famous.',
    loves: ['lavender', 'linden'], likes: ['hibiscus', 'chamomile', 'mint'],
    gift: ["The bees will be so jealous. Thank you, truly.", "Mm, lovely. Smells like a sunny afternoon.", "Oh, for me? That's kind."] },
};
export const CAFE_NAME = 'Glory Lavender Brew';
export const VISITORS = ['Casual_Male', 'Casual_Bald', 'Wizard', 'OldClassy_Male'];
export const AVATARS = ['Casual_Female', 'Casual2_Male', 'Casual2_Female', 'Chef_Male', 'Chef_Female', 'Witch'];

// Furniture catalogue. w x d = footprint in tiles; parts = [model, x, z, y, rotation, scale]
const F = 0.53;
export const FURNITURE = {
  table: { name: 'Table for two', cat: 'Essentials', w: 3, d: 1, cost: 25, free: 4, cozy: 0,
    parts: [['Table_RoundSmall', 0, 0, 0, 0, F], ['Chair_2', -0.92, 0, 0, 90, F], ['Chair_2', 0.92, 0, 0, -90, F]], seats: [[-0.86, 0, 90], [0.86, 0, -90]] },
  table4: { name: 'Table for four', cat: 'Essentials', w: 2, d: 3, cost: 60, free: 0, cozy: 1,
    parts: [['Table_RoundLarge', 0, 0, 0, 0, F], ['Chair_3', -0.5, -0.95, 0, 0, F], ['Chair_3', 0.5, -0.95, 0, 0, F], ['Chair_3', -0.5, 0.95, 0, 180, F], ['Chair_3', 0.5, 0.95, 0, 180, F]],
    seats: [[-0.5, -0.88, 0], [0.5, -0.88, 0], [-0.5, 0.88, 180], [0.5, 0.88, 180]] },
  brewer: { name: 'Tea brewer', cat: 'Essentials', w: 1, d: 1, cost: 80, free: 1, cozy: 0, parts: [['Kitchen_Oven_Large', 0, 0, 0, 0, F], ['Cauldron', 0, 0, 0.86, 0, 1.5]] },
  register: { name: 'Cash register', cat: 'Essentials', w: 1, d: 1, cost: 40, free: 1, cozy: 0, parts: [['Kitchen_1Drawers', 0, 0, 0, 0, F], ['#register', 0, 0, 0.86, 0, 1]] },
  fridge: { name: 'Iced tea fridge', cat: 'Essentials', w: 1, d: 1, cost: 90, free: 0, cozy: 0, parts: [['Kitchen_Fridge', 0, 0, 0, 0, F]] },
  counter: { name: 'Counter', cat: 'Kitchen', w: 1, d: 1, cost: 12, cozy: 0, parts: [['Kitchen_2Drawers', 0, 0, 0, 0, F]] },
  sink: { name: 'Sink', cat: 'Kitchen', w: 1, d: 1, cost: 15, cozy: 1, parts: [['Kitchen_Sink', 0, 0, 0, 0, F]] },
  bookshelf: { name: 'Bookshelf', cat: 'Decor', w: 2, d: 1, cost: 30, cozy: 2, parts: [['Bookshelf', 0, -0.2, 0, 0, F]] },
  fireplace: { name: 'Fireplace', cat: 'Decor', w: 2, d: 1, cost: 75, cozy: 4, parts: [['Fireplace', 0, -0.1, 0, 0, F]] },
  drawer: { name: 'Sideboard', cat: 'Decor', w: 2, d: 1, cost: 28, cozy: 2, parts: [['Drawer_1', 0, 0, 0, 0, F]] },
  sofa: { name: 'Blue sofa', cat: 'Decor', w: 3, d: 1, cost: 55, cozy: 3, parts: [['Couch_Medium1', 0, 0, 0, 0, 0.5]] },
  armchair: { name: 'Armchair', cat: 'Decor', w: 1, d: 1, cost: 26, cozy: 2, parts: [['Couch_Small2', 0, 0, 0, 0, 0.46]] },
  lamp: { name: 'Floor lamp', cat: 'Decor', w: 1, d: 1, cost: 18, cozy: 2, parts: [['Light_Stand1', 0, 0, 0, 0, F]] },
  monstera: { name: 'Monstera', cat: 'Plants', w: 1, d: 1, cost: 14, cozy: 2, parts: [['Houseplant_7', 0, 0, 0, 0, 0.8]] },
  fern: { name: 'Spider plant', cat: 'Plants', w: 1, d: 1, cost: 12, cozy: 1, parts: [['Houseplant_6', 0, 0, 0, 0, 0.8]] },
  cactus: { name: 'Cactus', cat: 'Plants', w: 1, d: 1, cost: 8, cozy: 1, parts: [['Houseplant_3', 0, 0, 0, 0, 1]] },
  snake: { name: 'Snake plant', cat: 'Plants', w: 1, d: 1, cost: 10, cozy: 1, parts: [['Houseplant_4', 0, 0, 0, 0, 1]] },
  rug: { name: 'Round rug', cat: 'Rugs', w: 2, d: 2, cost: 16, cozy: 1, flat: true, parts: [['Carpet_Round', 0, 0, 0.012, 0, 0.75]] },
  rug2: { name: 'Long rug', cat: 'Rugs', w: 2, d: 3, cost: 20, cozy: 2, flat: true, parts: [['Carpet_1', 0, 0, 0.012, 0, 0.9]] },
};

export const ROOMS = [{ w: 8, d: 7, cost: 0 }, { w: 12, d: 9, cost: 180 }, { w: 14, d: 11, cost: 450 }];
export const FLOORS = ['#ffffff', '#e2c4a4', '#b9a2d8', '#8fb7a8', '#d99a9a', '#8d99ae'];
export const WALLS = ['#f3e4cc', '#d9c8ee', '#cfe0cf', '#f0c9b4', '#c9d6e4', '#e9e4dc'];
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
// grow: crop speed outdoors, showers: rain comes twice as often, iced: share of iced orders, rate: how often guests come, patience: how long they wait,
// hot: price of hot drinks, harvest: extra bundles per harvest, special: teas that sell for more this season.
// The last day of every season is a festival.
export const SEASON_INFO = [
  { grow: 1, iced: 0.25, rate: 1, patience: 1, hot: 1, harvest: 0, showers: true, special: ['mint', 'lemonbalm', 'chamomile'],
    note: 'Spring showers: it rains more often, and rain makes crops grow faster.',
    festival: { name: 'Blossom Day', drink: 'chamomile', desc: 'The town celebrates the first flowers. Chamomile Tea is in demand and tips are doubled.' } },
  { grow: 1, iced: 0.5, rate: 1.25, patience: 0.9, hot: 1, harvest: 0, special: ['hibiscus', 'lavender', 'mint'],
    note: 'Busy days: more guests come, half of them want iced tea, and they are a little less patient.',
    festival: { name: 'Midsummer Fair', drink: 'hibiscus', desc: 'The longest day of the year. Hibiscus Tea is the drink of the fair and tips are doubled.' } },
  { grow: 1, iced: 0.15, rate: 1, patience: 1, hot: 1, harvest: 1, special: ['rosehip', 'sage', 'linden'],
    note: 'Harvest season: every harvest gives one extra bundle.',
    festival: { name: 'Harvest Feast', drink: 'rosehip', desc: 'The whole town gives thanks for the harvest. Rosehip Tea is in demand and tips are doubled.' } },
  { grow: 0.6, iced: 0.05, rate: 0.85, patience: 1.3, hot: 1.2, harvest: 0, special: ['linden', 'sage', 'chamomile'],
    note: 'Cold days: crops grow slowly, but hot drinks sell for 20% more and guests linger longer.',
    festival: { name: 'Lantern Night', drink: 'linden', desc: 'Lanterns light up the square. Linden Tea warms every hand and tips are doubled.' } },
];
export const DAYS_PER_SEASON = 7;
export const DAY_SECONDS = 600;
