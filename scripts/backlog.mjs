// Đọc docs/TASKS.md, tạo hoặc cập nhật nhãn, milestone và issue bằng GitHub CLI.
// Không tham số: chỉ xem. --sync: ghi lên GitHub.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const text = readFileSync(new URL("../docs/TASKS.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const milestones = [];
const tasks = [];
for (const part of text.split(/\n(?=## M\d+ )/).slice(1)) {
  const [, title, due] = part.match(/^## (M\d+ — .+?) · hạn (\d{4}-\d\d-\d\d)\n/) ?? assert.fail(`Sai tiêu đề mốc: ${part.slice(0, 60)}`);
  milestones.push({ title, due, description: part.match(/\n> (.+)/)?.[1] ?? "" });
  for (const card of part.split(/\n(?=### T)/).slice(1)) {
    const [, id, name] = card.match(/^### (T\d{2,3}) — (.+)\n/) ?? assert.fail(`Sai tiêu đề task: ${card.slice(0, 60)}`);
    const [, hours, date, deps, labels] =
      card.match(/\n- ⏱ (\d+) h · 📅 (\d{4}-\d\d-\d\d) · ⛓ (.+?) · 🏷 (.+)\n/) ?? assert.fail(`${id}: thiếu dòng ⏱ 📅 ⛓ 🏷`);
    tasks.push({
      id, hours, date, milestone: title, title: `${id} · ${name}`,
      deps: deps.match(/T\d{2,3}/g) ?? [], labels: ["task", ...labels.trim().split(/\s+/)],
      details: card.split("\n").slice(2).join("\n").trim(),
    });
  }
}
tasks.forEach((t, i) => {
  assert.equal(tasks.findIndex((x) => x.id === t.id), i, `${t.id}: trùng mã`);
  for (const mark of ["**Mục tiêu:**", "**Việc cần làm:**", "📁", "✅", "▶", "🧠"]) assert.ok(t.details.includes(mark), `${t.id}: thiếu ${mark}`);
  for (const d of t.deps) {
    const dep = tasks.slice(0, i).find((x) => x.id === d);
    assert.ok(dep && dep.date <= t.date, `${t.id}: phụ thuộc ${d} phải đứng trước và xong trước`);
  }
});

const body = (t, numbers) => `> Bản gốc: \`docs/TASKS.md\`. Sửa ở đó rồi chạy \`node scripts/backlog.mjs --sync\`.

**Ước lượng:** ${t.hours} giờ · **Hạn:** ${t.date.split("-").reverse().join("/")} · **Phụ thuộc:** ${t.deps.map((d) => `#${numbers[d]}`).join(", ") || "không"}

${t.details}

Điều kiện chung để đóng issue: mục 2 của \`CONTRIBUTING.md\`.
`;

const hours = tasks.reduce((sum, t) => sum + Number(t.hours), 0);
console.log(`${milestones.length} mốc, ${tasks.length} task, ${hours} giờ`);
if (!process.argv.includes("--sync")) {
  for (const t of tasks) console.log(`${t.date}  ${t.title}`);
  process.exit();
}

const gh = (args, input) => execFileSync("gh", args, { encoding: "utf8", input: input && JSON.stringify(input) });
const api = (path, method, data) => JSON.parse(gh(["api", path, "-X", method, "--input", "-"], data));
const list = (path) => JSON.parse(gh(["api", "--paginate", "--slurp", path])).flat();
const repo = "repos/{owner}/{repo}";

const colors = { P0: "b60205", P1: "d93f0b", P2: "fef2c0", task: "ededed", area: "5a0f28", type: "ff9c8f" };
const have = new Set(list(`${repo}/labels?per_page=100`).map((l) => l.name));
for (const name of new Set([...tasks.flatMap((t) => t.labels), "type:bug"]))
  if (!have.has(name)) api(`${repo}/labels`, "POST", { name, color: colors[name] ?? colors[name.split(":")[0]] });

const oldMilestones = list(`${repo}/milestones?state=all&per_page=100`);
const milestoneNumber = {};
for (const m of milestones) {
  const old = oldMilestones.find((x) => x.title.split(" ")[0] === m.title.split(" ")[0]);
  const data = { title: m.title, description: m.description, due_on: `${m.due}T12:00:00Z` };
  milestoneNumber[m.title] = api(`${repo}/milestones${old ? `/${old.number}` : ""}`, old ? "PATCH" : "POST", data).number;
}

const me = gh(["api", "user", "--jq", ".login"]).trim();
const oldIssues = list(`${repo}/issues?state=all&per_page=100`).filter((i) => !i.pull_request);
const numbers = {};
for (const t of tasks) {
  const old = oldIssues.find((i) => i.title.startsWith(`${t.id} · `));
  const data = { title: t.title, body: body(t, numbers), labels: t.labels, milestone: milestoneNumber[t.milestone] };
  numbers[t.id] = old
    ? api(`${repo}/issues/${old.number}`, "PATCH", data).number
    : api(`${repo}/issues`, "POST", { ...data, assignees: [me] }).number;
  console.log(`#${numbers[t.id]}  ${t.title}`);
}
