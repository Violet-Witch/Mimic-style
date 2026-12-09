// 진짜 브라우저에서 그려 보는 페이지 (tests/look.mjs 가 묶어서 띄움)
import { renderBlock, renderMemoSection } from "../src/render";
import { parseMemo } from "../src/parse";
import { MIMIC_GOTHIC, scopeCss } from "../src/themes";
import { Skin } from "../src/parse";

const SAMPLES: [Skin, string][] = [
	["kakao", "[2024년 1월 3일 수요일]\n민지: 언니 (오후 3:12)\n민지: 오늘 학식 뭐야 (오후 3:12)\n나: 돈가스 (오후 3:13)\n나: 근데 맛없음\n진짜로 (오후 3:13)\n민지: ㅋㅋㅋㅋ 그럴 줄 알았어 (오후 3:15)"],
	["eta", "[학식 후기]\n오늘 학식 돈가스였는데\n소스가 없었음\n+ 공감 12 댓글 3 스크랩 2\n-\n소스 없는 돈가스는 범죄임\n+ 공감 5\nㄴ글쓴이: ㄹㅇ\nㄴ어디 학식임\n내일은 카레래"],
	["dc", "[학식 돈가스 소스 없음]\n아니 이게 맞냐\n+ 추천 24 비추 3 조회 1532\n-\n개추\nㄴ ㄹㅇ\n소스는 사치다"],
	["twitter", "[유피 @yupi]\n학식 돈가스에 소스가 없음\n이게 맞나\n> [학교 공식 @univ]\n> 오늘의 학식: 수제 돈가스\n+ 댓글 12 인용 340 좋아요 1.2만\n-\n[민지 @minji]\n소스는 마음속에\n+ 좋아요 3"],
];

const photo = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#f4a"/><circle cx="5" cy="4" r="2" fill="#fff"/></svg>');
const ctx = { avatar: (k: string) => (k === "민지" || k === "@minji" ? photo : null) };

const wrap = document.getElementById("out")!;
for (const [skin, src] of SAMPLES) {
	const box = document.createElement("div");
	box.className = "sample";
	box.dataset.skin = skin;
	box.appendChild(renderBlock(skin, src, ctx));
	wrap.appendChild(box);
}

