"use strict";
/* Landing page: draws the characters and swaps the download button on phones. */
$("#hello").innerHTML = mascot("hello", 300);
$("#types").innerHTML = (Object.keys(LOOKS) as Look[]).filter(id => id !== "hello").map(id => `<li>${mascot(id, 200)}<b>${LOOKS[id].name.slice(4)}</b></li>`).join("");

const copied = (b: HTMLElement, text: string, done: string) => navigator.clipboard.writeText(text).then(() => { const was = b.textContent; b.textContent = done; setTimeout(() => b.textContent = was, 1800); }, () => {});
$("#copy").addEventListener("click", e => copied(e.target as HTMLElement, $("#cmd").textContent, "Copied"));

// iPads call themselves Macs, but Macs have no touch screen.
const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (phone) {
  $("[data-fine]").textContent = "It's a Mac app.";
  for (const a of $$<HTMLAnchorElement>("[data-get]")) {
    a.textContent = "Send it to my Mac"; a.href = "/";
    a.addEventListener("click", e => {
      e.preventDefault(); gtag("event", "send_to_mac");
      if (navigator.share) navigator.share({ url: "https://messages.simonilincev.com/" }).catch(() => {});
      else copied(a, "https://messages.simonilincev.com/", "Link copied");
    });
  }
} else for (const a of $$("[data-get]")) a.addEventListener("click", () => { gtag("event", "download"); for (const f of $$("[data-fine]")) f.textContent = "Now open iMessage-Wrapped.dmg in your Downloads."; });

const demo = $<HTMLIFrameElement>(".show iframe"), ready = () => demo.classList.add("ready");
if (demo.contentWindow!.app) ready(); else demo.addEventListener("load", ready);
