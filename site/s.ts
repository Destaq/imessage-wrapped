"use strict";
/* A shared story. Everything shown here is read from the part of the link after the "#", which browsers keep to themselves.
   Wide screens play the same slides as the app. Phones get the full-screen version in phone.ts. */
const tall = () => innerWidth < 760 && innerHeight > innerWidth;
let story: Year | null = null, showing = "";

function show(fresh: boolean) {
  const want = tall() ? "cards" : "deck";
  if (!story || (want === showing && !fresh)) return;
  showing = want; document.documentElement.classList.toggle("tall", want === "cards");
  $("#cards").hidden = want !== "cards"; $("#layers").hidden = want === "cards";
  if (want === "cards") { deck = []; at = -1; $("#layers").innerHTML = ""; $("#chrome").hidden = $("#prev").hidden = $("#next").hidden = true; $("#typing").hidden = true; phoneStory.open(story); }
  else { phoneStory.close(); $("#typing").hidden = false; app.play(story, [story.year]); }
}
function read() {
  try { story = unpackStory(location.hash.slice(1)); } catch { story = null; }
  if (!story) {
    showing = ""; phoneStory.close();
    const said = location.hash.length > 1 ? ["this link got cut off", "ask for it again?"] : ["there's no story in this link", "want to make one?"], small = tall();
    document.documentElement.classList.toggle("tall", small); $("#cards").hidden = !small; $("#layers").hidden = small;
    if (small) $("#cards").innerHTML = `<div class="open">${mascot("hello", 110)}<div>${said.map(t => `<span class="bubble them">${t}${TAIL}</span>`).join("<br>")}</div></div><div class="end"><a class="make" href="/?utm_source=story">Make yours</a></div>`;
    else say(thread([bubble("them", said[0], "b", "--i:1"), bubble("them", said[1], "b", "--i:4"), `<a class="choice b dark" style="--i:8;align-self:flex-end" href="/?utm_source=story">Make yours</a>`]));
    return;
  }
  state.shared = true; state.hide = !story.named; state.data = story;
  state.order = new Map(story.top.map((t, i) => [String(t.id), i]));
  if (story.me) document.title = `${story.me}'s ${story.year} in texts`;
  show(true);
}
addEventListener("hashchange", read);
addEventListener("resize", () => show(false));
read();
