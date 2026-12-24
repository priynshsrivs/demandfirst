// Wishes no factory can fill. The matcher still gives its honest answer; this adds one line beside it.
const WISHES: [what: string, line: string][] = [
  ["(75 ?%? ?)?attendance|proxy", "Attendance cannot be pooled. Somebody always sends a proxy."],
  [
    "(dream |campus )?(placements?|job)|internship|\\d+ ?lpa( (job|package))?",
    "The only packages we do are made of cardboard.",
  ],
  ["(\\d+(\\.\\d+)? ?)?(cgpa|sgpa|gpa|pointer)|(good|full|pass) marks", "A better CGPA: minimum order, 400 hours."],
  ["(\\d+ hours? (of )?)?(sleep|neend|nap)", "Sleep is out of stock until the hackathon ends."],
  ["((cutting|masala|adrak|filter|hot|one|ek|garam) )*(chai|coffee)", "Chai sells fine without us."],
  [
    "win( (this|the))?( hackathon)?|(first|1st) prize|(impress )?judges?",
    "First prize: one verified team so far, and it is biased.",
  ],
  ["time|(deadline )?extension|\\d+ more (hours?|days?)", "More time: every team wants it, and no factory makes it."],
  ["(free )?(money|paisa)|(1|one|ek) crore", "Free money: plenty of buyers, no bids yet."],
  [
    "((working|fast|faster|stable|hostel|campus) )*wi-?fi( that works)?",
    "Wi-Fi that works: everyone wants it, nobody dares to bid.",
  ],
  ["bug[- ]?free code|code that works|working code|no bugs", "Bug-free code cannot be made in bulk. We tried."],
];
const FILLER = /^(please|pls|i|we|want|need|give|get|me|us|a|an|the|some|more|better|to|mujhe|humein|bas|just|my) /;
const REST = "( (chahiye|now|please|pls|bhai|yaar|tonight|today|abhi))*";
const RULES = WISHES.map(([what, line]) => [new RegExp(`^(${what})${REST}$`), line] as const);

/** The line for a wish, or null for everything a factory could make. */
export function wishFor(text: string): string | null {
  let t = text
    .toLowerCase()
    .replace(/[,!?]+|\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  while (FILLER.test(t)) t = t.replace(FILLER, "");
  return RULES.find(([rule]) => rule.test(t))?.[1] ?? null;
}
