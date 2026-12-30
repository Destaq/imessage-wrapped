/* What Sources/Stats.swift works out for one year, and what a slide is made of. */
type Id = number;
interface Counted { id: Id; n: number }
interface Tally { k: string; n: number }
interface Word { w: string; n: number; x: number }
interface Person { first: string; name: string; photo?: string }
interface Friend {
  id: Id; total: number; days: number; streak: number; streakEnd: string; since?: string; emoji?: string;
  mine: number; theirs: number; months: number[][]; weeks: number[];
  sent?: number; iStart?: number; theyStart?: number;
}
interface Group { name: string; size: number; total: number; me: number; members: Counted[] }
interface Hit { text: string; date: string; n: number; icons: string[]; group: boolean; where: string }
interface Taps {
  given: number[]; got: number[]; givenTotal: number; gotTotal: number; custom: Tally[];
  fan?: Counted; funniest?: { id: Id; n?: number }; hit?: Hit;
}
interface StartRow { id: Id; me: number; them: number }

interface Year {
  year: number; me: string; partial: boolean; people: Record<string, Person>;
  sent: number; received: number; previous: number; elapsed: number; length: number; activeDays: number; startWeekday: number;
  peopleCount: number; groupCount: number; groupSent: number; night: number; sentWords: number; longestWords: number; longestTo?: { id: Id };
  days: number[]; hours: number[]; week: number[][]; letters: Record<string, number>;
  busiest: { index: number; date: string; n: number; with?: Counted | null };
  quiet: { days: number; from?: string; to?: string };
  nightPerson?: { id: Id; n?: number } | null;
  top: Friend[]; groups: Group[]; startRows: StartRow[];
  iStart: number; theyStart: number; replyMine: number; replyTheirs: number;
  emoji: Tally[]; emojiTotal: number; emojiKinds: number; theirEmoji: Tally[]; laughMine: Tally[]; laughTheirs: Tally[];
  signature: Word[]; tap: Taps; facts: Record<string, number>; traits: { id: Look; score?: number }[];
  /** Only in a story opened from a link. */
  groupTotal?: number; named?: boolean;
}

type Look = "hello" | "owl" | "lark" | "novelist" | "rapid" | "hype" | "ringleader" | "poet" | "icebreaker" | "loyalist" | "sprinter" | "ghost";
type Color = string | ((d: Year) => string);
interface Slide {
  id: string; bg: Color; fg: Color;
  when?: (d: Year) => unknown;
  under?: string;
  html: (d: Year) => string;
  start?: (el: HTMLElement, d: Year) => void;
  /** The part to keep when the slide is saved as a picture. */
  shot?: string;
}

interface Window {
  /** Set by the Mac app only. */
  tellApp?: (message: string) => void;
  /** A photo as a square AVIF of at most so many bytes, in base64. */
  shrinkPhoto?: (uri: string, size: number, most: number) => string | Promise<string>;
  DEMO: Year;
  __scale?: number;
  dataLayer: unknown[];
  app: PageApp;
}
/** What the Mac app calls in the page. */
interface PageApp {
  play(json: string | Year, years?: number[], city?: string): void;
  show(name: string, more?: string): void;
  shot(): void;
}
declare var app: PageApp, dataLayer: unknown[];
