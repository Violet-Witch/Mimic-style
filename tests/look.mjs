// 화면 확인: 견본 네 개를 진짜 크로미움에 그려서 검사하고 tests/look.png 로 찍음
// 실행: npm run look
import { execFileSync } from "child_process";
import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";
import { chromium } from "playwright";

const dir = path.dirname(fileURLToPath(import.meta.url));
const js = path.join(dir, ".look.js");
execFileSync(process.execPath, [path.join(dir, "..", "node_modules", "esbuild", "bin", "esbuild"), path.join(dir, "look-page.ts"), "--bundle", "--format=iife", `--outfile=${js}`, "--log-level=error"]);
const css = readFileSync(path.join(dir, "..", "styles.css"), "utf8");
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#888;font-family:sans-serif}
#out{display:grid;grid-template-columns:repeat(2,400px);gap:16px;padding:16px}${css}</style>
<div id="out"></div><div id="modes" style="display:grid;grid-template-columns:repeat(3,300px);gap:16px;padding:16px;background:#fff"></div>
<div id="looks" style="display:grid;grid-template-columns:repeat(3,300px);gap:16px;padding:16px;background:#555"></div>
<div id="memos" style="display:grid;grid-template-columns:repeat(3,320px);gap:16px;padding:16px;background:#fff"></div>
<div id="dark" style="display:grid;grid-template-columns:repeat(2,400px);gap:16px;padding:16px;background:#111"></div><script>${readFileSync(js, "utf8")}</script>`;
const page_path = path.join(dir, ".look.html");
writeFileSync(page_path, html);

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("file://" + page_path);
await page.waitForFunction(() => window.done);

let failed = 0;
const check = (name, ok, detail = "") => {
	console.log(`${ok ? "  ok " : "  !! "} ${name}${!ok && detail ? "\n      " + detail : ""}`);
	if (!ok) failed++;
};
const q = (sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent));
check("스크립트 오류 없음", errors.length === 0, errors.join("\n"));
check("카톡: 내 말은 오른쪽", (await page.$$("#out .mimic-kakao-row.is-mine")).length === 2);
check("카톡: 이어 보낸 말은 이름 한 번", (await q("#out .mimic-kakao-name")).join() === "민지,민지", (await q("#out .mimic-kakao-name")).join());
check("카톡: 같은 분 시간은 마지막에만", (await q("#out .mimic-kakao-time")).join() === "오후 3:12,오후 3:13,오후 3:15", (await q("#out .mimic-kakao-time")).join());
check("카톡: 등록한 사진 / 기본 모양", (await page.$$("#out .mimic-kakao .mimic-avatar img")).length === 2);
check("에타: 익명 번호·글쓴이", (await q("#out .mimic-eta-comment .mimic-eta-name")).join() === "익명1,익명(글쓴이),익명2,익명3", (await q("#out .mimic-eta-comment .mimic-eta-name")).join());
check("에타: 대댓글 2개", (await page.$$("#out .mimic-eta-comment.is-reply")).length === 2);
check("디씨: 추천·비추 칸, 조회는 위에", (await q("#out .mimic-dc-vote-key")).join() === "추천,비추" && (await q("#out .mimic-dc-view")).join() === "조회 1532");
check("디씨: 전체 댓글 수", (await q("#out .mimic-dc-comments-head")).join() === "전체 댓글 3개");
check("트위터: 인용 상자", (await q("#out .mimic-tw-quote-body")).join() === "오늘의 학식: 수제 돈가스");
check("트위터: 숫자 아이콘", (await page.$$("#out .mimic-tw-tweet.is-main .mimic-count svg")).length === 3);
check("사람마다 CSS용 이름표", (await page.$$eval('#out .mimic-kakao-row[data-name="민지"]', (e) => e.length)) === 3 && (await page.$$eval('#out .mimic-tw-tweet[data-handle="minji"]', (e) => e.length)) === 1);
check("트위터: 답글 사진", (await page.$$("#out .mimic-tw-tweet.is-reply .mimic-avatar img")).length === 1);

const shown = (sel) => page.$eval(sel, (e) => getComputedStyle(e).display !== "none");
check("읽기 모드: 짤만", (await shown("#reading .mimic")) && !(await shown("#reading .mimic-raw")));
check("라이브 미리보기: 글자만", !(await shown("#live .mimic")) && (await shown("#live .mimic-raw")));
check("라이브 미리보기: 글자 그대로", (await page.$eval("#live .mimic-raw", (e) => e.textContent)) === "민지: 쓰기 모드 확인\n나: 응");
check("쓰기 화면 속 끼워 넣은 노트는 짤", (await shown("#embed .mimic")) && !(await shown("#embed .mimic-raw")));
check("모드 없는 곳(견본)은 짤", (await shown("#out .mimic")) && !(await shown("#out .mimic-raw")));
const bg = (sel) => page.$eval(sel, (e) => getComputedStyle(e).backgroundColor);
const LIGHT = "rgb(186, 206, 224)", DARK = "rgb(42, 45, 49)";
check("옵시디언 다크면 짤도 다크", (await bg("#auto-dark .mimic-kakao")) === DARK, await bg("#auto-dark .mimic-kakao"));
check("늘 라이트는 다크 안에서도 라이트", (await bg("#force-light .mimic-kakao")) === LIGHT, await bg("#force-light .mimic-kakao"));
check("늘 다크는 라이트 안에서도 다크", (await bg("#force-dark .mimic-kakao")) === DARK, await bg("#force-dark .mimic-kakao"));
check("직접 고른 배경색이 이김", (await bg("#user-bg .mimic-kakao")) === "rgb(255, 204, 221)", await bg("#user-bg .mimic-kakao"));
check("다크에서 상대 말풍선도 어두움", (await bg("#auto-dark .is-other .mimic-kakao-bubble")) === "rgb(59, 63, 69)");
const ob = await page.$eval("#outline .is-other .mimic-kakao-bubble", (e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderTopWidth, s.borderTopStyle].join(); });
check("테두리만: 속은 비고 선만", /^rgba\(0, 0, 0, 0\),1(\.5)?px,solid$/.test(ob), ob);
check("테두리만: 꼬리 없음", (await page.$eval("#outline .is-first .mimic-kakao-bubble", (e) => getComputedStyle(e, "::before").display)) === "none");
check("배경 없음: 카톡 바탕 비움", (await bg("#clear .mimic-kakao")) === "rgba(0, 0, 0, 0)");
check("배경 없음: 에타 바탕·바깥 테두리 비움", (await bg("#clear-eta .mimic-eta")) === "rgba(0, 0, 0, 0)" && (await page.$eval("#clear-eta .mimic-eta", (e) => getComputedStyle(e).borderTopColor)) === "rgba(0, 0, 0, 0)");
const col = (sel, prop) => page.$eval(sel, (e, p) => getComputedStyle(e)[p], prop);
check("내 말풍선 색 + 어두우면 흰 글자", (await bg("#colors .is-mine .mimic-kakao-bubble")) === "rgb(91, 63, 209)" && (await col("#colors .is-mine .mimic-kakao-bubble", "color")) === "rgb(255, 255, 255)");
check("상대 말풍선 색 + 밝으면 검은 글자", (await bg("#colors .is-other .mimic-kakao-bubble")) === "rgb(255, 225, 236)" && (await col("#colors .is-other .mimic-kakao-bubble", "color")) === "rgb(17, 17, 17)");
check("테두리만이면 같은 색이 테두리", (await col("#colors-outline .is-other .mimic-kakao-bubble", "borderTopColor")) === "rgb(224, 69, 123)" && (await col("#colors-outline .is-mine .mimic-kakao-bubble", "borderTopColor")) === "rgb(91, 63, 209)");
check("다크 견본: 트위터 배경 검정", (await bg("#dark .mimic-twitter")) === "rgb(0, 0, 0)");
// 메모장
check("메모장: 내 말은 오른쪽, 그냥 쓴 줄", (await q("#memo-round .is-mine .mimic-memo-bubble")).join("|") === "응 뭔데|ㅋㅋ 알겠어", (await q("#memo-round .is-mine .mimic-memo-bubble")).join("|"));
check("메모장: 메모장 상자 둘 + 공유 문구", (await q("#memo-round .mimic-memo-note-text")).join("|") === "오늘 할 일\n빨래\n장보기|내 메모 하나" && (await q("#memo-round .mimic-memo-shared")).length === 2);
check("메모장: 기본은 상대 이름·사진 숨김", (await page.$$("#memo-round .mimic-memo-name, #memo-round .mimic-avatar")).length === 0);
check("메모장: 켜면 이어 말할 땐 한 번만 (조각 넘어가도)", (await q("#memo-people .mimic-memo-name")).join() === "너,너,민지", (await q("#memo-people .mimic-memo-name")).join());
check("메모장: 사람별 색", (await bg("#memo-people .is-other:last-child .mimic-memo-bubble")) === "rgb(255, 209, 224)", await bg("#memo-people .is-other:last-child .mimic-memo-bubble"));
check("메모장: 목록에 없는 사람은 기본색", (await bg("#memo-people .is-other .mimic-memo-bubble")) === "rgb(255, 255, 255)");
check("메모장: 공유 문구는 상자 오른쪽 아래 밖", await page.$eval("#memo-round .mimic-memo-shared", (e) => { const n = e.previousElementSibling.getBoundingClientRect(), r = e.getBoundingClientRect(); return r.top >= n.bottom && Math.abs(r.right - n.right) < 2; }));
const shape = (sel) => page.$eval(sel, (e) => { const s = getComputedStyle(e); return [s.borderTopLeftRadius, s.borderTopStyle, s.clipPath === "none" ? "" : "clip"].join(); });
check("모양: 기본은 둥글게", (await shape("#memo-round .mimic-memo-bubble")) === "14px,none,");
check("모양: 테두리", (await shape("#memo-outline .mimic-memo-bubble")).startsWith("14px,solid"));
check("모양: 접힌 네모 (상자도)", (await shape("#memo-folded .mimic-memo-bubble")) === "2px,none,clip" && (await shape("#memo-folded .mimic-memo-note")) === "2px,none,clip");
check("메모장 다크", (await bg("#memo-dark .mimic-memo")) === "rgb(31, 31, 31)");
check("메모장 배경 없음 + 메모장 색", (await bg("#memo-clear .mimic-memo")) === "rgba(0, 0, 0, 0)" && (await bg("#memo-clear .mimic-memo-note")) === "rgb(205, 232, 255)");
check("조각 둘이 틈 없이 이어짐", await page.$eval("#memo-round", (h) => { const [a, b] = h.children; return Math.abs(a.getBoundingClientRect().bottom - b.getBoundingClientRect().top) < 1; }));
// 글꼴·추가 CSS
const font = (sel) => page.$eval(sel, (e) => getComputedStyle(e).fontFamily);
check("글꼴: 기본은 시스템(옵시디언 글꼴 변수)", !(await font("#out .mimic-kakao")).includes("Apple SD Gothic Neo"), await font("#out .mimic-kakao"));
check("글꼴: 미믹 고딕 고르면 그 목록", (await font("#memo-people .mimic-memo")).startsWith('"Apple SD Gothic Neo"'));
check("추가 CSS: 카톡 짤에 먹음", (await col("#out .mimic-kakao-name", "color")) === "rgb(255, 0, 0)");
check("추가 CSS: 다른 짤엔 안 먹음", (await col("#memo-people .mimic-memo-name", "color")) !== "rgb(255, 0, 0)");
check("설정 탭: 좁은 폭에서도 한 줄", await page.$$eval("#tabs .mimic-tab", (bs) => bs.every((b) => b.offsetTop === bs[0].offsetTop)));
// 선·글자가 바로 뒤 배경과 충분히 차이 나는지 (대비 비율)
const contrast = (sel, what) => page.$eval(sel, (el, what) => {
	const parse = (c) => { const m = c.match(/[\d.]+/g); const [r, g, b, a = 1] = m.map(Number); return { r, g, b, a: m.length > 3 ? a : 1 }; };
	const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
	const bgOf = (e) => { const st = []; for (; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0) { st.push(c); if (c.a >= 1) break; } } let r = { r: 255, g: 255, b: 255, a: 1 }; for (const c of st.reverse()) r = over(c, r); return r; };
	const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
	const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
	const cs = getComputedStyle(el);
	if (what === "border") { const out = bgOf(el.parentElement); return cr(over(parse(cs.borderTopColor), out), out); }
	if (what === "rule") { const bg = bgOf(el); const m = cs.backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]{6}/gi); return cr(over(parse(m.at(-1)), bg), bg); }
	const bg = bgOf(el); return cr(over(parse(cs.color), bg), bg);
}, what);
for (const [id, label] of [["#memo-outline", "라이트"], ["#memo-outline-dark", "다크"]]) {
	const a = await contrast(`${id} .is-other .mimic-memo-bubble`, "border"), m = await contrast(`${id} .is-mine .mimic-memo-bubble`, "border"), n = await contrast(`${id} .mimic-memo-note`, "border");
	check(`메모장 테두리 ${label}: 상대·나·메모장 선이 보임`, a >= 1.5 && m >= 1.5 && n >= 1.5, [a, m, n].map((x) => x.toFixed(2)).join(" "));
}
for (const [id, label] of [["#memo-round", "라이트"], ["#memo-dark", "다크"]]) {
	const v = await contrast(`${id} .mimic-memo-note`, "rule");
	check(`메모장 줄 ${label}: 보임`, v >= 1.3, v.toFixed(2));
}
const rc = await page.$eval("#memo-clear .mimic-memo-note", (e) => getComputedStyle(e).backgroundImage);
check("메모장 색만 고르면 줄도 그 색 계열", !rc.includes("226, 211, 131") && /\d/.test(rc), rc.slice(0, 120));
const ko = await contrast("#outline .is-mine .mimic-kakao-bubble", "border");
check("카톡 테두리만 라이트: 내 말풍선 선이 보임", ko >= 1.5, ko.toFixed(2));
const kd = await contrast("#clear .mimic-kakao-date span", "text");
check("카톡 배경 없음 라이트: 날짜 글자 읽힘", kd >= 3, kd.toFixed(2));
const box = (sel) => page.$eval(sel, (e) => ({ w: Math.round(e.getBoundingClientRect().width), f: parseFloat(getComputedStyle(e.querySelector(".mimic-kakao-bubble")).fontSize), r: e.querySelector(".mimic-kakao-bubble").getBoundingClientRect().height }));
const sb = await box("#size-base .mimic"), s6 = await box("#size-600 .mimic"), sf = await box("#size-full .mimic"), sp = await box("#size-phone .mimic");
check("너비 기본 400px, 600px 고르면 600px", sb.w === 400 && s6.w === 600, `${sb.w} ${s6.w}`);
check("꽉 차게 + 130%: 칸 폭(700px)을 안 넘고 말풍선이 1.3배", sf.w === 700 && Math.abs(sf.r / sb.r - 1.3) < 0.08, `${sf.w} ${(sf.r / sb.r).toFixed(2)}`);
check("폰 폭에서 150%: 화면 밖으로 안 나감", sp.w <= 340, String(sp.w));
await page.locator("#sizes").screenshot({ path: path.join(dir, "look-sizes.png") });
await page.locator("#memos").screenshot({ path: path.join(dir, "look-memo.png") });
await page.locator("#looks").screenshot({ path: path.join(dir, "look-colors.png") });
await page.locator("#dark").screenshot({ path: path.join(dir, "look-dark.png") });
await page.locator("#modes").screenshot({ path: path.join(dir, "look-modes.png") });

await page.locator("#out").screenshot({ path: path.join(dir, "look.png") });
await browser.close();
console.log(failed ? `\n실패 ${failed}개` : "\n전부 통과 (tests/look.png)");
process.exit(failed ? 1 : 0);
