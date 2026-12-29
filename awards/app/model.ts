import items from "./projects.json" with { type: "json" };

export const origin = "https://github.com/Mondo-Robotics/awesome-beni";
export const snapshot = "9dd53c6cb65f59c04be7604d144769487a10f4d8";
export const categories = [
  {
    icon: "ear",
    name: "Best Ear of the Year",
    zh: "年度最佳耳朵",
    en: "Best Ear",
    q: "静音看 Beni 回头，哪对耳朵最有戏？",
    eq: "With the sound off, which ears tell the best story when Beni turns around?",
  },
  {
    icon: "works",
    name: "The “It Actually Works” Award",
    zh: "这居然能跑",
    en: "It Actually Works",
    q: "哪个点子听起来最离谱，作者却真把它做成了？先看演示，再投票。",
    eq: "Which wild idea made it all the way to a working demo? Check the evidence before voting.",
  },
  {
    icon: "dress",
    name: "Best Dressed Beni",
    zh: "最佳造型",
    en: "Best Dressed",
    q: "遮住耳朵，哪身装扮还能让你一眼认出它？",
    eq: "Cover the ears. Which look would you still recognize across the room?",
  },
  {
    icon: "part",
    name: "Best Supporting Part",
    zh: "最佳配角",
    en: "Supporting Part",
    q: "哪件小配件，装上就舍不得拆？",
    eq: "Which little invention would you miss the moment you took it off?",
  },
  {
    icon: "trick",
    name: "The “Who Taught It That?” Award",
    zh: "这谁教的？",
    en: "Who Taught It?",
    q: "哪项新本领，最让你想把朋友叫过来看？",
    eq: "Which new trick would you show every friend who walked in the door?",
  },
].map((cat) => ({
  ...cat,
  entries: items.filter((item) => item.category === cat.icon),
}));
export type Entry = (typeof items)[number];
export type Choice = { pick: string; reason: string };
export const blank = (): Choice[] =>
  categories.map(() => ({ pick: "", reason: "" }));
export const isVote = (v: Choice) => Boolean(v.pick && v.pick !== "skip");
export function valid(input: unknown, draft = false): input is Choice[] {
  if (!Array.isArray(input) || input.length !== categories.length) return false;
  return input.every(
    (v, i) =>
      v &&
      typeof v.pick === "string" &&
      typeof v.reason === "string" &&
      v.reason.length <= 160 &&
      (v.pick === "skip" || (!v.pick && draft)
        ? v.reason === ""
        : v.pick === "none" ||
          categories[i].entries.some((e) => e.id === v.pick)),
  );
}
export type Saved = { answers: Choice[]; updated: number };
// The last choice in each category is No Award. Zero votes have no leaders.
export function rankVotes(votes: number[]) {
  const total = votes.reduce((a, b) => a + b, 0);
  const highest = Math.max(0, ...votes);
  const leaders = votes.flatMap((n, i) => (n > 0 && n === highest ? [i] : []));
  // No Award vetoes a shared first place. All other top projects win together.
  const winners = leaders.includes(votes.length - 1) ? [] : leaders;
  return {
    votes,
    total,
    leaders,
    winners,
    winner: leaders.length === 1 ? leaders[0] : -1,
  };
}
export type Tally = ReturnType<typeof rankVotes>[];
export function count(all: Choice[][]): Tally {
  return categories.map(({ entries }, index) => {
    const keys = [...entries.map((e) => e.id), "none"];
    const votes = keys.map(
      (k) => all.filter((row) => row[index].pick === k).length,
    );
    return rankVotes(votes);
  });
}
