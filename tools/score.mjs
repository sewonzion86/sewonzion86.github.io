import fs from "node:fs";
import { replay } from "../app/titan-physics.js";

const file = new URL("../data/leaderboard.json", import.meta.url), text = new URL("../README.md", import.meta.url);

export function add(board, user, code) {
  const found = /T1-[0-4]-[0-9a-z_.]{3,8000}/.exec(code || "");
  const run = found && replay(found[0]);
  if (!run) return { board, note: "I could not read the flight code. Please use the button on the page after your landing." };
  if (!run.whole) return { board, note: "In this flight the lander did not survive, so it does not count. Try again." };
  const row = { user, score: run.score, down: +run.down.toFixed(2), side: +run.side.toFixed(2), away: +run.away.toFixed(1), out: run.out };
  const old = board.find(r => r.user === user);
  if (old && old.score >= run.score) return { board, note: `This landing gives ${run.score} points. Your ${old.score} points on the board are better, so they stay.` };
  const next = [...board.filter(r => r.user !== user), row].sort((a, b) => b.score - a.score).slice(0, 100), place = next.indexOf(row) + 1;
  return { board: next, note: `I flew your landing again: **${run.score} points**, touchdown at ${run.down.toFixed(1)} m/s, ${run.away.toFixed(1)} m from the middle of the pad${run.out ? ", with one engine off" : ""}. That is place ${place} on the [score board](https://sewonzion86.github.io/#progress).` };
}

export function table(board) {
  return ["| Place | Pilot | Touchdown | Points |", "|---:|---|---:|---:|", ...board.slice(0, 10).map((r, i) => `| ${i + 1} | ${r.user ? `[${r.user}](https://github.com/${r.user})` : r.name} | ${r.down.toFixed(1)} m/s | ${r.score} |`)].join("\n");
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const user = process.env.PILOT || "";
  if (!/^[A-Za-z0-9-]{1,39}$/.test(user)) throw new Error("No pilot");
  const { board, note } = add(JSON.parse(fs.readFileSync(file)), user, process.env.CODE);
  fs.writeFileSync(file, JSON.stringify(board, null, 1) + "\n");
  fs.writeFileSync(text, fs.readFileSync(text, "utf8").replace(/<!-- board -->[\s\S]*<!-- end -->/, `<!-- board -->\n${table(board)}\n<!-- end -->`));
  fs.writeFileSync("answer.md", note + "\n");
}
