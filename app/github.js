import { $ } from "./stage.js";

const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), text === null ? {} : { textContent: text }, props);
const NAMES = Object.fromEntries([...document.querySelectorAll(".works a")].map(a => [a.href.split("/").pop(), $("h3", a).textContent]));
NAMES["sewonzion86.github.io"] = "This page";

async function progress() {
  const box = $("#goals");
  const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); };
  let items;
  try { items = (await get("https://api.github.com/search/issues?q=user:sewonzion86+is:issue+is:public+label:%22next+step%22&per_page=100")).items; if (!items.length) throw new Error("empty"); }
  catch { try { items = await get("data/progress.json"); } catch { return; } }
  const goals = new Map();
  for (const i of items) {
    if (!i.milestone) continue;
    const repo = i.repository_url.split("/").pop(), id = `${repo}/${i.milestone.number}`;
    if (!goals.has(id)) goals.set(id, { repo, title: i.milestone.title, url: i.milestone.html_url, list: [] });
    goals.get(id).list.push(i);
  }
  const all = [...goals.values()].map(g => ({ ...g, done: g.list.filter(i => i.state === "closed").length })).sort((a, b) => b.done - a.done || b.list.length - a.list.length);
  if (!all.length) return;
  box.replaceChildren(...all.map(g => {
    const div = el("div", null, { className: "goal" }), ul = el("ul", null);
    div.append(el("a", `${NAMES[g.repo] || g.repo}: ${g.title}`, { href: g.url }), el("div", `${g.done} of ${g.list.length} ${g.list.length === 1 ? "step" : "steps"} done`), el("progress", null, { max: g.list.length, value: g.done, ariaLabel: `${g.title}: ${g.done} of ${g.list.length}` }));
    for (const i of g.list.sort((a, b) => a.number - b.number)) { const li = el("li", null, { className: i.state === "closed" ? "done" : "" }); li.append(el("a", i.title, { href: i.html_url })); ul.append(li); }
    div.append(ul);
    return div;
  }));
}

async function board() {
  try {
    const get = async url => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); return r.json(); };
    const rows = await get("https://raw.githubusercontent.com/sewonzion86/sewonzion86.github.io/main/data/leaderboard.json").catch(() => get("data/leaderboard.json"));
    if (!rows.length) return;
    $("#board tbody").replaceChildren(...rows.slice(0, 10).map((r, i) => {
      const tr = el("tr", null), who = el("td", null);
      who.append(r.user ? el("a", r.user, { href: `https://github.com/${encodeURIComponent(r.user)}` }) : r.name);
      tr.append(el("td", i + 1), who, el("td", `${r.down.toFixed(1)} m/s`), el("td", r.score));
      return tr;
    }));
  } catch { return; }
}
progress(); board();
