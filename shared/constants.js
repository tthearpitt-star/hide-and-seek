// Shared game constants (imported by both the server and the browser client).
// The server is the authority: the client only uses these for prediction and UI.

export const GAME = {
  MAX_PLAYERS: 2,
  WIN_SCORE: 5,

  // Phase durations (ms). The server can override these with env vars for tests.
  COUNTDOWN_MS: 3500,
  HIDE_MS: 20000,
  SEEK_MS: 90000,
  ROUND_END_MS: 6000,
  RESUME_MS: 3000,
  DISCONNECT_GRACE_MS: 60000,

  // Movement (metres / second)
  PLAYER_RADIUS: 0.35,
  HIDER_SPEED: 3.6,
  SEEKER_SPEED: 3.9,
  SPRINT_MULT: 1.55,
  STAMINA_DRAIN: 0.30, // fraction per second while sprinting
  STAMINA_REGEN: 0.18,

  // Interaction reach (client value; the server adds REACH_SLACK for latency)
  REACH_SPOT: 1.0,   // distance to a hiding-spot's furniture box
  REACH_DOOR: 1.9,   // distance to a door's centre
  REACH_CATCH: 1.8,  // seeker -> visible hider
  AUTO_CATCH: 0.95,  // bumping into the hider catches them
  REACH_SLACK: 0.55,

  SEARCH_LOCK_MS: 900,   // seeker is busy this long after checking a spot
  HIDE_COOLDOWN_MS: 600, // between hide / unhide toggles
  DOOR_COOLDOWN_MS: 350,
  JUMP_COOLDOWN_MS: 650,

  VIEW_DIST: 24,          // how far players can see each other
  VISIBLE_LINGER_MS: 350, // hysteresis so visibility doesn't flicker
  GIGGLE_AT_MS: [45000, 15000], // hider "giggles" (noise hint) at these seek times remaining

  TICK_HZ: 20,
  NAME_MAX: 14,
};

export const AVATARS = [
  { id: 'bunny', name: 'Bunny', emoji: '🐰', body: '#ffb3c8', belly: '#fff1f5', accent: '#ff7aa2' },
  { id: 'bear', name: 'Bear', emoji: '🐻', body: '#c98b5a', belly: '#f3d7b8', accent: '#8a5530' },
  { id: 'cat', name: 'Kitty', emoji: '🐱', body: '#ffb35c', belly: '#fff0d9', accent: '#e57a1f' },
  { id: 'panda', name: 'Panda', emoji: '🐼', body: '#f5f5f5', belly: '#ffffff', accent: '#2b2b33' },
  { id: 'frog', name: 'Froggy', emoji: '🐸', body: '#7ed67a', belly: '#e6fbd9', accent: '#3f9e45' },
  { id: 'fox', name: 'Fox', emoji: '🦊', body: '#ff8a4c', belly: '#fff3ea', accent: '#c4511c' },
];

export const AVATAR_IDS = AVATARS.map(a => a.id);

export const PHASES = ['lobby', 'countdown', 'hiding', 'seeking', 'roundEnd', 'matchEnd'];
export const ACTIVE_PHASES = new Set(['countdown', 'hiding', 'seeking', 'roundEnd']);

export const ERR = {
  ROOM_NOT_FOUND: 'Room not found. Check the code and try again.',
  ROOM_FULL: 'That room already has 2 players.',
  BAD_CODE: 'Room codes are 6 letters/numbers.',
  NOT_IN_ROOM: 'You are not in a room.',
  NO_SESSION: 'Please refresh the page.',
  RATE: 'Slow down!',
};
