// THE ART OF FALLING — story content. Lives on the server only, so players can never read ahead.
// Tokens: {me} reader's name, {you} partner's name, {p1}/{p2} player names, {p1i}/{p2i} initials,
// {place} chosen date place, {world} imaginary home, {ritual} Sunday ritual.
// Text can be a string or { base, light, deep } — light for gentle/funny players or Sweet intensity,
// deep for expressive players or Midnight intensity.
// Choices: [tone, text, extra] — tones: sweet, tease, bold, mystery, funny, shy.

export const TONES = {
  sweet: { emoji: '💗', label: 'Sweet' },
  tease: { emoji: '😏', label: 'Teasing' },
  bold: { emoji: '🔥', label: 'Bold' },
  mystery: { emoji: '🖤', label: 'Mysterious' },
  funny: { emoji: '😂', label: 'Playful' },
  shy: { emoji: '🙈', label: 'Shy' },
  custom: { emoji: '✍️', label: 'Off-script' },
};

export const ROLES = {
  1: { title: 'The Moon', emoji: '🌙', blurb: 'The one who receives the first message.' },
  2: { title: 'The Star', emoji: '⭐', blurb: 'The one who sends it.' },
};

export const INTENSITY = {
  sweet: { label: 'Sweet', emoji: '🌸', blurb: 'Cute, playful, no dark turns.' },
  flirty: { label: 'Flirty', emoji: '🌙', blurb: 'Teasing, romantic, a little mysterious.' },
  midnight: { label: 'Midnight', emoji: '🖤', blurb: 'Darker scenes, deeper questions.' },
};

export const ENVELOPES = {
  red: { emoji: '❤️', label: 'Red Envelope', kind: 'Romantic challenge' },
  black: { emoji: '🖤', label: 'Black Envelope', kind: 'Dark mystery' },
  pink: { emoji: '🩷', label: 'Pink Envelope', kind: 'Cute challenge' },
  purple: { emoji: '💜', label: 'Purple Envelope', kind: 'Secret confession' },
  golden: { emoji: '💛', label: 'Golden Envelope', kind: 'Special surprise' },
};

export const SOUNDTRACKS = [
  { id: 'ache', emoji: '🖤', title: 'Slow & Aching', mood: 'ache', songs: ['Tum Hi Ho — Arijit Singh', 'Let Her Go — Passenger'] },
  { id: 'drive', emoji: '🌃', title: 'Late-Night Drive', mood: 'drive', songs: ['Night Changes — One Direction', 'Pehle Bhi Main — Vishal Mishra'] },
  { id: 'soft', emoji: '🌸', title: 'Soft & Sweet', mood: 'soft', songs: ['Perfect — Ed Sheeran', 'Kesariya — Arijit Singh'] },
  { id: 'danger', emoji: '🔥', title: 'Dangerous & Dreamy', mood: 'danger', songs: ['Die With A Smile — Lady Gaga & Bruno Mars', 'Sweater Weather — The Neighbourhood'] },
  { id: 'golden', emoji: '✨', title: 'Golden Hour', mood: 'golden', songs: ['Golden Hour — JVKE', 'Agar Tum Saath Ho — Alka Yagnik & Arijit Singh'] },
];

export const DATE_PLACES = {
  rooftop: {
    label: 'Midnight Rooftop', emoji: '🏙️',
    arrive: `The rooftop is strung with fairy lights. The whole city glitters below like spilled sugar, and {you} is already there, leaning on the railing, pretending to be calm.`,
    moment: `A plane blinks slowly across the sky. The wind picks up, and {you} steps a little closer — for warmth, obviously.`,
    goodbye: `The city starts switching off its lights, one window at a time. You take the long way down the stairs.`,
  },
  cafe: {
    label: 'Rainy Café', emoji: '☕',
    arrive: `Rain hammers the windows of a tiny café that smells like cinnamon. Two cups are already on the table. {you} ordered for you — and got it exactly right.`,
    moment: `The power flickers out. Candles appear on every table, and in the warm half-dark {you} looks at you like you're the only lit thing in the room.`,
    goodbye: `The rain slows to a drizzle. There is exactly one umbrella between the two of you.`,
  },
  beach: {
    label: 'Moonlit Beach', emoji: '🌊',
    arrive: `The moon lays a silver road across the water. {you} is barefoot, shoes in hand, walking along the edge of the waves.`,
    moment: `A wave catches you both off guard and soaks you to the knees. {you} laughs so hard they have to hold on to you.`,
    goodbye: `Your footprints walk side by side all the way back up the beach.`,
  },
  drive: {
    label: 'Late-Night City Drive', emoji: '🚗',
    arrive: `The car smells like rain and old playlists. {you} is driving, one hand on the wheel, city lights sliding across their face.`,
    moment: `Red light. Empty road. The song changes to one you both love, and neither of you says a single word.`,
    goodbye: `{you} parks outside your building and doesn't turn the engine off. Neither of you reaches for the door.`,
  },
  cabin: {
    label: 'Winter Cabin', emoji: '❄️',
    arrive: `Snow falls on a wooden cabin, smoke curling from the chimney. Inside, {you} has two blankets, one fireplace and zero intention of sharing the bigger blanket.`,
    moment: `The fire crackles. {you}'s hands are cold, so you hold them. Purely for science.`,
    goodbye: `Morning light comes through frosted windows. Neither of you wants to be the first to step into the snow.`,
  },
  station: {
    label: 'Empty Train Station', emoji: '🚉',
    arrive: `An empty station at midnight. One bench, one flickering light — and {you}, holding two tickets to nowhere in particular.`,
    moment: `The last train arrives, waits, and leaves. You both let it go without you.`,
    goodbye: `The station clock strikes one. The next train is the morning one. You decide to wait for it together.`,
  },
  dinner: {
    label: 'Candlelit Dinner', emoji: '🕯️',
    arrive: `A candlelit table for two on a quiet terrace. {you} dressed up — and they're nervous; they've rearranged the cutlery three times.`,
    moment: `The waiter disappears. The candle flame leans toward {you}, as if it's on your side.`,
    goodbye: `Dessert is shared, obviously. The last spoonful becomes a serious negotiation.`,
  },
  countryside: {
    label: 'Starry Countryside', emoji: '🌌',
    arrive: `No city lights for miles. A field, a blanket and more stars than you knew existed. {you} is pointing at constellations and getting every single one wrong.`,
    moment: `A shooting star crosses the sky. You both make a wish — and refuse to tell.`,
    goodbye: `The sky turns grey-blue at the edges. You count the last stars together until there are none left.`,
  },
};