// 화면 모드별: 옵시디언이 붙이는 바깥 클래스만 흉내 냄
const modes = document.getElementById("modes")!;
const mode = (id: string, html: string) => {
	const host = document.createElement("div");
	host.id = id;
	host.innerHTML = html;
	modes.appendChild(host);
	host.querySelector(".slot")!.appendChild(renderBlock("kakao", "민지: 쓰기 모드 확인\n나: 응\n", ctx));
};
mode("reading", '<div class="markdown-reading-view"><div class="markdown-preview-view"><div class="slot"></div></div></div>');
mode("live", '<div class="markdown-source-view mod-cm6 is-live-preview"><div class="cm-embed-block"><div class="slot"></div></div></div>');
// 색: 옵시디언 다크 안에서 기본·늘 라이트, 라이트 안에서 늘 다크, 배경색 직접, 테두리만
const looks = document.getElementById("looks")!;
const look = (id: string, theme: string, lk: any, skin: Skin = "kakao", src = "민지: 다크 확인 (오후 3:12)\n나: 응 (오후 3:13)") => {
	const host = document.createElement("div");
	host.id = id;
	host.className = theme;
	host.style.background = theme === "theme-dark" ? "#1e1e1e" : "#ffffff"; // 옵시디언 노트 바탕처럼
	host.appendChild(renderBlock(skin, src, ctx, lk));
	looks.appendChild(host);
};
look("auto-dark", "theme-dark", { mode: "system" });
look("force-light", "theme-dark", { mode: "light" });
look("force-dark", "theme-light", { mode: "dark" });
look("user-bg", "theme-dark", { mode: "system", bg: "#ffccdd" });
look("outline", "theme-light", { mode: "system", bubble: "outline" });
look("outline-dark", "theme-dark", { mode: "system", bubble: "outline" });
look("clear", "theme-light", { mode: "system", transparent: true }, "kakao", "[2026년 12월 8일]\n민지: 배경 없음 (오후 3:12)\n나: 응 (오후 3:13)");
look("colors", "theme-light", { mode: "system", mine: "#5b3fd1", other: "#ffe1ec" });
look("colors-outline", "theme-light", { mode: "system", bubble: "outline", mine: "#5b3fd1", other: "#e0457b" });
look("clear-eta", "theme-light", { mode: "system", transparent: true }, "eta", "[제목]\n본문\n-\n댓글");
// 다크 견본 넷
const dark = document.getElementById("dark")!;
for (const [skin, src] of SAMPLES) {
	const box = document.createElement("div");
	box.className = "theme-dark";
	box.appendChild(renderBlock(skin, src, ctx, { mode: "system" }));
	dark.appendChild(box);
}
// 사과의 메모장: 모양 셋 × 라이트, 다크, 프로필 켬 + 사람 색, 배경 없음. 조각 둘로 나눠 그려서 이어 붙음
const MEMO = ["[2026년 12월 8일 화요일]", "너: 이거 봐 (오전 6:09)", "너: 오늘 할 일", "응 뭔데", "", "> 너: 오늘 할 일", "> 빨래", "> 장보기", "ㅋㅋ 알겠어", "> 내 메모 하나", "민지: 나도 끼워 줘"];
const memoItems = parseMemo(MEMO);
const memos = document.getElementById("memos")!;
const memo = (id: string, theme: string, lk: any) => {
	const host = document.createElement("div");
	host.id = id;
	host.className = theme + " memo-host";
	const cut = 4; // 4번째 줄까지가 첫 조각
	const a = memoItems.filter((it) => it.line <= cut), b = memoItems.filter((it) => it.line > cut);
	host.appendChild(renderMemoSection(a, null, ctx, lk));
	host.appendChild(renderMemoSection(b, a[a.length - 1], ctx, lk));
	memos.appendChild(host);
};
memo("memo-round", "theme-light", { mode: "system", bubble: "round" });
memo("memo-outline", "theme-light", { mode: "system", bubble: "outline" });
memo("memo-folded", "theme-light", { mode: "system", bubble: "folded" });
memo("memo-dark", "theme-dark", { mode: "system", bubble: "round" });
memo("memo-people", "theme-light", { mode: "system", bubble: "round", showOthers: true, people: { "민지": "#ffd1e0" }, font: MIMIC_GOTHIC });
memo("memo-outline-dark", "theme-dark", { mode: "system", bubble: "outline" });
memo("memo-clear", "theme-light", { mode: "system", bubble: "folded", transparent: true, memo: "#cde8ff" });
// 추가 CSS: 카톡 탭 것은 카톡 짤에만
const st = document.createElement("style");
st.textContent = scopeCss("kakao", ".mimic-kakao-name { color: rgb(255, 0, 0); }")!;
document.head.appendChild(st);
// 설정 탭 줄: 폰 폭에서도 한 줄
const tabs = document.createElement("div");
tabs.id = "tabs";
tabs.style.width = "340px";
tabs.innerHTML = '<div class="mimic-tabs">' + ["전체", "카톡", "에타", "디씨", "트위터", "사과의 메모장"].map((t) => `<button class="mimic-tab" style="font-size:16px">${t}</button>`).join("") + "</div>";
document.body.appendChild(tabs);
mode("embed", '<div class="markdown-source-view mod-cm6 is-live-preview"><div class="markdown-embed"><div class="markdown-preview-view"><div class="slot"></div></div></div></div>');
// 너비·배율: 700px 칸 안에 기본 / 600px / 꽉 차게+130% / 폰 폭 340px에 150%
const sizes = document.createElement("div");
sizes.id = "sizes";
sizes.style.cssText = "display:flex;flex-direction:column;gap:12px;padding:16px;background:#fff;width:700px";
document.body.appendChild(sizes);
const size = (id: string, w: number, lk: any) => {
	const host = document.createElement("div");
	host.id = id;
	host.style.width = w + "px";
	host.appendChild(renderBlock("kakao", "민지: 크기 확인 (오후 3:12)\n나: 응 (오후 3:13)", ctx, lk));
	sizes.appendChild(host);
};
size("size-base", 700, {});
size("size-600", 700, { width: "600" });
size("size-full", 700, { width: "full", scale: 130 });
size("size-phone", 340, { scale: 150 });
(window as any).done = true;
