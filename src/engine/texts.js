// Text generation for races, practice and time trials.
// All sentences are original, written for TYPE RUSH.

export const SENTENCES = [
  'The neon lights flicker as the engines roar to life on the starting grid.',
  'Every keystroke pushes your car a little closer to the finish line.',
  'Fast fingers win races, but accurate fingers win championships.',
  'The rain made the track slippery, so every driver had to stay focused.',
  'A calm mind and steady hands are the secret weapons of every great racer.',
  'She shifted into the next gear and watched the city blur past her window.',
  'The crowd cheered loudly when the underdog took the lead on the final lap.',
  'Practice a little every day and your typing speed will grow quickly.',
  'The mechanic tuned the engine late into the night before the big race.',
  'Thunder rolled across the desert as the racers sped toward the canyon.',
  'Keep your eyes on the next word and let your fingers find the keys.',
  'The fastest route is not always the shortest one on a winding road.',
  'Bright sparks flew from the rear bumper as the car scraped the barrier.',
  'Our team studied the map carefully and planned every turn in advance.',
  'He trusted his instincts and pushed the pedal all the way to the floor.',
  'Small mistakes add up, so fix them quickly and keep moving forward.',
  'The northern lights danced above the frozen pass during the night race.',
  'Victory tastes sweeter when you know you earned every single meter.',
  'The pit crew changed four tires in less time than it takes to blink.',
  'A good rhythm is worth more than short bursts of reckless speed.',
  'The old garage smelled of oil, rubber, and a hundred forgotten dreams.',
  'Silver clouds drifted over the mountains while the engines warmed up.',
  'Focus on accuracy first, because speed always follows a clean technique.',
  'The final corner is where legends are made and rivals are left behind.',
  'Bold drivers take risks, but wise drivers know exactly when to brake.',
  'The scoreboard flashed green as the first car crossed the checkered line.',
  'Learning to type without looking at the keys changes everything.',
  'The road ahead was empty, quiet, and perfect for a midnight sprint.',
  'Each lap taught her something new about the car and about herself.',
  'Strong habits are built one small and patient step at a time.',
]

export const WORDS = (
  'the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us road race car fast speed gear track lane turn boost drive engine wheel brake shift power light night city storm river stone field metal glass smoke flame spark rocket thunder neon focus rhythm steady quick sharp bright clear calm bold swift final start finish line crowd cheer score level pilot rival team pit crew tire fuel lap corner bridge canyon desert forest winter summer north south east west orange purple green blue silver golden rapid clever simple strong gentle magic orbit signal pixel vector matrix motion energy launch circuit victory challenge practice keyboard finger letter word sentence typing record skill master legend rookie expert'
).split(' ')

function rand(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)]
}

// Builds a race passage of roughly `targetChars` characters from whole sentences.
export function makePassage(targetChars = 200, rng = Math.random) {
  const pool = [...SENTENCES]
  const out = []
  let len = 0
  while (len < targetChars && pool.length) {
    const i = Math.floor(rng() * pool.length)
    const s = pool.splice(i, 1)[0]
    out.push(s)
    len += s.length + 1
  }
  return out.join(' ')
}

// Random word stream for endless modes (practice, time trial).
export function makeWords(count = 30, rng = Math.random) {
  const out = []
  let prev = ''
  while (out.length < count) {
    const w = rand(WORDS, rng)
    if (w !== prev) out.push(w)
    prev = w
  }
  return out
}

export const RACE_LENGTHS = {
  short: { label: 'Short', chars: 120 },
  medium: { label: 'Medium', chars: 200 },
  long: { label: 'Long', chars: 320 },
}