export const MISSIONS = [
  `Make {you} laugh at least once — in the game or on WhatsApp.`,
  `Get {you} to send you a song without asking for one directly.`,
  `Find out {you}'s favourite romantic gesture without asking directly.`,
  `Get an unexpected compliment from {you}.`,
  `Make {you} curious about the next chapter.`,
  `Use the word “moon” in a message to {you} without explaining why.`,
  `Make {you} reply with a blushing or heart emoji first.`,
  `Send {you} a voice note that's exactly 7 seconds long.`,
  `Get {you} to describe you in three words.`,
  `Ask {you} a question they can't answer without smiling.`,
  `Make {you} say “stop it” (or the emoji equivalent).`,
  `Get {you} to choose the same answer as you in a guessing round.`,
  `Make {you} wait for your reply… then make it worth the wait.`,
  `Convince {you} to plan a real call this week.`,
  `Find out a tiny thing {you} has never told anyone (only if they want to share).`,
  `Get {you} to use your nickname — or invent a new one for you.`,
];

const SOUNDTRACK_IDS = ['ache', 'drive', 'soft', 'danger', 'golden'];

export const CHAPTERS = [
  // ------------------------------------------------------------------ 1
  {
    title: 'The Stranger Behind the Screen',
    tagline: 'Every love story starts with a message you almost didn’t open.',
    intro: `There's an app nobody remembers downloading. It's called Nocturne. It only opens after midnight — and tonight, for the first time, it shows you a name.`,
    scenes: [
      {
        id: 'c1s1', type: 'choice', title: 'The Unknown Username', time: '12:00 AM',
        text: `Nocturne flickers awake on both your phones at exactly midnight. One match. One empty chat. A cursor blinking like a heartbeat.`,
        p1: `A notification slides onto your lock screen: “{you} has found you.” You don't know anyone on this app. Then the first message arrives: **“Strange question… do you believe in coincidences?”**`,
        p2: `The app chose a name for you: **{you}**. You type, delete, type again — and finally send: **“Strange question… do you believe in coincidences?”** Now you wait. What do you do?`,
        c1: [
          ['tease', `“Only the ones that text me at midnight.”`],
          ['mystery', `“I believe in patterns. Coincidences are just patterns we haven't noticed yet.”`],
          ['sweet', `“I didn't… until about four seconds ago.”`],
          ['funny', `“Is this a scam? Because if so, you have excellent opening lines.”`],
        ],
        c2: [
          ['bold', `Send a second message before they answer: “You don't have to reply. But I hope you do.”`],
          ['mystery', `Change your profile picture to a photo of the moon. Say nothing.`],
          ['shy', `Put the phone face-down and pretend you don't care. (You care.)`],
          ['funny', `Send a GIF of a cat staring out of a window. Peak flirting.`],
        ],
        custom: true,
        after: {
          same: `Somehow you're on the same wavelength already — the replies land like you rehearsed them together. Nocturne's screen warms from blue to a faint rose.`,
          mixed: `Two completely different energies collide in one tiny chat window — and neither of you closes the app. That says enough.`,
        },
      },
      {
        id: 'c1s2', type: 'guess', title: 'First Impressions', time: '12:07 AM', feature: 'Choose for Each Other',
        text: `Nocturne asks you both the same question — privately. It wants to know how you see each other.`,
        q: `If you saw {you} across a café tonight, what would catch your attention first?`,
        gq: `Now guess: what would {you} notice first about you?`,
        opts: [['sweet', 'Their smile'], ['bold', 'Their eyes'], ['funny', 'Their laugh — loud and impossible to ignore'], ['mystery', 'The way they pretend not to look']],
      },
      {
        id: 'c1s3', type: 'choice', title: 'The Blurred Photo', time: '12:19 AM',
        text: `A new feature unlocks: each of you may send one photo — but Nocturne blurs it until the other person earns it.`,
        p1: `A blurred photo from {you} arrives. Under it, a riddle: *“Unblur me by telling me one true thing about yourself.”*`,
        p2: `You sent a blurred photo with a riddle. Now {you} decides what you've earned. While you wait, the app asks *you*: what kind of truth are you hoping for?`,
        c1: [
          ['sweet', `Something real: “I'm better at listening than talking.”`],
          ['tease', `“One true thing: I already like you more than I planned to.”`],
          ['funny', `“I eat cereal at midnight. Unblur, please.”`],
          ['mystery', `“I'll tell you one true thing when you tell me two.”`],
        ],
        c2: [
          ['sweet', `Something honest and small, like a favourite memory.`],
          ['bold', `Something that makes your heart skip.`],
          ['funny', `Something so ridiculous you laugh out loud.`],
          ['mystery', `Something they've never told anyone.`],
        ],
        custom: true,
        after: {
          same: `The blur melts away like fog on glass. For a moment, neither of you types anything at all.`,
          mixed: `The photo unblurs halfway, as if Nocturne isn't sure yet. Somehow that makes it even more interesting.`,
        },
      },
      {
        id: 'c1s4', type: 'write', title: 'The Secret Inbox', time: '12:31 AM', feature: 'Secret Inbox', letter: 'Anonymous compliment',
        text: `💌 Secret Inbox unlocked. Nocturne lets you send one anonymous note. It stays sealed until you've both written yours.`,
        prompt: {
          base: `Write {you} an anonymous compliment — something you noticed, not something obvious.`,
          light: `Write {you} a compliment… or a roast disguised as a compliment. Your call.`,
          deep: `Write {you} a compliment about something they don't know you've noticed.`,
        },
        placeholder: 'I noticed…',
      },
      {
        id: 'c1s5', type: 'pick', kind: 'soundtrack', title: 'Soundtrack for Tonight', time: '12:44 AM', feature: 'Soundtrack Mode',
        text: `🎧 Every story needs music. Choose the soundtrack for your very first night.`,
        opts: ['soft', 'drive', 'ache', 'danger'],
      },
      {
        id: 'c1s6', type: 'choice', title: 'The First Black Envelope', time: '12:58 AM', envelope: 'black', clue: 1, feature: 'Locked Envelopes',
        text: `Just as you're about to say goodnight, both screens go dark. One line glows in the centre: *“You two were not paired by accident.”* Then a black envelope appears — for both of you, at the same time.`,
        c: [
          ['mystery', `Open it immediately. You need to know.`, { clue: true }],
          ['sweet', `Screenshot it, send it to {you}: “Open it together?”`, { clue: true }],
          ['shy', `Don't open it. Some envelopes are warnings.`],
          ['funny', `“Great. Our dating app is haunted.”`],
        ],
        after: {
          clue: `Inside: a torn piece of an old map, a crescent moon drawn in silver ink, and four words — **“Moon Post. Platform 0.”** 🗺️ *Map piece 1 of 3 found.*`,
          noclue: `Neither of you opens it. The envelope fades from the screen… but Nocturne whispers that black envelopes always come back.`,
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 2
  {
    title: 'The Art of Teasing',
    tagline: 'Some people flirt. You two compete.',
    intro: `Nocturne has started opening earlier. Tonight it opens at 9:47 PM — with a challenge flashing across both screens: *“First one to make the other smile wins.”*`,
    scenes: [
      {
        id: 'c2s1', type: 'choice', title: 'The Typing Bubble', time: '9:47 PM',
        text: `The typing bubble appears… disappears… appears again. You're both clearly planning something. Strike first:`,
        c: [
          ['tease', `“Stop typing so dramatically. I can feel it from here.”`],
          ['funny', `Send a voice note of you humming suspenseful game-show music.`],
          ['sweet', `“Whatever you're writing, I already like it.”`],
          ['bold', `“You lose. I've been smiling since you came online.”`],
        ],
        custom: true,
        after: {
          same: `You both hit send at the exact same second. Two messages, one energy. Nocturne declares it a draw — and a dangerous sign.`,
          mixed: `Your messages cross mid-air and land in the funniest possible order. Somebody smiled first. Nobody will admit who.`,
        },
      },
      {
        id: 'c2s2', type: 'guess', title: 'Who Texts First?', time: '10:05 PM', feature: 'Choose for Each Other',
        text: `❤️ Choose for Each Other. Answer for yourself — then guess what {you} will say.`,
        q: `After a silly fight, who texts first?`,
        gq: `What do you think {you} answered?`,
        opts: [['sweet', 'Whoever misses the other more'], ['tease', 'The one who was wrong (so… not me)'], ['funny', 'Whoever has the better meme'], ['mystery', 'Neither — we send the same message at the same time']],
      },
      {
        id: 'c2s3', type: 'task', title: 'A Cute Challenge', time: '10:20 PM', envelope: 'pink', feature: 'Locked Envelopes',
        text: `🩷 A pink envelope slides across both screens, sealed with a tiny heart sticker.`,
        challenge: {
          base: `Send {you} a selfie on WhatsApp with your most dramatic “I'm unimpressed” face. No retakes.`,
          deep: `Send {you} a voice note saying their name in the softest voice you can manage. Laughing is allowed.`,
        },
      },
      {
        id: 'c2s4', type: 'write', title: 'Roast & Toast', time: '10:41 PM', letter: 'Roast & toast',
        text: `Nocturne opens a tiny stage with a spotlight. The rules are simple: first you roast, then you toast.`,
        prompt: {
          base: `One gentle sentence roasting {you}… then one sentence toasting them. Balance is everything.`,
          deep: `Roast {you} gently in one sentence — then tell them the one thing about them you'd never joke about.`,
        },
        placeholder: 'Roast: … / Toast: …',
      },
      {
        id: 'c2s5', type: 'choice', title: 'The Bet', time: '11:11 PM',
        text: `11:11. Nocturne flashes: *“Make a wish — or make a bet.”* You agree on one: whoever falls asleep first on tonight's call owes the other something.`,
        p1: `{you} proposed the bet. You get to name the stakes:`,
        p2: `You proposed the bet. {you} names the stakes — but what are you secretly hoping for?`,
        c1: [
          ['sweet', `The loser writes the winner a handwritten letter.`],
          ['tease', `The loser admits the winner is right — about everything — for 24 hours.`],
          ['funny', `The loser changes their profile picture to whatever the winner picks.`],
          ['bold', `The loser tells the winner the thought they almost sent last night.`],
        ],
        c2: [
          ['sweet', `Something soft — a song dedication.`],
          ['tease', `Something embarrassing — a dramatic poetry reading.`],
          ['bold', `Something risky — one honest answer to any question.`],
          ['funny', `Something ridiculous — emojis only for an hour.`],
        ],
        custom: true,
        after: {
          same: `Great minds, same stakes. The call lasts until 3 AM. Officially, it's a tie. Unofficially, you both stayed awake on purpose.`,
          mixed: `The bet gets renegotiated four times. By 2 AM neither of you remembers the stakes — only that you didn't want to hang up.`,
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 3
  {
    title: 'Secrets After Midnight', midnight: true,
    tagline: 'The later it gets, the more honest people become.',
    intro: `🕯️ Midnight Mode. The app's colours are darker tonight. Messages arrive slower, as if Nocturne wants you to think before you speak.`,
    scenes: [
      {
        id: 'c3s1', type: 'choice', title: 'The Unread Message', time: '12:43 AM',
        text: `12:43 AM. The room is dark except for your phone.`,
        p1: `Your phone lights up. A message from {you}: **“Are you still awake, or am I the only one thinking about tonight?”**`,
        p2: `You sent it before you could talk yourself out of it: **“Are you still awake, or am I the only one thinking about tonight?”** It says *Delivered*. Not *Read*. What are you doing while you wait?`,
        c1: [
          ['tease', `“Unfortunately, yes. You're distracting me.”`],
          ['funny', `“Who said I was thinking about you?”`],
          ['sweet', `“Maybe I was waiting for your message.”`],
          ['bold', `Send a voice-note challenge: “Call me in 60 seconds or lose your chance.”`],
        ],
        c2: [
          ['shy', `Staring at the screen, regretting everything.`],
          ['tease', `Already typing a follow-up: “That was a test. You passed.”`],
          ['mystery', `Turning your phone face-down. Let them wonder.`],
          ['sweet', `Smiling at the ceiling like an idiot.`],
        ],
        custom: true,
        after: {
          same: `*Read* appears. Then *Typing…*. Then a reply that makes the dark room feel a lot less dark.`,
          mixed: `Two very different nights on two different screens — and somehow they end in the same place: neither of you sleeps before 2 AM.`,
        },
      },
      {
        id: 'c3s2', type: 'write', title: 'Memory Vault: The First Conversation', time: '1:02 AM', vault: true, feature: 'Memory Vault',
        text: `🗝️ Memory Vault unlocked. This one isn't fiction. It's about the two of you — the real ones.`,
        prompt: {
          base: `What do you remember about the very first conversation you two ever had?`,
          light: `What's the funniest thing you remember from your first conversation?`,
          deep: `What do you remember feeling during your very first conversation?`,
        },
        placeholder: 'I remember…',
      },
      {
        id: 'c3s3', type: 'task', title: 'Secret Confession', time: '1:14 AM', envelope: 'purple', feature: 'Locked Envelopes',
        text: `💜 A purple envelope, warm to the touch. Inside: one confession card each.`,
        challenge: {
          base: `Confess something small you've never told {you} — a tiny secret, a silly habit, a thought you once had about them. Tell them on WhatsApp or in a Secret Inbox letter.`,
          light: `Confess the most embarrassing thing you've done because of {you} (texting-wise, at least).`,
          deep: `Confess the moment you first realised {you} was different from everyone else. Send it as a voice note.`,
        },
      },
      {
        id: 'c3s4', type: 'choice', title: 'The Voice Note', time: '1:26 AM',
        text: `A voice note appears in your chat — but neither of you sent it. Eleven seconds of rain, a distant train announcement, and a whisper: *“Platform zero. Don't be late.”*`,
        c: [
          ['mystery', `Replay it ten times and write down every sound.`],
          ['bold', `“Was that you?” — accuse {you} immediately.`],
          ['shy', `Pretend you didn't hear it. Some things are scarier at 1 AM.`],
          ['funny', `“Okay, which one of us is being haunted?”`],
        ],
        custom: true,
        after: {
          same: `You both react exactly the same way — and that's the creepiest and sweetest part. Whoever sent it knows you two well.`,
          mixed: `One of you plays detective, the other one doesn't. Together you notice something: the train in the background is announcing *your* names.`,
        },
      },
      {
        id: 'c3s5', type: 'choice', title: 'The Second Black Envelope', time: '1:51 AM', envelope: 'black', clue: 2, feature: 'Locked Envelopes',
        text: `Another black envelope. Thicker this time. On the back, in silver ink: *“For the ones who stay awake.”*`,
        c: [
          ['sweet', `Open it together, on a call.`, { clue: true }],
          ['mystery', `Open it alone first. Then decide what to share.`, { clue: true }],
          ['tease', `“You open it. If it's cursed, it's your curse.”`, { clue: true }],
          ['shy', `Leave it sealed until tomorrow.`],
        ],
        after: {
          clue: `Inside: the second piece of the map — a railway line drawn through the stars, ending at a building marked with a tiny envelope. 🗺️ *Map piece 2 of 3 found.*`,
          noclue: `By morning the envelope is gone. On the screen, one line: *“Patience is also an answer.”*`,
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 4
  {
    title: 'Dangerous Chemistry',
    tagline: 'Careful. This is the part where it stops being a game.',
    intro: `Nocturne has a new button tonight. It's red. It says **DARE**. Neither of you remembers agreeing to this.`,
    scenes: [
      {
        id: 'c4s1', type: 'choice', title: 'The Red Button', time: '10:30 PM',
        text: `Someone pressed the red button. A dare appears on both screens.`,
        p1: `The dare is for you: *“Tell {you} what you'd do if they were sitting next to you right now.”*`,
        p2: `You pressed the button. The dare landed on {you}. You get to watch them squirm. How do you play it?`,
        c1: [
          ['sweet', `“I'd probably just… lean on your shoulder and stop talking.”`],
          ['bold', { base: `“Steal your hoodie. Then you.”`, light: `“Steal your hoodie. That's it. That's the dare.”` }],
          ['funny', `“Make you watch my favourite terrible movie. Twice.”`],
          ['tease', `“Wouldn't you like to know.”`],
        ],
        c2: [
          ['tease', `“Take your time. I'm enjoying this.”`],
          ['sweet', `“You can pass if you want. (Please don't.)”`],
          ['bold', `“Out loud. Voice note. Now.”`],
          ['funny', `Start a 10-second countdown with emojis.`],
        ],
        custom: true,
        after: {
          same: `The dare goes exactly the way you both secretly wanted it to. The red button glows a little brighter.`,
          mixed: `It's chaos — one of you is playing it cool and the other isn't. The red button flickers like it's laughing.`,
        },
      },
      {
        id: 'c4s2', type: 'guess', title: 'Would You Rather', time: '10:52 PM', feature: 'Choose for Each Other',
        text: `❤️ Choose for Each Other. Pick for yourself — then guess {you}.`,
        q: `Would you rather spend one night together on…`,
        gq: `Which one did {you} pick?`,
        opts: [['bold', 'A rooftop at midnight, the whole city below'], ['sweet', 'A balcony during a slow summer rain'], ['mystery', 'An empty train at 3 AM going anywhere'], ['funny', 'A 24-hour diner and too many pancakes']],
      },
      {
        id: 'c4s3', type: 'task', title: 'Romantic Challenge', time: '11:15 PM', envelope: 'red', doneFlag: 'red4', feature: 'Locked Envelopes',
        text: `❤️ A red envelope. Sealed with wax. It says: *“Complete this together and something golden will open later.”*`,
        challenge: {
          base: `Send {you} a voice note finishing this sentence: “The first thing I'd do if I could see you right now is…”`,
          light: `Send {you} the most romantic message you can write in exactly 7 words. Count them.`,
          deep: `Record a voice note telling {you} one thing about them that makes the distance feel smaller.`,
        },
      },
      {
        id: 'c4s4', type: 'choice', title: 'Almost', time: '1:02 AM',
        text: `You're on a call neither of you wants to end. There's a pause — the kind that means someone is about to say something important.`,
        p1: `{you} starts: “Hey, can I tell you someth—” and the call glitches. When it reconnects, they say “never mind.” What do you do?`,
        p2: `You almost said it. The call glitched at the worst moment, you lost your nerve and said “never mind.” Now {you} is quiet. What do you do?`,
        c1: [
          ['bold', `“No. You don't get to ‘never mind’ me. Say it.”`],
          ['sweet', `“Okay. Whenever you're ready. I'm not going anywhere.”`],
          ['tease', `“Fine. I'll just assume it was a confession of undying love.”`],
          ['shy', `Let it go… but you can't stop thinking about it.`],
        ],
        c2: [
          ['bold', `Say it anyway: “I think about you more than I should.”`],
          ['shy', `“It was nothing. Really.” (It was not nothing.)`],
          ['funny', `“I was going to say your Wi-Fi is terrible.”`],
          ['sweet', `“I'll tell you. Just… not tonight. Soon.”`],
        ],
        custom: true,
        after: {
          same: `The silence after is the comfortable kind. Whatever almost got said is still there between you — but now it feels like a promise.`,
          mixed: `One of you pushed and one of you pulled, and somehow it worked. The word *almost* has never felt so loud.`,
        },
      },
      {
        id: 'c4s5', type: 'pick', kind: 'soundtrack', title: 'Soundtrack: Dangerous Chemistry', time: '1:30 AM', feature: 'Soundtrack Mode',
        text: `🎧 Pick the song that's playing in your head right now.`,
        opts: ['danger', 'ache', 'drive', 'golden'],
      },
    ],
  },
  // ------------------------------------------------------------------ 5
  {
    title: 'The Locked Heart',
    tagline: 'Some doors open with a key. Some open with a memory.',
    intro: `A package icon appears in Nocturne. It wasn't there a second ago. It's addressed to both of you.`,
    scenes: [
      {
        id: 'c5s1', type: 'lock', title: 'The Locked Box', time: '11:58 PM', flag: 'lock5',
        text: `Inside the package: a wooden box with a heart-shaped lock and a note — *“The key is a word only the two of you would choose. You must both enter the same one.”*`,
        prompt: `Type one word that describes your relationship. If you both type the same word, the box opens.`,
        hint: 'No discussing it first — trust your instinct.',
      },
      {
        id: 'c5s2', type: 'write', title: 'Memory Vault: Little Habits', time: '12:10 AM', vault: true, feature: 'Memory Vault',
        text: `🗝️ The Memory Vault opens another drawer. Inside: things you only notice when you really pay attention.`,
        prompt: {
          base: `Name a little habit of {you}'s that you secretly love.`,
          light: `Name a little habit of {you}'s that is honestly ridiculous (but you'd miss it).`,
          deep: `Name a little habit of {you}'s you'd recognise anywhere — even with your eyes closed.`,
        },
        placeholder: 'The way you…',
      },
      {
        id: 'c5s3', type: 'choice', title: 'The Key Inside', time: '12:24 AM',
        text: `Whether the lock opened or not, a small brass key slides out of the box's false bottom. It's engraved with two tiny initials: **{p1i} & {p2i}**.`,
        c: [
          ['sweet', `Keep it. Some keys are meant to be kept, not used.`],
          ['mystery', `Look for the lock it belongs to. There's always a lock.`],
          ['bold', `Give it to {you}: “You hold on to this. I trust you.”`],
          ['funny', `Wear it as a necklace and make it your entire personality.`],
        ],
        custom: true,
        after: {
          same: `You both make the same choice about the key — and Nocturne quietly adds a line to your profile: *“Compatible: suspiciously.”*`,
          mixed: `You disagree about the key, and it doesn't matter. It's yours either way.`,
        },
      },
      {
        id: 'c5s4', type: 'guess', title: 'The Gesture', time: '12:40 AM', feature: 'Choose for Each Other',
        text: `❤️ Choose for Each Other — the soft edition.`,
        q: `Which gesture would melt you fastest?`,
        gq: `Which one melts {you}?`,
        opts: [['sweet', 'A long voice note just to say goodnight'], ['bold', 'A surprise visit with no warning'], ['funny', 'A meme that is SO us'], ['shy', 'Remembering a tiny detail I mentioned once']],
      },
      {
        id: 'c5s5', type: 'task', title: 'The Golden Envelope', time: '1:00 AM', envelope: 'golden', golden: true, requires: 'red4', feature: 'Locked Envelopes',
        text: `💛 A golden envelope appears, glowing faintly. It only opens for two people who both finished the Red Envelope.`,
        challenge: `✨ Special surprise unlocked: a Couple Title, just for you two. To accept it, plan one real thing for this week — a call, a movie night, a song swap — and tell {you} what it is.`,
      },
    ],
  },
  // ------------------------------------------------------------------ 6
  {
    title: 'Our Imaginary World',
    tagline: 'If you can’t share a city yet, build one.',
    intro: `Nocturne hands you a blank map and a single instruction: *“Draw the place where your story lives.”*`,
    scenes: [
      {
        id: 'c6s1', type: 'pick', kind: 'world', key: 'world', title: 'Build Our World: The Home', time: '10:00 PM',
        text: `Where do you two live, in the world that's only yours?`,
        opts: [
          ['sweet', 'A tiny flat above a bakery that always smells of bread'],
          ['mystery', 'An old house by the sea with a locked attic'],
          ['bold', 'A penthouse in a city that never sleeps'],
          ['funny', 'A cottage with too many plants and one very judgemental cat'],
          ['shy', 'A mountain cabin with no Wi-Fi and lots of blankets'],
        ],
      },
      {
        id: 'c6s2', type: 'pick', kind: 'world', key: 'ritual', title: 'Build Our World: Sundays', time: '10:12 PM',
        text: `Every Sunday in your world, you two…`,
        opts: [
          ['sweet', 'make pancakes and burn at least one'],
          ['bold', 'go on a spontaneous trip somewhere new'],
          ['funny', 'have a movie marathon and argue about the endings'],
          ['shy', 'do absolutely nothing, together, in comfortable silence'],
          ['tease', 'dance badly in the kitchen'],
        ],
      },
      {
        id: 'c6s3', type: 'choice', title: 'The Map Comes Alive', time: '11:40 PM',
        text: `As you finish building, the map starts to glow. A road appears that neither of you drew — leading out of your little world toward a railway station with no name.`,
        c: [
          ['mystery', `Follow the road. Obviously.`],
          ['sweet', `Stay in the world you built. It's perfect.`],
          ['bold', `Race {you} to the station.`],
          ['funny', `“Who keeps drawing on our map?? Rude.”`],
        ],
        custom: true,
        after: {
          same: `You move together, like you've done this before. The station lights flicker on as you get closer — as if they recognise you.`,
          mixed: `You argue about it all the way there. Somehow, you both end up at the station anyway.`,
        },
      },
      {
        id: 'c6s4', type: 'write', title: 'Three Words', time: '11:55 PM', letter: 'Three words',
        text: `On the station wall, someone has written thousands of messages in chalk. There's space for exactly one more.`,
        prompt: {
          base: `Describe a perfect ordinary day together — in exactly three words.`,
          light: `Describe your perfect lazy day together in three words. Snacks count as a word.`,
          deep: `Describe the day you finally don't have to say goodbye — in three words.`,
        },
        placeholder: 'word · word · word',
        max: 60,
      },
      {
        id: 'c6s5', type: 'choice', title: 'The Third Black Envelope', time: '12:20 AM', envelope: 'black', clue: 3, feature: 'Locked Envelopes',
        text: `At the station with no name, a vending machine sells only one thing: black envelopes. The price tag says: *one secret*.`,
        c: [
          ['sweet', `Pay with a sweet secret: something you admire about {you}.`, { clue: true }],
          ['mystery', `Pay with a dark secret. The machine hums approvingly.`, { clue: true }],
          ['funny', `Try to pay with a coupon. Somehow it works.`, { clue: true }],
          ['shy', `Walk away. Some machines shouldn't be fed.`],
        ],
        after: {
          clue: `The third piece completes the map. In the middle of the stars: a building called **THE MOON POST** — and a date, circled in silver: *tonight*. 🗺️ *Map piece 3 of 3 found.*`,
          noclue: `The machine sighs and switches off. Somewhere, a map stays unfinished.`,
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 7
  {
    title: 'The Midnight Date', midnight: true,
    tagline: 'Close your eyes. You’re not far apart anymore.',
    intro: `📸 Virtual Date Mode. For one night, Nocturne erases the distance. Wherever you choose to go, you'll both be there.`,
    scenes: [
      {
        id: 'c7s1', type: 'pick', kind: 'date', key: 'place', title: 'Choose the Date', time: '9:00 PM', feature: 'Virtual Date Mode',
        text: `Where are you going tonight? Choose in secret. If you choose the same place, the night will be perfect. If not… fate picks.`,
        opts: Object.keys(DATE_PLACES),
      },
      {
        id: 'c7s2', type: 'choice', title: 'Arrival', time: '9:30 PM', date: 'arrive',
        text: `{place:arrive}`,
        c: [
          ['sweet', `Walk straight to {you} and hug them for an unreasonably long time.`],
          ['tease', `Pretend you haven't seen them. Make them come to you.`],
          ['shy', `Wave awkwardly from a distance. Your heart is very loud.`],
          ['funny', `Arrive with snacks and announce: “I brought supplies.”`],
        ],
        custom: true,
        after: {
          same: `The first minute of the date goes exactly the way you both imagined. That never happens. It just did.`,
          mixed: `Your entrances are wildly different — and that's the first story you'll tell about tonight.`,
        },
      },
      {
        id: 'c7s3', type: 'pick', kind: 'soundtrack', title: 'Our Song Tonight', time: '10:05 PM', feature: 'Soundtrack Mode',
        text: `🎧 Somewhere nearby, music starts playing. What's the song?`,
        opts: ['soft', 'golden', 'drive', 'ache'],
      },
      {
        id: 'c7s4', type: 'choice', title: 'The Moment', time: '11:20 PM', date: 'moment',
        text: `{place:moment}`,
        c: [
          ['bold', `Take their hand without asking.`],
          ['sweet', `Say quietly: “I'm really glad it's you.”`],
          ['mystery', `Ask them a question no one has ever asked them.`],
          ['funny', `Start a slow dance… badly. On purpose.`],
        ],
        custom: true,
        after: {
          same: `Neither of you will remember the exact words later. You'll both remember the feeling.`,
          mixed: `It's not the moment either of you planned. It's better.`,
        },
      },
      {
        id: 'c7s5', type: 'write', title: 'Caption This', time: '11:48 PM', letter: 'Photo caption',
        text: `📸 Someone took a photo of you two tonight without you noticing. You're both laughing in it.`,
        prompt: `Write the caption for the photo.`,
        placeholder: 'us, at the…',
        max: 160,
      },
      {
        id: 'c7s6', type: 'choice', title: 'Walking Home', time: '12:30 AM', date: 'goodbye',
        text: `{place:goodbye}`,
        c: [
          ['sweet', `“Same time tomorrow?”`],
          ['tease', `“You owe me a second date. I'm keeping score.”`],
          ['shy', `Say nothing. Just walk a little slower.`],
          ['bold', `“I don't want this night to end.”`],
        ],
        custom: true,
        after: {
          same: `You say goodbye the same way, at the same time — and then neither of you hangs up.`,
          mixed: `The goodbye takes twenty minutes. That's how you know the date went well.`,
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 8
  {
    title: 'Things We Never Say',
    tagline: 'The drafts folder knows everything.',
    intro: `Nocturne has a new tab tonight: **DRAFTS**. It contains every message you ever typed to each other and didn't send. All of them.`,
    scenes: [
      {
        id: 'c8s1', type: 'choice', title: 'The Drafts Folder', time: '2:14 AM',
        text: `47 unsent drafts. Some are one word long. One of them is four paragraphs. Your thumb hovers.`,
        c: [
          ['shy', `Delete them all before anyone sees.`],
          ['bold', `Send one. Just one. The bravest one.`],
          ['sweet', `Read them again and smile at past-you.`],
          ['funny', `Rename the folder “Evidence” and lock it with a password.`],
        ],
        custom: true,
        after: {
          same: `You handle your drafts the same way. Nocturne notes this in your file under *“Terrifyingly similar.”*`,
          mixed: `One of you is brave tonight and one of you is careful. That's a pretty good balance, actually.`,
        },
      },
      {
        id: 'c8s2', type: 'write', title: 'I Never Told You', time: '2:30 AM', letter: 'Things I never said',
        text: `💌 One draft, written fresh. Sealed until you've both sent yours.`,
        prompt: {
          base: `Finish the sentence: “I never told you that…”`,
          light: `Finish the sentence: “I never told you that I secretly ___ when you ___.”`,
          deep: `Finish the sentence honestly: “I never told you that…” — say the thing you usually swallow.`,
        },
        placeholder: 'I never told you that…',
      },
      {
        id: 'c8s3', type: 'guess', title: 'One Thing', time: '2:44 AM', feature: 'Choose for Each Other',
        text: `❤️ Choose for Each Other. Imagine you could only say one thing to each other for a whole week.`,
        q: `What would you say every day?`,
        gq: `What would {you} say every day?`,
        opts: [['sweet', '“Goodnight. Sleep well.”'], ['tease', '“Admit it, you miss me.”'], ['bold', '“Come here.”'], ['funny', '“Did you eat?”']],
      },
      {
        id: 'c8s4', type: 'write', title: 'Memory Vault: The Future', time: '3:00 AM', vault: true, feature: 'Memory Vault',
        text: `🗝️ The last drawer of the Memory Vault isn't a memory. It's a plan.`,
        prompt: {
          base: `One thing about your future together that you think about more than you admit.`,
          light: `One completely ridiculous thing you want to do together someday.`,
          deep: `One quiet future moment with {you} that you've already imagined in detail.`,
        },
        placeholder: 'Someday…',
      },
      {
        id: 'c8s5', type: 'task', title: 'Things We Never Say', time: '3:12 AM', envelope: 'purple', doneFlag: 'purple8', feature: 'Locked Envelopes',
        text: `💜 A purple envelope with both your names on it. The seal is warm.`,
        challenge: {
          base: `Tell {you} one thing you appreciate about them that you've never said out loud — voice note, text, or a Secret Inbox letter.`,
          light: `Send {you} three things you appreciate about them. One can be a joke. Two must be real.`,
          deep: `Tell {you} about the moment you knew this was more than a game.`,
        },
      },
      {
        id: 'c8s6', type: 'task', title: 'The Golden Envelope Returns', time: '3:30 AM', envelope: 'golden', golden: true, requires: 'purple8', skipIf: 'golden',
        text: `💛 The golden envelope is back. It remembers you. It opens for two people who both finished tonight's Purple Envelope.`,
        challenge: `✨ Special surprise unlocked: your Couple Title! To accept it, plan one real thing for this week — a call, a movie night, a song swap — and tell {you} what it is.`,
      },
    ],
  },
  // ------------------------------------------------------------------ 9
  {
    title: 'The Last Secret', midnight: true,
    tagline: 'Every mystery ends with a door. This one has your names on it.',
    intro: `It's 3 AM. The map, the voice note, the black envelopes — tonight it all leads somewhere.`,
    scenes: [
      {
        id: 'c9s1', type: 'choice', title: 'The Moon Post', time: '3:00 AM', clueText: true,
        text: {
          base: `You only have pieces of the map, but the road seems to know the way. Through the fog, a building appears: **the Moon Post**.`,
          clues: `Your three map pieces fit together perfectly. The railway line leads to Platform 0 — and the Moon Post office, glowing silver at the end of it.`,
        },
        c: [
          ['mystery', `Walk in first.`],
          ['sweet', `Hold {you}'s hand and walk in together.`],
          ['bold', `Knock three times like you own the place.`],
          ['shy', `Wait at the door until {you} goes first.`],
        ],
        custom: true,
        after: {
          same: `You walk in the same way, at the same time. The bell above the door rings twice — once for each of you.`,
          mixed: `You walk in completely differently and the bell rings anyway, as if it's been waiting for this exact combination.`,
        },
      },
      {
        id: 'c9s2', type: 'choice', title: 'The Postmistress', time: '3:09 AM',
        text: `Behind the counter sits an old woman with silver hair and moon-shaped spectacles. She smiles like she's been expecting you for a very long time. *“The two who stay awake. I have a letter for you — but first, tell me: why did you keep opening the app?”*`,
        c: [
          ['sweet', `“Because talking to {you} felt like coming home.”`],
          ['tease', `“Honestly? Curiosity. And {you} is very distracting.”`],
          ['mystery', `“Because part of me knew it was leading somewhere.”`],
          ['funny', `“The notifications were very aggressive, ma'am.”`],
        ],
        custom: true,
        after: {
          same: `She laughs softly. *“Same answer. They always give the same answer, the ones who make it this far.”*`,
          mixed: `She nods slowly. *“Two different reasons. One destination. That's how it usually works.”*`,
        },
      },
      {
        id: 'c9s3', type: 'write', title: 'A Letter for a Bad Day', time: '3:20 AM', letter: 'For a bad day',
        text: `The postmistress slides two sheets of paper across the counter. *“Write a letter they can only open on a bad day.”*`,
        prompt: {
          base: `Write {you} a short letter for a bad day.`,
          light: `Write {you} an emergency letter for bad days. Include at least one terrible joke.`,
          deep: `Write {you} a letter for the day they doubt this — what should they remember?`,
        },
        placeholder: 'On your bad day…',
      },
      {
        id: 'c9s4', type: 'lock', title: 'The Last Lock', time: '3:33 AM', flag: 'lock9',
        text: `In the back of the office: a silver mailbox with both your names on it, and one last lock.`,
        prompt: `Type one word: what are you to each other?`,
        hint: 'Trust your instinct. Don’t overthink it.',
      },
      {
        id: 'c9s5', type: 'choice', title: 'The Letter With Your Names', time: '3:41 AM',
        text: `Inside the mailbox: a letter addressed to both of you, in handwriting you somehow recognise. The postmistress whispers: *“Read it now — or save it for the very end.”*`,
        c: [
          ['bold', `Read it now.`],
          ['sweet', `Save it for the end. Together.`],
          ['mystery', `Ask her who wrote it.`],
          ['shy', `Let {you} decide.`],
        ],
        custom: true,
        after: {
          same: `You agree without saying a word. The postmistress smiles: *“Then it will be waiting for you, at the edge of the world.”*`,
          mixed: `You can't agree, so she decides for you: *“The end, then. Some letters need a sunrise.”*`,
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 10
  {
    title: 'The Art of Falling',
    tagline: 'Falling isn’t the scary part. Landing alone is. You won’t.',
    intro: `This is the last night Nocturne will open. You both know it. The app's final screen is a rooftop at dawn.`,
    scenes: [
      {
        id: 'c10s1', type: 'choice', title: 'The Rooftop at the Edge of the World', time: '4:44 AM',
        text: `The city is quiet. Somewhere far away, the train from the voice note is pulling out of Platform 0. You're sitting side by side at the edge of the roof.`,
        c: [
          ['sweet', `“I don't want this to be the last night.”`],
          ['tease', `“So… are we going to talk about how you fell first?”`],
          ['bold', `“Whatever happens after this, I choose you.”`],
          ['funny', `“If this app deletes itself, I'm suing.”`],
          ['shy', `Say nothing. Lean your head on their shoulder.`],
        ],
        custom: true,
        after: {
          same: `Same words, same heartbeat. The sky turns from navy to violet.`,
          mixed: `What you say is different. What you mean is the same. The sky turns from navy to violet.`,
        },
      },
      {
        id: 'c10s2', type: 'guess', title: 'How Does It End?', time: '4:52 AM', feature: 'Choose for Each Other',
        text: `❤️ One last round of Choose for Each Other.`,
        q: `How do you think your story ends?`,
        gq: `What did {you} answer?`,
        opts: [['sweet', 'Quietly — a normal Tuesday, finally in the same city'], ['bold', 'Dramatically — an airport, a run, a hug'], ['funny', 'Chaotically — like everything else we do'], ['mystery', 'It doesn’t end. It just changes chapters.']],
      },
      {
        id: 'c10s3', type: 'write', title: 'The Last Line', time: '4:58 AM', letter: 'The last line',
        text: `Nocturne opens a blank page. At the top: *“The Art of Falling — by {p1} & {p2}.”* There's room for exactly one more sentence.`,
        prompt: { base: `Write the last line of your story.`, light: `Write the last line of your story. (Bonus points if it makes {you} laugh.)` },
        placeholder: 'And then…',
        max: 220,
      },
      {
        id: 'c10s4', type: 'choice', title: 'The Last Step', time: '5:03 AM', final: true,
        text: `The sun is almost up. Nocturne gives you one final choice — and promises to remember it forever.`,
        c: [
          ['bold', `Confess everything. No drafts. No “never mind.”`, { end: 'confess' }],
          ['tease', `Make them laugh one last time — then say it.`, { end: 'tease' }],
          ['shy', `Write it in a letter instead. Some words deserve paper.`, { end: 'letter' }],
          ['sweet', `Ask them on a real date — in the real world.`, { end: 'date' }],
          ['mystery', `Say nothing. Just stay until the sun comes up.`, { end: 'stay' }],
        ],
        after: {
          same: `You both choose the same last step. Of course you do.`,
          mixed: `Two different last steps — and they fit together like they were always meant to.`,
        },
      },
    ],
  },
];

// Short reaction lines for every tone combination in a story choice. {A}/{B} are names.
export const PAIR_LINES = {
  'bold|bold': [`Two bold moves at once — Nocturne's screen literally flickers.`, `Neither of you is holding back tonight. Dangerous.`],
  'funny|funny': [`You're both laughing at your own jokes. And each other's. Mostly your own.`, `Two clowns, one chat. Iconic.`],
  'mystery|mystery': [`Two mysterious answers. You're both pretending to be calm. Neither of you is.`, `Two secrets meet in the dark and shake hands.`],
  'shy|shy': [`Two shy hearts, both waiting for the other to go first. Adorable.`, `So much unsaid. So much obviously felt.`],
  'sweet|sweet': [`Too sweet. Someone call a dentist.`, `Softness meets softness. Nocturne turns a shade pinker.`],
  'tease|tease': [`Two professional teasers. This could go on forever.`, `Smirk, meet smirk.`],
  'bold|funny': [`{A} goes all in, {B} makes it hilarious. Somehow it works.`],
  'bold|mystery': [`{A} is direct, {B} is a riddle. Sparks either way.`],
  'bold|shy': [`{A} takes the leap, {B} turns pink. Classic.`],
  'bold|sweet': [`{A} brings the fire, {B} brings the warmth. A dangerous combination.`],
  'bold|tease': [`{A} is bold, {B} is pretending not to be affected. ({B} is affected.)`],
  'funny|mystery': [`{B} is being mysterious and {A} is making jokes about it. Fair.`],
  'funny|shy': [`{A} breaks the tension, {B} is quietly grateful.`],
  'funny|sweet': [`{B} said something soft and {A} made it funny — the most romantic combination there is.`],
  'funny|tease': [`Pure chaos. {A} and {B} are basically a comedy duo now.`],
  'mystery|shy': [`{A} is being mysterious and {B} is hiding. Two people pretending not to care.`],
  'mystery|sweet': [`{B}'s honesty meets {A}'s secrets. Somebody's going to crack first.`],
  'mystery|tease': [`{A} has secrets. {B} is determined to find them.`],
  'shy|sweet': [`{B} is sweet, {A} is shy about how much they liked it.`],
  'shy|tease': [`{B} teases, {A} hides behind their phone. Predictable. Cute.`],
  'sweet|tease': [`{A} is sincere, {B} is smirking — and both are smiling at their screens.`],
};

export const ENDINGS = {
  confession: {
    title: 'The Midnight Confession', emoji: '🕯️',
    text: `At 4:59 AM, with the sun just touching the rooftops, {p1} and {p2} stopped pretending this was only a game. No drafts. No “never mind.” Just the truth, said out loud in voices that shook a little. Nocturne recorded it once — and then quietly deleted itself, as if it knew its job was done. Some love stories are slow. Yours waited for midnight, and then refused to wait any longer.`,
  },
  crime: {
    title: 'Partners in Crime', emoji: '🗝️',
    text: `You followed every clue, opened every black envelope and never let the other walk into the dark alone. The Moon Post now keeps a drawer with your names on it, reserved for future trouble. Whatever mystery comes next — a city, a distance, a secret — it doesn't stand a chance against {p1} and {p2}. Partners in crime. Partners in everything.`,
  },
  softest: {
    title: 'The Softest Secret', emoji: '🌸',
    text: `It was never about grand gestures. It was the goodnight voice notes, the tiny details remembered, the way {p1} and {p2} kept choosing the gentle answer when the dramatic one was right there. Your secret isn't dark at all. It's soft — the softest one Nocturne has ever kept. And it's safe.`,
  },
  letter: {
    title: 'The Unfinished Love Letter', emoji: '✉️',
    text: `Some words deserve paper. As the sun came up, {p1} and {p2} each started a letter — and neither finished it, because the best part hasn't happened yet. The Moon Post stamped them both *“To be continued.”* An unfinished love letter isn't a sad ending. It's a promise with the last page left blank on purpose.`,
  },
  teasing: {
    title: 'The Eternal Teasing Duo', emoji: '😏',
    text: `Ten chapters, a haunted app, a mysterious postmistress — and {p1} and {p2} still couldn't go five minutes without teasing each other. Nocturne gave up trying to make you serious and awarded you a permanent title: **The Eternal Teasing Duo**. Of course, behind every joke there was something real. You both know it. Neither of you will ever admit it first.`,
  },
  unexpected: {
    title: 'The Unexpected Romantic', emoji: '🌹',
    text: `Nocturne had {hero} figured out from chapter one: jokes, sarcasm, a strict no-feelings policy. And then, somewhere between the black envelopes and the sunrise, {hero} became the most romantic person in the story. {other} noticed. Everyone noticed. The app's final log entry reads: *“Subject fell. Hard. Denies everything.”*`,
  },
  date: {
    title: 'The Perfect Virtual Date', emoji: '🌙',
    text: `Of all the nights Nocturne gave you, one shone brightest: the {place}. You chose it together, you lived it together, and for a few hours the distance simply didn't exist. The app's final gift is a ticket with no expiry date — *valid for one real date, anywhere {p1} and {p2} want.*`,
  },
  hidden: {
    title: 'The Hidden Chapter', emoji: '🌌',
    text: `You found every piece of the map. You opened the last lock with the same word. So the postmistress finally hands you the letter with your names on it — and the handwriting is yours. Both of yours. *“Dear us,”* it begins, *“if you're reading this, we made it. The distance, the waiting, the late nights. Don't forget how it felt to fall. Keep falling.”* At the bottom, two signatures: {p1} & {p2}. Dated years from now.`,
  },
};

export const SOUNDTRACK_BY_ID = Object.fromEntries(SOUNDTRACKS.map(s => [s.id, s]));
export const ALL_SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map(s => ({ ...s, chapter: ci })));
void SOUNDTRACK_IDS;
