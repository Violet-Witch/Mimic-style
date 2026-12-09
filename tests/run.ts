// 글자 읽기·플러그인 연결 테스트 (화면은 tests/look.mjs 에서 진짜 브라우저로 봄)
// 실행: npm test
import { MarkdownView, Platform, drawn, fakeApp, fakeEditor, icons, notices, opened } from "obsidian";
import { themeTemplate } from "../src/theme-template";
import Mimic, { DEFAULT_COLORS, THANKS, defaultColor, explorerHideCss, isMimicData, scopeSummary, toggleScope } from "../src/main";
import { SKINS, TEMPLATES, bodyStart, fillTemplate, findBlockLine, formatDate, formatTime, parseBoard, parseCounts, parseKakao, parseMemo, parseTwitter, parseWho, templateInsert } from "../src/parse";
import { MIMIC_GOTHIC, bundleParts, decodeDataUrl, decodeFontUrl, fontDataUrl, fontKind, snippetFonts, fileFamily, fontCss, mergePeople, readBundle, readThemeFile, safeName, scopeCss, themeLabel } from "../src/themes";

let failed = 0;
function check(name: string, ok: boolean, detail: unknown = "") {
	console.log(`${ok ? "  ok " : "  !! "} ${name}${!ok && detail !== "" ? `\n      ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
	if (!ok) failed++;
}

/** 테스트용: 첫 그룹(없으면 '기본')의 그 탭 사람을 통째로 바꿈 */
function put(pl: any, skin: string, list: any[]) {
	if (!pl.people.groups.length) pl.people.groups.push({ name: "기본", path: "mimic-people/기본.json", people: {} });
	pl.people.groups[0].people[skin] = list;
}

(async () => {
	console.log("숫자 줄");
	check("한글로 쓴 숫자", JSON.stringify(parseCounts("+ 좋아요 1.2만 인용 340 댓글 12")) === JSON.stringify([
		{ key: "좋아요", kind: "like", value: "1.2만" }, { key: "인용", kind: "quote", value: "340" }, { key: "댓글", kind: "comment", value: "12" },
	]), parseCounts("+ 좋아요 1.2만 인용 340 댓글 12"));
	check("안 채운 칸은 빠짐", JSON.stringify(parseCounts("+ 좋아요  인용 3 댓글 ")?.map((c) => c.key)) === '["인용"]', parseCounts("+ 좋아요  인용 3 댓글 "));
	check("+ 없으면 숫자 줄 아님", parseCounts("좋아요 3") === null);
	check("모르는 낱말은 글자 그대로", parseCounts("+ 짤저장 99")?.[0]?.kind === "text");

	console.log("카톡");
	{
		const k = parseKakao("[2024년 1월 3일 수요일]\n민지: 안녕 (오후 3:12)\n민지: 뭐해\n두 번째 줄 (오후 3:13)\n나: 왜 (오후 3:14)\n민지님이 나갔습니다.\nㅋㅋ 3:12\n주소: https://a.b");
		check("날짜 줄", k[0].kind === "date" && k[0].text === "2024년 1월 3일 수요일");
		const m = k[1] as any;
		check("이름·내용·시간", m.kind === "msg" && m.name === "민지" && m.lines[0] === "안녕" && m.time === "오후 3:12" && !m.mine, m);
		const m2 = k[2] as any;
		check("이름 없는 줄은 위 말풍선 다음 줄, 시간도 따라감", JSON.stringify(m2.lines) === '["뭐해","두 번째 줄"]' && m2.time === "오후 3:13", m2);
		check("나: 는 오른쪽", (k[3] as any).mine === true);
		check("시간은 안 써도 됨", (parseKakao("민지: 안녕")[0] as any).time === "");
		check("쌍점 뒤 안 띄우면 이름 아님 (ㅋㅋ 3:12)", (k[3] as any).lines?.includes("ㅋㅋ 3:12") && k.length === 5, k);
		check("쌍점 뒤 띄우면 이름 (주소: ...)", (k[4] as any).name === "주소");
		check("첫 줄이 이름 없으면 가운데 알림", parseKakao("민지님이 들어왔습니다.\n민지: 하이")[0].kind === "notice");
		check("내용 속 괄호는 그대로", (parseKakao("민지: 이거 (진짜) 맛있음")[0] as any).lines[0] === "이거 (진짜) 맛있음");
	}

	console.log("에타·디씨");
	{
		const p = parseBoard("[학식 후기]\n오늘 학식\n\n돈가스였음\n+ 공감 3 댓글 2 스크랩 \n-\n맛있겠다\n+ 공감 1\nㄴ글쓴이: ㄹㅇ\nㄴ부럽\n다른 댓글");
		check("제목", p.title === "학식 후기");
		check("본문 빈 줄 유지", JSON.stringify(p.body) === '["오늘 학식","","돈가스였음"]', p.body);
		check("글 숫자", p.counts.map((c) => c.key).join() === "공감,댓글", p.counts);
		check("댓글·대댓글", p.comments.length === 2 && p.comments[0].replies.length === 2 && p.comments[1].text === "다른 댓글", p.comments);
		check("댓글 숫자는 바로 위 댓글에", p.comments[0].counts[0]?.value === "1" && p.counts.length === 2);
		check("글쓴이 댓글", p.comments[0].replies[0].writer && p.comments[0].replies[0].text === "ㄹㅇ");
		check("본문에 - 없으면 댓글 없음", parseBoard("[제목]\n본문만").comments.length === 0);
		check("본문 속 - 섞인 줄은 그대로", parseBoard("[t]\n- 목록 같은 줄\n본문").body[0] === "- 목록 같은 줄");
	}

	console.log("트위터");
	{
		check("아이디 모양", JSON.stringify([parseWho("유피 @yupi"), parseWho("@yupi"), parseWho("유피")]) === JSON.stringify([
			{ name: "유피", handle: "yupi" }, { name: "yupi", handle: "yupi" }, { name: "유피", handle: "" },
		]));
		const t = parseTwitter("[유피 @yupi]\n본문 첫줄\n본문 둘째줄\n> [남 @other]\n> 인용 내용\n> 인용 둘째\n+ 댓글 12 인용 340 좋아요 1.2만\n-\n[답 @re]\n답글\n+ 좋아요 3\n[답2 @re2]\n답글2");
		check("본문", JSON.stringify(t.main?.body) === '["본문 첫줄","본문 둘째줄"]', t.main);
		check("인용", t.main?.quote?.who?.handle === "other" && JSON.stringify(t.main?.quote?.body) === '["인용 내용","인용 둘째"]', t.main?.quote);
		check("숫자", t.main?.counts.length === 3);
		check("답글 여러 개", t.replies.length === 2 && t.replies[0].counts[0]?.value === "3" && t.replies[1].body[0] === "답글2", t.replies);
		check("아이디 줄 없이 써도 본문", parseTwitter("그냥 글").main?.body[0] === "그냥 글");
		check("인용에 아이디 없어도 됨", parseTwitter("[a]\n본문\n> 인용만").main?.quote?.who === null);
	}

	console.log("틀");
	{
		const now = new Date(2026, 11, 8, 6, 9);
		const fill = (t: string, c: "12" | "24") => fillTemplate(t, now, c);
		check("틀이 각 형식으로 다시 읽힘",
			(parseKakao(fill(TEMPLATES.kakao, "12"))[1] as any).name === "이름" &&
			parseBoard(TEMPLATES.eta).comments[0].replies.length === 1 &&
			parseBoard(TEMPLATES.eta).counts.length === 0 &&
			parseTwitter(TEMPLATES.twitter).main?.quote?.who?.handle === "아이디" &&
			parseTwitter(TEMPLATES.twitter).replies.length === 1);
		check("날짜 모양", formatDate(now) === "2026년 12월 8일 화요일", formatDate(now));
		check("12시간", formatTime(now, "12") === "오전 6:09" && formatTime(new Date(2026, 0, 1, 0, 5), "12") === "오전 12:05" && formatTime(new Date(2026, 0, 1, 15, 12), "12") === "오후 3:12");
		check("24시간", formatTime(now, "24") === "06:09" && formatTime(new Date(2026, 0, 1, 15, 12), "24") === "15:12");
		const k24 = fill(TEMPLATES.kakao, "24");
		check("카톡 기본 틀에 지금 날짜·시간", k24.startsWith("[2026년 12월 8일 화요일]") && k24.includes("(06:09)") && (parseKakao(k24)[1] as any).time === "06:09", k24);
		check("{시간} 여러 번도 다 바뀜", !fill(TEMPLATES.kakao, "12").includes("{"));
		check("코드블록 형식은 울타리째", templateInsert("eta", "", now, "12") === "```mimic-eta\n" + TEMPLATES.eta + "\n```\n");
		check("메모장은 울타리 없이", templateInsert("memo", "", now, "12") === fill(TEMPLATES.memo, "12") + "\n");
		check("직접 쓴 틀이 먼저, 끝 공백 정리", templateInsert("twitter", "[a]\n본문\n\n", now, "12") === "```mimic-twitter\n[a]\n본문\n```\n");
	}

	console.log("사과의 메모장 읽기");
	{
		const lines = ["---", "tags: [x]", "---", "[2026년 12월 8일]", "너: 이거 봐 (오후 3:12)", "응", "", "> 너: 오늘 할 일", "> 빨래", "> 장보기", "ㅋㅋ 알겠어", "민지: 나도", "> 내 메모", "나: 나라고 써도 나"];
		const m = parseMemo(lines);
		check("속성 칸은 건너뜀", m[0].kind === "date" && m[0].line === 3, m[0]);
		const a = m[1] as any, b = m[2] as any;
		check("이름: = 그 사람, 시간도", a.kind === "msg" && a.name === "너" && a.text === "이거 봐" && a.time === "오후 3:12", a);
		check("그냥 쓴 줄 = 나", b.kind === "msg" && b.name === null && b.text === "응");
		const memo = m[3] as any;
		check("> 줄 묶음 = 메모장 하나, 첫 줄 이름", memo.kind === "memo" && memo.name === "너" && JSON.stringify(memo.lines) === '["오늘 할 일","빨래","장보기"]' && memo.line === 7 && memo.end === 9, memo);
		check("메모 다음 줄은 다시 말풍선", (m[4] as any).name === null && (m[4] as any).text === "ㅋㅋ 알겠어");
		check("다른 이름도 그 사람", (m[5] as any).name === "민지");
		check("이름 없는 메모 = 내 메모", (m[6] as any).kind === "memo" && (m[6] as any).name === null);
		check("나: 라고 써도 나", (m[7] as any).name === null && (m[7] as any).text === "나라고 써도 나");
		check("속성 칸 없는 노트", bodyStart(["그냥"]) === 0 && parseMemo(["그냥"]).length === 1);
	}

	console.log("테마·글꼴·CSS");
	{
		check("글꼴: 시스템은 비움", fontCss("") === "");
		check("글꼴: 미믹 고딕", fontCss("@mimic") === MIMIC_GOTHIC);
		check("글꼴: 이름, 따옴표·괄호 걸러냄", fontCss('name:Nanum "Go}thic') === '"Nanum Gothic", var(--font-text, sans-serif)', fontCss('name:Nanum "Go}thic'));
		check("글꼴: 볼트 파일은 고유 이름", fontCss("file:fonts/a.ttf") === `"${fileFamily("fonts/a.ttf")}", var(--font-text, sans-serif)` && fileFamily("a") !== fileFamily("b"));
		check("CSS: 그 탭 안으로 감쌈", scopeCss("kakao", ".mimic-person { color: red; }") === ".mimic-block.mimic-block-kakao {\n.mimic-person { color: red; }\n}");
		check("CSS: 괄호로 빠져나가면 안 씀", scopeCss("kakao", "} body { display:none } .x {") === null && scopeCss("kakao", "a { b") === null);
		check("CSS: 문자열·주석 속 괄호는 셈 안 함", scopeCss("dc", '.a::before { content: "}"; } /* { */') !== null);
		check("CSS: @import 막음, 빈 칸은 빈 글자", scopeCss("dc", "@import url(x);") === null && scopeCss("dc", "  ") === "");
		const t = readThemeFile(JSON.stringify({ type: "mimic-theme", name: "민트", skins: { kakao: { mode: "dark", bubble: "이상한값", mine: "#00ffaa", evil: 1 }, memo: { bubble: "folded" }, 모름: {} } }), "팩.json", ["kakao", "eta", "dc", "twitter", "memo"], "id1");
		check("테마 파일 읽기: 아는 탭만, 값 걸러냄", !!t && Object.keys(t.skins).join() === "kakao,memo" && t.skins.kakao!.mode === "dark" && t.skins.kakao!.bubble === "fill" && t.skins.kakao!.mine === "#00ffaa" && !("evil" in t.skins.kakao!) && t.skins.memo!.bubble === "folded", t);
		check("테마 파일 아님", readThemeFile("{}", "a.json", ["kakao"], "x") === null && readThemeFile("깨짐", "a.json", ["kakao"], "x") === null);
		const all5 = ["kakao", "eta", "dc", "twitter", "memo"] as any;
		const tpl = readBundle(themeTemplate("light"), "테마 틀 라이트.json", all5);
		check("테마 틀: 주석 달린 채로 읽힘, 다섯 탭 기본값", !!tpl && tpl.name === "내 테마 라이트" && Object.keys(tpl.looks).join() === "kakao,eta,dc,twitter,memo" && tpl.looks.kakao!.bubble === "fill" && tpl.looks.memo!.bubble === "round" && bundleParts(tpl).join() === "looks", tpl);
		check("테마 틀 라이트: 다섯 탭 다 라이트", Object.values(tpl!.looks).every((l: any) => l.mode === "light"));
		const tplDark = readBundle(themeTemplate("dark"), "테마 틀 다크.json", all5);
		check("테마 틀 다크: 이름과 다섯 탭 다 다크", !!tplDark && tplDark.name === "내 테마 다크" && Object.values(tplDark.looks).every((l: any) => l.mode === "dark"));
		check("테마 틀: 채울 자리가 남지 않음", !/\{(MODE|BRIGHT|OTHER)\}/.test(themeTemplate("light") + themeTemplate("dark")));
		const jc = readBundle([
			"// 앞 주석",
			"{ /* 블록 */ \"type\": \"mimic-theme\", \"name\": \"주석\",",
			"  \"skins\": { \"kakao\": { \"css\": \"a { background: url(//x.png); } /* 안 */\", }, },",
			"  \"people\": { \"eta\": [ { \"name\": \"글쓴이\", \"image\": \"\", }, ], }, // 끝 주석",
			"}",
		].join(String.fromCharCode(10)), "a.json", all5);
		check("주석·끝 쉼표 허용, 따옴표 안 // 와 /* 는 그대로", !!jc && jc.looks.kakao!.css === "a { background: url(//x.png); } /* 안 */" && jc.people.eta?.[0]?.name === "글쓴이", jc);
	}

	console.log("블록 위치 찾기");
	{
		const note = ["# 글", "```mimic-kakao", "민지: a", "```", "", "```mimic-kakao", "민지: b", "나: c", "```", "~~~mimic-eta", "[t]", "~~~"];
		check("내용까지 같은 블록", findBlockLine(note, "mimic-kakao", "민지: b\n나: c\n") === 5);
		check("첫 블록", findBlockLine(note, "mimic-kakao", "민지: a") === 1);
		check("물결 울타리도", findBlockLine(note, "mimic-eta", "[t]") === 9);
		check("내용이 달라졌으면 이름 같은 첫 블록", findBlockLine(note, "mimic-kakao", "바뀐 내용") === 1);
		check("없으면 null", findBlockLine(note, "mimic-dc", "x") === null);
	}

	console.log("1.1.0 설정 옮기기");
	{
		const pl: any = new (Mimic as any)(fakeApp(["사진/민지.png", "사진/익명.png"]));
		pl.data = {
			tab: "eta", mode: "dark", kakaoBubble: "outline", kakaoMine: "#5b3fd1", kakaoOther: "", clock: "24",
			skins: {
				kakao: { bg: "#123456", transparent: true, template: "나: 옛 틀", profiles: [{ name: "민지", image: "사진/민지.png" }], image: "" },
				eta: { bg: "", transparent: false, template: "", profiles: [], image: "사진/익명.png" },
				dc: { bg: "", transparent: false, template: "", profiles: [], image: "" },
				twitter: { bg: "", transparent: false, template: "", profiles: [{ name: "@yupi", image: "x.png" }], image: "" },
			},
		};
		await pl.onload();
		const s = pl.settings;
		const kk = s.skins.kakao;
		check("밝기는 탭마다 같은 값으로", SKINS.every(({ id }) => s.skins[id].look.mode === "dark"));
		check("카톡 모양·색·배경", kk.look.bubble === "outline" && kk.look.mine === "#5b3fd1" && kk.look.bg === "#123456" && kk.look.transparent === true, kk.look);
		check("틀·시간 형식·사람", kk.template === "나: 옛 틀" && kk.clock === "24" && pl.people.list("kakao")[0].name === "민지" && pl.people.list("kakao")[0].color === "" && pl.people.list("twitter")[0].handle === "yupi" && pl.people.list("twitter")[0].name === "");
		check("옛 설정 속 사람은 사람 폴더 '기본' 그룹 파일로 옮기고 설정에서 비움", !Object.keys(s.legacyPeople).length && JSON.parse(pl.app.files.find((f: any) => f.path === "mimic-people/기본.json").data).people.kakao[0].name === "민지" && pl.data.legacyPeople && !Object.keys(pl.data.legacyPeople).length);
		check("에타 익명 사진 → 기본 프로필 사진", s.skins.eta.look.avatar === "사진/익명.png");
		check("직접 고른 색이 있으면 사용자 설정, 없으면 그 밝기", kk.theme === "custom" && s.skins.memo.theme === "dark" && s.skins.eta.theme === "dark");
		const plain: any = new (Mimic as any)(fakeApp([]));
		plain.data = { kakaoMine: "#5b3fd1", skins: { kakao: { bg: "" }, dc: { bg: "" } } };
		await plain.onload();
		check("밝기 안 정했으면 시스템", plain.settings.skins.kakao.theme === "custom" && plain.settings.skins.dc.theme === "system" && plain.settings.skins.memo.theme === "system");
		check("글꼴은 시스템으로", kk.look.font === "");
		check("마지막 탭", s.tab === "eta");
		const fresh: any = new (Mimic as any)(fakeApp([]));
		fresh.data = null;
		await fresh.onload();
		check("빈 설정이면 기본값", fresh.settings.skins.dc.theme === "system" && fresh.settings.skins.memo.look.bubble === "round" && fresh.settings.memoScope.length === 0);
		const again: any = new (Mimic as any)(fakeApp([]));
		again.data = JSON.parse(JSON.stringify(s));
		await again.onload();
		check("새 설정은 그대로 다시 읽힘", JSON.stringify(again.settings) === JSON.stringify(s));
	}

	console.log("플러그인 연결");
	{
		const app = fakeApp(["사진/민지.png", "사진/yupi.jpg", "사진/기본.png", ["fonts/나눔.ttf", "x"], ["fonts/readme.txt", "x"]]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const s = pl.settings;
		check("코드블록 네 개", Object.keys(pl.processors).sort().join() === "mimic-dc,mimic-eta,mimic-kakao,mimic-twitter", Object.keys(pl.processors));
		check("틀 넣기 명령 다섯 개 + 사용법 노트 + 테마 틀", pl.commands.map((c: any) => c.name).join() === "카톡 틀 넣기,에타 틀 넣기,디씨 틀 넣기,트위터 틀 넣기,사과의 메모장 틀 넣기,사용법 노트 만들기,테마 파일 틀 만들기", pl.commands.map((c: any) => c.name));
		put(pl, "kakao", [{ name: "민지", image: "사진/민지.png", color: "" }]);
		put(pl, "twitter", [{ name: "@yupi", image: "[[yupi.jpg]]", color: "" }]);
		check("이름으로 사진", pl.avatarUrl("kakao", "민지", "") === "app://vault/사진/민지.png");
		check("@ 붙여 등록 → @ 있든 없든", pl.avatarUrl("twitter", "yupi", "") === "app://vault/사진/yupi.jpg" && pl.avatarUrl("twitter", "@yupi", "") === "app://vault/사진/yupi.jpg");
		check("등록 안 됐으면 사람 모양", pl.avatarUrl("kakao", "모름", "") === null);
		s.skins.kakao.look.avatar = "사진/기본.png";
		check("기본 프로필 사진이 있으면 그것", pl.avatarUrl("kakao", "모름", "") === "app://vault/사진/기본.png" && pl.avatarUrl("kakao", "민지", "") === "app://vault/사진/민지.png");
		s.skins.eta.look.avatar = "data:image/png;base64,AAAA";
		check("테마에 담긴 그림은 그대로", pl.avatarUrl("eta", "익명1", "") === "data:image/png;base64,AAAA");
		put(pl, "eta", [{ name: "익명1", image: "사진/민지.png", color: "" }, { name: "글쓴이", image: "사진/yupi.jpg", color: "" }]);
		check("에타: 익명 번호로 사진, 글쓴이는 '글쓴이'로", pl.avatarUrl("eta", "익명1", "") === "app://vault/사진/민지.png" && pl.avatarUrl("eta", "익명(글쓴이)", "") === "app://vault/사진/yupi.jpg" && pl.avatarUrl("eta", "익명2", "") === "data:image/png;base64,AAAA");
		put(pl, "eta", []);
		check("탭마다 따로", pl.avatarUrl("twitter", "민지", "") === null);
		put(pl, "twitter", [{ name: "유피", handle: "yupi", image: "[[yupi.jpg]]", color: "" }]);
		check("트위터: 이름으로도 아이디로도 사진", pl.avatarUrl("twitter", "유피", "") === "app://vault/사진/yupi.jpg" && pl.avatarUrl("twitter", "@yupi", "") === "app://vault/사진/yupi.jpg");
		const og = require("../src/people").readGroupText(JSON.stringify({ type: "mimic-people", people: { twitter: [{ name: "@old", image: "" }, { name: "새", handle: "@new", image: "" }], kakao: [{ name: "@카톡", image: "" }] } }), "mimic-people/옛.json");
		check("옛 그룹 파일: 트위터 '@아이디' 이름은 아이디 칸으로, 다른 탭은 그대로", og.people.twitter[0].handle === "old" && og.people.twitter[0].name === "" && og.people.twitter[1].handle === "new" && og.people.kakao[0].name === "@카톡" && og.people.kakao[0].handle === undefined, og.people);
		check("트위터: 아이디만 쓰면 이름 채움", JSON.stringify(pl.fillWho({ name: "yupi", handle: "yupi" })) === JSON.stringify({ name: "유피", handle: "yupi" }));
		check("트위터: 이름만 쓰면 아이디 채움", JSON.stringify(pl.fillWho({ name: "유피", handle: "" })) === JSON.stringify({ name: "유피", handle: "yupi" }));
		check("트위터: 둘 다 쓰면 그대로, 모르는 사람도 그대로", JSON.stringify(pl.fillWho({ name: "딴이름", handle: "yupi" })) === JSON.stringify({ name: "딴이름", handle: "yupi" }) && JSON.stringify(pl.fillWho({ name: "남", handle: "" })) === JSON.stringify({ name: "남", handle: "" }));
		put(pl, "twitter", [{ name: "@yupi", image: "[[yupi.jpg]]", color: "" }]);
		check("글꼴 폴더의 글꼴 파일만", pl.fontFiles().map((f: any) => f.path).join() === "fonts/나눔.ttf");

		const run = (id: string, text = "") => { const e = fakeEditor(text); pl.commands.find((c: any) => c.id === "insert-" + id).editorCallback(e); return e.text; };
		s.skins.kakao.clock = "24";
		check("탭 시간 형식대로 지금 시간", /\(\d\d:\d\d\)/.test(run("kakao")) && !run("kakao").includes("{"), run("kakao"));
		check("글 뒤면 줄 바꾸고 틀", run("eta", "앞에 글").startsWith("앞에 글\n```mimic-eta\n"));
		s.skins.twitter.template = "[{날짜}]\n본문";
		check("직접 쓴 틀에도 {날짜}", /^```mimic-twitter\n\[\d{4}년 /.test(run("twitter")), run("twitter"));
		check("메모장 틀은 울타리 없이", !run("memo").includes("```") && run("memo").includes("너: 내용"));

		put(pl, "memo", [{ name: "너", image: "", color: "#ff0000" }, { name: "민지", image: "", color: "" }]);
		s.skins.memo.look.font = "@mimic";
		const lk = pl.look("memo");
		check("메모장 사람별 색 (색 있는 사람만)", JSON.stringify(lk.people) === '{"너":"#ff0000"}' && lk.bubble === "round" && lk.font === MIMIC_GOTHIC, lk);

		console.log("적용할 곳");
		s.memoScope = ["메모장/", "따로/한개.md", "  ", "따로/확장자없음"];
		check("폴더 안", pl.inMemoScope("메모장/a.md") && pl.inMemoScope("메모장/안/b.md") && !pl.inMemoScope("메모장2/a.md"));
		check("파일 하나 (확장자 있든 없든)", pl.inMemoScope("따로/한개.md") && pl.inMemoScope("따로/확장자없음.md") && !pl.inMemoScope("따로/다른.md"));
		check("빈 칸은 무시", !pl.inMemoScope("아무거나.md"));
	}

	console.log("테마 (테마 폴더의 파일)");
	{
		const app = fakeApp([["사진/기본.png", new Uint8Array([1, 2, 3])]]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const s = pl.settings;
		const fileOf = (p: string) => app.files.find((f: any) => f.path === p);
		const json = (p: string) => JSON.parse(fileOf(p).data);
		const T = (o: any) => JSON.stringify({ type: "mimic-theme", version: 2, ...o });
		const imp = async (text: string, name: string, parts = ["looks"], path?: string) => (await pl.importBundle(pl.readBundleText(text, name), { name, path }, parts)).theme;
		pl.setLook("kakao", "mine", "#00ffaa");
		check("모양을 바꾸면 사용자 지정", s.skins.kakao.theme === "custom");
		const t = await pl.saveTheme("kakao", "민트");
		check("저장하면 테마 폴더에 파일로, 그 테마가 선택됨", t.id === "mimic-themes/민트.json" && s.skins.kakao.theme === t.id && t.skins.kakao.mine === "#00ffaa" && json(t.id).skins.kakao.mine === "#00ffaa", t);
		check("설정에는 테마를 안 담음", !("themes" in s) && s.legacyThemes.length === 0);
		pl.setLook("memo", "bubble", "folded");
		await pl.saveTheme("memo", "민트");
		check("같은 이름으로 다른 탭 저장 → 한 파일에 두 탭", pl.themes.length === 1 && Object.keys(json(t.id).skins).sort().join() === "kakao,memo" && s.skins.memo.theme === t.id);
		pl.setLook("kakao", "mine", "#111111");
		check("저장된 테마는 안 바뀜", pl.themes[0].skins.kakao.mine === "#00ffaa");
		await pl.applyTheme("kakao", t.id);
		check("고르면 그 모양으로", s.skins.kakao.look.mine === "#00ffaa" && s.skins.kakao.theme === t.id);
		s.skins.kakao.look.css = ".theme{}";
		s.skins.kakao.look.avatar = "테마/사진.png";
		s.skins.kakao.ownAvatar = "사진/기본.png";
		s.skins.kakao.look.transparent = true;
		s.skins.kakao.look.width = "full";
		s.skins.kakao.look.showOthers = true;
		await pl.applyTheme("kakao", "dark");
		check("테마에서 다크를 고르면 그 테마 모양(CSS 등)은 걷어 내고 다크", s.skins.kakao.look.mine === "" && s.skins.kakao.look.css === "" && s.skins.kakao.look.mode === "dark" && s.skins.kakao.theme === "dark");
		check("테마를 걷어 내면 기본 프로필 사진은 내가 고른 것으로, 배경 없음·너비·상대 프로필 보이기는 남음", s.skins.kakao.look.avatar === "사진/기본.png" && s.skins.kakao.look.transparent && s.skins.kakao.look.width === "full" && s.skins.kakao.look.showOthers);
		s.skins.kakao.look.transparent = false;
		s.skins.kakao.look.width = "";
		s.skins.kakao.look.showOthers = false;
		s.skins.kakao.look.css = ".mine{}";
		await pl.applyTheme("kakao", "light");
		check("시스템·라이트·다크끼리는 밝기만 바꾸고 나머지는 그대로", s.skins.kakao.look.css === ".mine{}" && s.skins.kakao.look.mode === "light");
		s.skins.kakao.look.css = "";
		await pl.applyTheme("kakao", "dark");
		pl.setLook("kakao", "font", "@mimic");
		check("시스템·라이트·다크 중엔 글꼴을 바꿔도 그대로", s.skins.kakao.theme === "dark");
		pl.setLook("kakao", "bg", "#123456");
		check("색을 바꾸면 사용자 설정", s.skins.kakao.theme === "custom");
		pl.setLook("kakao", "bg", "");
		check("직접 고른 색을 다 되돌리면 다시 그 밝기", s.skins.kakao.theme === "dark");
		await pl.applyTheme("kakao", t.id);
		pl.setLook("kakao", "font", "@mimic");
		check("테마 쓰다 글꼴 바꾸면 사용자 설정", s.skins.kakao.theme === "custom");
		await pl.applyTheme("kakao", t.id);
		pl.setLook("kakao", "mine", "");
		check("테마 쓰다 색 되돌려도 사용자 설정", s.skins.kakao.theme === "custom");
		await pl.applyTheme("kakao", "system");
		pl.setLook("kakao", "avatar", "사진/내사진.png");
		check("기본 프로필 사진을 고르면 내 사진으로 기억", s.skins.kakao.ownAvatar === "사진/내사진.png");
		await pl.applyTheme("kakao", t.id);
		check("사진 없는 테마를 골라도 내 사진은 그대로", s.skins.kakao.look.avatar === "사진/내사진.png" && s.skins.kakao.theme === t.id);
		await pl.applyTheme("kakao", "light");
		check("테마에서 라이트로 돌아와도 내 사진", s.skins.kakao.look.avatar === "사진/내사진.png");
		pl.resetSkin("kakao");
		check("초기화하면 내 사진도 지움", s.skins.kakao.ownAvatar === "" && s.skins.kakao.look.avatar === "");

		s.skins.memo.template = "내 틀";
		s.skins.memo.clock = "24";
		put(pl, "memo", [{ name: "너", image: "", color: "#ff0000" }]);
		s.memoScope = ["메모장/"];
		s.skins.memo.look.css = ".x{}";
		pl.resetSkin("memo");
		check("초기화: 모양·틀·시간 형식은 처음으로", s.skins.memo.look.css === "" && s.skins.memo.look.bubble === "round" && s.skins.memo.template === "" && s.skins.memo.clock === "12" && s.skins.memo.theme === "system");
		check("초기화: 사람 목록·적용할 곳·테마 파일은 남음", pl.people.list("memo").length === 1 && s.memoScope.length === 1 && !!fileOf(t.id));

		const dawn = T({ name: "새벽", skins: { kakao: { mode: "dark" }, memo: { bubble: "outline" }, dc: { bg: "#000000" } }, templates: { kakao: "틀" } });
		const d = await imp(dawn, "새벽팩.json");
		check("가져오면 원래 파일 이름으로 테마 폴더에", d.id === "mimic-themes/새벽팩.json" && !!fileOf(d.id), d);
		check("가져오면 든 탭마다 목록에", pl.themesFor("kakao").some((x: any) => x.id === d.id) && pl.themesFor("memo").some((x: any) => x.id === d.id) && pl.themesFor("dc").some((x: any) => x.id === d.id) && !pl.themesFor("eta").some((x: any) => x.id === d.id));
		check("목록은 이름 순", pl.themesFor("kakao").map((x: any) => x.name).join() === "민트,새벽");
		check("틀 같은 다른 것도 테마 파일에 남음 (다시 가져오기·나눠 주기용)", json(d.id).templates?.kakao === "틀");
		check("같은 이름이 또 있을 때만 파일 이름으로 구별", themeLabel({ id: "a", name: "새벽", file: "mimic-themes/새벽팩.json", skins: {} } as any, [{ id: "b", name: "새벽", file: "mimic-themes/새벽.json", skins: {} } as any]) === "새벽 (새벽팩)" && themeLabel(d, pl.themes) === "새벽");
		check("가져오기만 해서는 안 바뀜", s.skins.dc.look.bg === "");
		await pl.applyTheme("dc", d.id);
		check("고르면 바뀜", s.skins.dc.look.bg === "#000000" && s.skins.dc.theme === d.id);
		const same = app.files.length;
		check("같은 파일을 그대로 다시 가져오면 파일이 안 늘어남", (await imp(dawn, "새벽팩.json")).id === d.id && app.files.length === same);
		const again = await imp(T({ name: "새벽", skins: { kakao: { mode: "light" } } }), "새벽팩.json");
		check("고친 판(같은 파일 이름·같은 테마)을 가져오면 그 파일을 바꿔 씀, 빠진 탭은 사용자 설정", again.id === d.id && pl.themes.length === 2 && !again.skins.dc && s.skins.dc.theme === "custom");
		const other = await imp(T({ name: "노을", skins: { dc: { mode: "dark" } } }), "새벽팩.json");
		check("파일 이름이 같아도 다른 테마면 번호", other.id === "mimic-themes/새벽팩 2.json", other.id);
		const pasted = await imp(T({ name: "저/녁", skins: { dc: { mode: "dark" } } }), "붙여넣기");
		check("붙여넣기는 테마 이름으로 파일", pasted.id === "mimic-themes/저녁.json", pasted.id);
		check("미믹 테마가 아니면 null", pl.readBundleText('{"a":1}', "x.json") === null);

		await pl.applyTheme("dc", pasted.id);
		fileOf(pasted.id).data = T({ name: "저/녁", skins: { dc: { mode: "dark", bg: "#220000" } } });
		await pl.themeFileChanged(fileOf(pasted.id));
		check("테마 파일을 고치면 그 테마를 쓰던 탭도 바뀜", s.skins.dc.look.bg === "#220000" && s.skins.dc.theme === pasted.id);
		await app.vault.rename(fileOf(pasted.id), "mimic-themes/밤.json");
		await pl.themeFileChanged(fileOf("mimic-themes/밤.json"), pasted.id);
		check("파일 이름을 바꾸면 쓰던 탭이 새 경로를 따라감", s.skins.dc.theme === "mimic-themes/밤.json" && pl.themes.some((x: any) => x.id === "mimic-themes/밤.json") && !pl.themes.some((x: any) => x.id === pasted.id));
		const night = fileOf("mimic-themes/밤.json");
		await app.vault.trash(night);
		await pl.themeFileChanged(night);
		check("파일이 지워지면 목록에서 빠지고 쓰던 탭은 지금 모양 그대로 사용자 설정", s.skins.dc.theme === "custom" && s.skins.dc.look.bg === "#220000" && !pl.themes.some((x: any) => x.id === "mimic-themes/밤.json"));
		s.skins.eta.theme = "mimic-themes/아직.json";
		await pl.syncThemes();
		check("아직 동기화 안 된 테마 파일은 지워졌다는 알림 전엔 그대로", s.skins.eta.theme === "mimic-themes/아직.json");
		s.skins.eta.theme = "system";
		await app.vault.create("mimic-themes/내보내기/x.json", dawn);
		await pl.loadThemes();
		check("테마 폴더 안 다른 폴더(내보내기)는 테마 목록에 안 나옴", !pl.themes.some((x: any) => x.id.includes("내보내기")));
		const inPlace = T({ name: "물결", skins: { kakao: { mode: "dark", avatar: "data:image/png;base64,AQID" } }, fonts: {} });
		await app.vault.create("mimic-themes/물결.json", inPlace);
		const w = await imp(inPlace, "물결.json", ["looks"], "mimic-themes/물결.json");
		check("테마 폴더의 파일을 가져오면 그 파일을 고쳐 씀: 사진은 사진 폴더로 빼고 경로만", w.id === "mimic-themes/물결.json" && app.files.filter((f: any) => f.path.startsWith("mimic-themes/물결")).length === 1 && json(w.id).skins.kakao.avatar === "mimic-images/물결.png" && !!fileOf("mimic-images/물결.png"), json(w.id).skins.kakao);

		await pl.deleteTheme("memo", t.id);
		const tt = pl.themes.find((x: any) => x.id === t.id);
		check("한 탭에서 지우면 파일에서 그 탭 모양만 빠짐", !!tt && !tt.skins.memo && !!tt.skins.kakao && !json(t.id).skins.memo);
		await pl.deleteTheme("kakao", t.id);
		check("다 지우면 파일째 휴지통", !pl.themes.some((x: any) => x.id === t.id) && !fileOf(t.id));
		await pl.applyTheme("kakao", d.id);
		check("테마 삭제는 파일을 휴지통으로, 쓰던 탭은 사용자 설정", (await pl.removeThemes([d.id])) === 1 && !fileOf(d.id) && s.skins.kakao.theme === "custom");

		s.skins.eta.look.avatar = "사진/기본.png";
		s.skins.eta.look.css = ".x { color: red; }";
		const path = await pl.exportTheme("내 테마", ["eta", "dc"]);
		const out = JSON.parse(fileOf(path).data);
		check("내보내기: 내보내기 폴더에 (테마 목록엔 안 나옴)", path === "mimic-themes/내보내기/내 테마.json" && !pl.themes.some((x: any) => x.id === path), path);
		check("내보내기: 고른 탭만, 사진은 그림째", Object.keys(out.skins).join() === "eta,dc" && out.skins.eta.avatar === "data:image/png;base64,AQID" && out.skins.eta.css === ".x { color: red; }", out);
		const path2 = await pl.exportTheme("내 테마", ["eta"]);
		check("같은 이름이면 번호 붙임", path2 === "mimic-themes/내보내기/내 테마 2.json", path2);
		const back = await imp(JSON.stringify(out), "내 테마.json", ["looks"], path);
		check("내보낸 걸 다시 가져오면 테마 폴더에 새 파일, 사진은 볼트 파일 경로로", back.id === "mimic-themes/내 테마.json" && back.skins.eta.css === out.skins.eta.css && !back.skins.eta.avatar.startsWith("data:") && !!fileOf(path), back.skins.eta);
	}

	console.log("2.7까지 설정 안에 있던 테마를 파일로");
	{
		const app = fakeApp([
			["mimic-themes/새벽팩.json", JSON.stringify({ type: "mimic-theme", name: "새벽", skins: { kakao: { mode: "dark" } }, templates: { kakao: "틀" }, fonts: { "file:fonts/a.ttf": { name: "a", data: "data:font/ttf;base64,AAEAAA==" } } })],
		]);
		const pl: any = new (Mimic as any)(app);
		pl.data = {
			skins: { kakao: { look: { mode: "dark", bg: "#101010" }, theme: "a1" }, memo: { look: {}, theme: "b2" }, dc: { look: {}, theme: "gone" } },
			themes: [
				{ id: "a1", name: "새벽", file: "새벽팩.json", skins: { kakao: { mode: "dark", bg: "#101010" } } },
				{ id: "b2", name: "민트", file: "", skins: { memo: { mode: "light", avatar: "data:image/png;base64,AQID" } } },
				{ id: "c3", name: "노을", file: "노을 (1).json", skins: { dc: { mode: "dark" } } },
			],
		};
		await pl.onload();
		const s = pl.settings;
		const json = (p: string) => JSON.parse(app.files.find((f: any) => f.path === p).data);
		check("테마마다 파일 하나", pl.themes.map((t: any) => t.id).sort().join() === "mimic-themes/노을 (1).json,mimic-themes/민트.json,mimic-themes/새벽팩.json", pl.themes.map((t: any) => t.id));
		check("원래 파일이 테마 폴더에 있으면 그 파일을 씀: 설정 속 모양으로, 담긴 글꼴은 빼고, 틀은 남김", json("mimic-themes/새벽팩.json").skins.kakao.bg === "#101010" && !json("mimic-themes/새벽팩.json").fonts && json("mimic-themes/새벽팩.json").templates.kakao === "틀");
		check("탭이 쓰던 테마는 파일 경로로", s.skins.kakao.theme === "mimic-themes/새벽팩.json" && s.skins.memo.theme === "mimic-themes/민트.json" && s.skins.dc.theme === "custom");
		check("담겨 있던 사진은 사진 폴더로", json("mimic-themes/민트.json").skins.memo.avatar === "mimic-images/민트.png");
		check("옮긴 뒤 설정 속 테마는 비움 (다시 옮기지 않음)", s.legacyThemes.length === 0 && pl.data.legacyThemes.length === 0 && !("themes" in pl.data));
		const n = app.files.length;
		const again: any = new (Mimic as any)(app);
		again.data = pl.data;
		await again.onload();
		check("다시 켜도 그대로 (파일이 안 늘어남)", app.files.length === n && again.settings.skins.kakao.theme === "mimic-themes/새벽팩.json" && again.themes.length === 3);
	}

	console.log("쓰기 화면에서 누르면 커서");
	{
		const text = "# 글\n\n```mimic-kakao\n민지: 안녕\n```\n";
		const live = new MarkdownView({ contains: () => true }, "source", text);
		const app = fakeApp([], [live]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		pl.editBlock({}, { getSectionInfo: () => ({ lineStart: 2 }) }, "kakao", "민지: 안녕\n");
		check("옵시디언이 알려 준 줄 다음으로", live.cursor?.line === 3 && live.focused, live.cursor);
		live.cursor = null;
		pl.editBlock({}, { getSectionInfo: () => null }, "kakao", "민지: 안녕\n");
		check("안 알려 주면 직접 찾아서", live.cursor?.line === 3, live.cursor);
		const reading = new MarkdownView({ contains: () => true }, "preview", text);
		const pl2: any = new (Mimic as any)(fakeApp([], [reading]));
		await pl2.onload();
		pl2.editBlock({}, { getSectionInfo: () => ({ lineStart: 2 }) }, "kakao", "민지: 안녕\n");
		check("읽기 모드에선 아무것도 안 함", reading.cursor === null);
	}

	console.log("설정 화면 (흉내)");
	{
		(globalThis as any).window = (globalThis as any).window ?? {};
		const pl: any = new (Mimic as any)(fakeApp([["fonts/나눔.ttf", "x"]]));
		await pl.onload();
		const tab: any = new (Mimic as any).SettingTabForTest(pl.app, pl);
		const rows = () => drawn.splice(0);
		const row = (rs: any[], name: string) => rs.find((r) => r.name === name);
		const dd = (r: any) => r.parts.find((p: any) => p.kind === "dropdown");
		for (const t of ["all", "kakao", "eta", "dc", "twitter", "memo"]) {
			pl.settings.tab = t;
			let ok = true;
			try { tab.display(); } catch (e) { ok = false; console.log(e); }
			const rs = rows();
			check(`${t} 탭 그려짐`, ok && !!row(rs, "테마") && !row(rs, "초기화"), rs.map((r: any) => r.name).join("|"));
		}
		pl.settings.tab = "kakao";
		tab.display();
		let rs = rows();
		check("밝기 칸은 없음", !row(rs, "밝기") && !row(rs, "라이트·다크"));
		check("테마 칸: 시스템·라이트·다크·사용자 설정", dd(row(rs, "테마")).options.map((o: any) => o[1]).join() === "시스템,라이트,다크,사용자 설정" && dd(row(rs, "테마")).value === "system");
		await dd(row(rs, "테마")).change("dark");
		check("테마 칸에서 다크 고르면 다크", pl.settings.skins.kakao.look.mode === "dark" && pl.settings.skins.kakao.theme === "dark");
		rs = rows();
		check("글꼴 목록에 볼트 글꼴", dd(row(rs, "글꼴")).options.some((o: any) => o[0] === "file:fonts/나눔.ttf"));

		pl.settings.tab = "all";
		tab.display();
		rs = rows();
		check("전체: 탭마다 다르면 '탭마다 다름'", dd(row(rs, "테마")).value === "@mixed");
		await dd(row(rs, "테마")).change("light");
		check("전체에서 라이트 → 다섯 탭 다 라이트", ["kakao", "eta", "dc", "twitter", "memo"].every((x) => pl.settings.skins[x].theme === "light"));
		rs = rows();
		await dd(row(rs, "글꼴")).change("@mimic");
		check("전체에서 글꼴 → 다섯 탭 다", ["kakao", "eta", "dc", "twitter", "memo"].every((x) => pl.settings.skins[x].look.font === "@mimic"));
		rs = rows();
		await dd(row(rs, "배경 없음")).change("on");
		check("전체에서 배경 없음 → 다섯 탭 다", ["kakao", "eta", "dc", "twitter", "memo"].every((x) => pl.settings.skins[x].look.transparent));
		rs = rows();
		put(pl, "memo", [{ name: "너", image: "", color: "" }]);
		const btns = rs.find((r: any) => r.parts.some((p: any) => p.kind === "button" && r.desc.startsWith("테마는")));
		check("전체 탭: 가져오기·내보내기·테마 삭제 옆에 초기화 버튼", btns.parts.filter((p: any) => p.kind === "button").length === 4 && !row(rs, "초기화"));
		btns.parts.filter((p: any) => p.kind === "button")[2].click();
		const del: any = opened.pop();
		check("테마 삭제 창이 뜸", del?.titleEl.text === "테마 삭제");
		btns.parts.filter((p: any) => p.kind === "button")[3].click();
		const reset: any = opened.pop();
		check("초기화 창이 뜨고, 그것만으로는 안 바뀜", reset?.titleEl.text === "초기화" && pl.settings.skins.kakao.look.font === "@mimic");
		rows();

		pl.settings.tab = "kakao";
		tab.display();
		rs = rows();
		check("탭에는 초기화 칸이 없음", !row(rs, "초기화") && !rs.some((r: any) => r.parts.some((p: any) => p.kind === "button" && p.click && r.desc.startsWith("테마는") && r.parts.filter((q: any) => q.kind === "button").length > 3)));
		pl.settings.tab = "memo";
		pl.settings.memoScope = ["메모장", "따로/한개.md"];
		tab.display();
		rs = rows();
		const names = rs.map((r: any) => r.name);
		check("메모장: 적용할 곳은 테마(가져오기·내보내기 줄 포함) 바로 밑 버튼, 개수 표시", names.indexOf("적용할 곳") === names.indexOf("테마") + 2 && row(rs, "적용할 곳").desc === "폴더 1개, 파일 1개" && row(rs, "적용할 곳").parts[0].kind === "button", names.join("|"));
	}

	console.log("적용할 곳·옛 설정");
	{
		check("켜고 끄기", JSON.stringify(toggleScope(["a"], "b", true)) === '["a","b"]' && JSON.stringify(toggleScope(["a/", "b"], "a", false)) === '["b"]' && JSON.stringify(toggleScope(["a"], "a", true)) === '["a"]');
		check("개수", scopeSummary([]) === "고른 곳 없음" && scopeSummary(["x/y.md"]) === "파일 1개" && scopeSummary(["a", "b"]) === "폴더 2개");
		check("미믹 설정 알아보기", isMimicData({ skins: { kakao: {} } }) && isMimicData({ kakaoBubble: "fill" }) && isMimicData({ profiles: [], bg: {} }) && !isMimicData({ apiKey: "x", recipes: [] }) && !isMimicData(null));
		const old = { kakaoBubble: "outline", skins: { kakao: { bg: "#123456", transparent: false, template: "", profiles: [], image: "" } } };
		const pl: any = new (Mimic as any)(fakeApp([[".obsidian/plugins/mimic/data.json", JSON.stringify(old)]]));
		await pl.onload();
		check("새 폴더에 설정이 없으면 옛 mimic 폴더 설정을 읽어 옴", pl.settings.skins.kakao.look.bg === "#123456" && pl.settings.skins.kakao.look.bubble === "outline");
		const other: any = new (Mimic as any)(fakeApp([[".obsidian/plugins/mimic/data.json", JSON.stringify({ apiKey: "sk-x" })]]));
		await other.onload();
		check("같은 id 남의 플러그인 설정이면 안 읽음", other.settings.skins.kakao.look.bg === "" && other.settings.skins.kakao.theme === "system");
		const mine: any = new (Mimic as any)(fakeApp([[".obsidian/plugins/mimic/data.json", JSON.stringify(old)]]));
		mine.data = { skins: { dc: { look: { bg: "#000000" } } } };
		await mine.onload();
		check("새 폴더에 설정이 있으면 그걸 씀", mine.settings.skins.dc.look.bg === "#000000" && mine.settings.skins.kakao.look.bg === "");
	}

	console.log("리본·기본색·고마운 분들");
	{
		const app: any = fakeApp([]);
		let opened2 = "";
		app.setting = { open() {}, openTabById(id: string) { opened2 = id; } };
		const pl: any = new (Mimic as any)(app);
		pl.manifest = { id: "mimic-style" };
		await pl.onload();
		check("리본 아이콘 하나(이름 미믹), 누르면 설정", pl.ribbon.length === 1 && pl.ribbon[0].title === "미믹" && !!icons[pl.ribbon[0].icon] && (pl.ribbon[0].cb(), opened2 === "mimic-style"));
		check("색 칸 처음 값: 다크면 다크 기본색", defaultColor("dc", "bg", "dark") === "#1e1f22" && defaultColor("kakao", "other", "dark") === "#3b3f45" && defaultColor("memo", "memo", "light") === "#fff6bf");
		(globalThis as any).document = { body: { classList: { contains: (c: string) => c === "theme-dark" } } };
		check("시스템이면 옵시디언 화면 따라감", defaultColor("twitter", "bg", "system") === "#000000");
		delete (globalThis as any).document;
		const css = require("fs").readFileSync(require("path").join(__dirname, "../styles.css"), "utf8");
		const missing: string[] = [];
		for (const mode of ["light", "dark"] as const) for (const [skin, cols] of Object.entries(DEFAULT_COLORS[mode])) for (const v of Object.values(cols as any)) if (!css.toLowerCase().includes(String(v))) missing.push(`${mode} ${skin} ${v}`);
		check("기본색 표가 styles.css 값과 같음", missing.length === 0, missing.join(", "));
		pl.settings.tab = "all";
		new (Mimic as any).SettingTabForTest(pl.app, pl).display();
		const rs = drawn.splice(0);
		check("전체 탭 맨 아래 고마운 분들", rs[rs.length - 1].name === "고마운 분들" && rs[rs.length - 1].desc === THANKS && THANKS === "슈크림 / 슈쥬 / 내 3번 자아 / 보라괴물");
		const man = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../manifest.json"), "utf8"));
		check("id·이름", man.id === "mimic-style" && man.name === "Mimic Style");
		check("설명 문구", JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../manifest.json"), "utf8")).description === "노트를 여러 커뮤니티/어플 스타일로 변환합니다.");
	}

	console.log("1.7.0: 날짜 칸");
	{
		const now = new Date(2026, 2, 9, 7, 5); // 2026-03-09 월 07:05
		const f = (t: string) => fillTemplate(t, now, "12");
		check("{YYYY}-{MM}-{DD}", f("{YYYY}-{MM}-{DD}") === "2026-03-09", f("{YYYY}-{MM}-{DD}"));
		check("{YY}.{M}.{D} {요일}", f("{YY}.{M}.{D} {요일}") === "26.3.9 월요일", f("{YY}.{M}.{D} {요일}"));
		check("{HH}:{mm} / {H}시", f("{HH}:{mm} / {H}시") === "07:05 / 7시");
		check("옛 칸도 그대로", f("[{날짜}] {시간}") === "[2026년 3월 9일 월요일] 오전 7:05");
		check("모르는 칸·빈 칸은 그대로", f("{이름} {} {YYYYY}") === "{이름} {} {YYYYY}");
	}

	console.log("영어 날짜 칸");
	{
		const now = new Date(2026, 11, 8, 15, 12); // 2026-12-08 화 15:12
		check("{day}", fillTemplate("{day}", now, "12") === "Tuesday");
		check("{date}", fillTemplate("[{date}]", now, "12") === "[Tuesday, December 8, 2026]", fillTemplate("[{date}]", now, "12"));
		check("{time} 12시간", fillTemplate("{time}", now, "12") === "3:12 PM" && fillTemplate("{time}", new Date(2026, 0, 1, 0, 5), "12") === "12:05 AM");
		check("{time} 24시간", fillTemplate("{time}", now, "24") === "15:12");
		check("한국어 칸과 섞어 씀", fillTemplate("{요일} {day}", now, "12") === "화요일 Tuesday");
	}

	console.log("1.7.0: 묶음 파일");
	{
		const all = ["kakao", "eta", "dc", "twitter", "memo"] as any;
		const text = JSON.stringify({ type: "mimic-theme", version: 2, name: "팩", skins: {}, people: { kakao: [{ name: "민지", image: "data:image/png;base64,AQID" }, { name: "", image: "x" }], 모름: [{ name: "a" }] }, templates: { memo: "[{날짜}]" }, clocks: { kakao: "24", eta: "99" }, memoScope: ["메모장", 3] });
		const b = readBundle(text, "팩.json", all)!;
		check("사람만 든 파일도 읽힘 (빈 이름·모르는 탭은 버림)", !!b && b.people.kakao!.length === 1 && !("모름" in b.people), b);
		check("든 것 목록", bundleParts(b).join() === "people,templates,clocks,memoScope", bundleParts(b));
		check("시간 형식은 12·24만", b.clocks.kakao === "24" && !b.clocks.eta);
		check("겉모양 없으면 테마로는 안 읽힘", readThemeFile(text, "팩.json", all, "x") === null);
		check("든 게 없으면 null", readBundle(JSON.stringify({ type: "mimic-theme", skins: {} }), "a.json", all) === null);
		const d = decodeDataUrl("data:image/jpeg;base64,AQID")!;
		check("그림 주소 풀기", d.ext === "jpg" && Array.from(d.bytes).join() === "1,2,3" && decodeDataUrl("data:text/html;base64,AA") === null);
		check("사람 합치기: 같은 이름 바꿈, @ 무시", JSON.stringify(mergePeople([{ name: "@yupi", image: "a", color: "" }, { name: "b", image: "", color: "" }], [{ name: "yupi", image: "z", color: "" }, { name: "새", image: "", color: "" }]).map((p) => p.name + p.image)) === '["yupiz","b","새"]');
		check("파일 이름 정리", safeName('민지/:*?"<>|', "x") === "민지" && safeName("  ", "사진") === "사진");
	}

	console.log("1.7.0: 사진 폴더·가져오기");
	{
		const app = fakeApp([["사진/프로필/민지.png", new Uint8Array([1, 2, 3])], "사진/프로필/유피.jpg", "딴데/곰.png", "사진/프로필/메모.md"]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const s = pl.settings;
		put(pl, "kakao", [{ name: "민지", image: "민지", color: "" }, { name: "곰", image: "곰.png", color: "" }, { name: "유피", image: "유피.jpg", color: "" }]);
		check("폴더 안 정했으면 지금처럼 볼트 전체에서", pl.avatarUrl("kakao", "곰", "") === "app://vault/딴데/곰.png");
		s.imageFolder = "사진/프로필/";
		check("폴더 정하면 이름만으로", pl.avatarUrl("kakao", "민지", "") === "app://vault/사진/프로필/민지.png" && pl.avatarUrl("kakao", "유피", "") === "app://vault/사진/프로필/유피.jpg");
		check("폴더에 없으면 볼트 전체에서", pl.avatarUrl("kakao", "곰", "") === "app://vault/딴데/곰.png");
		check("경로 그대로도 됨", pl.imageFile("딴데/곰.png")?.path === "딴데/곰.png");
		const r = await pl.saveImage("새 사람", "PNG", new Uint8Array([9, 9]));
		check("가져온 사진: 사진 폴더에 정한 이름으로, 칸엔 이름만", r.path === "사진/프로필/새 사람.png" && r.value === "새 사람" && pl.imageFile("새 사람")?.path === r.path, r);
		const r2 = await pl.saveImage("민지", "png", new Uint8Array([1, 2, 3]));
		check("내용까지 같으면 있는 파일 씀", r2.path === "사진/프로필/민지.png" && app.files.length === 5, r2);
		const r3 = await pl.saveImage("민지", "jpg", new Uint8Array([4]));
		check("이름이 겹치면 번호", r3.path === "사진/프로필/민지 2.jpg" && r3.value === "민지 2", r3);
		s.imageFolder = "";
		const r4 = await pl.saveImage("기본.png", "png", new Uint8Array([5]));
		check("폴더 안 정했으면 mimic-images, 칸엔 경로", r4.path === "mimic-images/기본.png" && r4.value === "mimic-images/기본.png", r4);
		s.imageFolder = "사진/프로필";

		console.log("1.7.0: 테마 속 사람·묶음 내보내기·가져오기");
		put(pl, "kakao", [{ name: "민지", image: "민지", color: "" }]);
		const t = await pl.saveTheme("kakao", "특별", true);
		check("테마에 사람도 저장", t.people?.kakao?.[0]?.name === "민지");
		put(pl, "kakao", [{ name: "나연", image: "", color: "" }]);
		pl.settings.themePeople = false;
		await pl.applyTheme("kakao", t.id);
		check("담긴 사람 더하기를 끄면 겉모양만", pl.people.list("kakao").map((p: any) => p.name).join() === "나연" && !pl.people.group("특별"));
		pl.settings.themePeople = true;
		await pl.applyTheme("kakao", t.id);
		check("테마 고르면 사람 목록에 더해짐 (없던 사람은 테마 이름 그룹으로)", pl.people.list("kakao").map((p: any) => p.name).join() === "나연,민지" && pl.people.group("특별")?.people.kakao[0].name === "민지", pl.people.groups);
		const t2 = await pl.saveTheme("kakao", "특별", false);
		check("사람 빼고 다시 저장하면 테마에서 빠짐", t2.id === t.id && !t2.people);
		s.skins.kakao.template = "[{YYYY}.{MM}.{DD}]";
		s.skins.kakao.clock = "24";
		s.memoScope = ["메모장"];
		const path = await pl.exportBundle("묶음", ["kakao", "memo"], ["people", "templates", "clocks", "memoScope"]);
		const out = JSON.parse(app.files.find((f: any) => f.path === path).data);
		check("겉모양 빼고 고른 것만", !Object.keys(out.skins).length && out.people.kakao.length === 2 && out.templates.kakao === "[{YYYY}.{MM}.{DD}]" && out.clocks.kakao === "24" && out.memoScope[0] === "메모장", out);
		check("사람 사진은 그림째, 못 찾은 사진은 비움", out.people.kakao.find((p: any) => p.name === "민지").image === "data:image/png;base64,AQID" && out.people.kakao.find((p: any) => p.name === "나연").image === "");

		const app2 = fakeApp([]);
		const other: any = new (Mimic as any)(app2);
		await other.onload();
		other.settings.imageFolder = "프사";
		const b = other.readBundleText(JSON.stringify(out), "묶음.json");
		const res = await other.importBundle(b, { name: "묶음.json" }, ["people", "clocks"]);
		const o = other.settings;
		check("고른 것만 들어옴 (틀·적용할 곳은 안 들어옴)", o.skins.kakao.clock === "24" && o.skins.kakao.template === "" && o.memoScope.length === 0);
		check("사람만 가져오면 바로 목록에, 그림은 사진 폴더에 파일로", res.people === 2 && other.people.find("kakao", "민지").image === "민지" && app2.files.some((f: any) => f.path === "프사/민지.png") && other.avatarUrl("kakao", "민지", "") === "app://vault/프사/민지.png" && app2.files.some((f: any) => f.path === "mimic-people/묶음.json"), other.people.groups);
		await other.importBundle(b, { name: "묶음.json" }, ["people"]);
		check("다시 가져와도 사진 안 늘어남", app2.files.filter((f: any) => f.path.startsWith("프사/")).length === 1);

		const withLook = JSON.stringify({ ...out, skins: { kakao: { mode: "dark" } } });
		const b2 = other.readBundleText(withLook, "특별팩.json");
		const r5 = await other.importBundle(b2, { name: "특별팩.json" }, ["looks", "people"]);
		check("겉모양과 함께면 사람은 테마에 붙음", !!r5.theme && r5.theme.people.kakao.length === 2 && o.skins.kakao.theme !== r5.theme.id);
		put(other, "kakao", []);
		await other.applyTheme("kakao", r5.theme.id);
		check("그 테마 고르면 사람 들어옴", other.people.list("kakao").length === 2 && o.skins.kakao.look.mode === "dark");
		const r6 = await other.importBundle(b2, { name: "특별팩.json" }, ["looks"]);
		check("사람 끄고 다시 가져오면 테마에서 사람 빠짐", r6.theme.id === r5.theme.id && !r6.theme.people);
		const saved = JSON.parse(JSON.stringify(o));
		const again: any = new (Mimic as any)(fakeApp([]));
		again.data = saved;
		await again.onload();
		check("사진 폴더도 저장했다 다시 읽힘", again.settings.imageFolder === "프사" && JSON.stringify(again.settings) === JSON.stringify(o));
	}

	console.log("1.7.0: 설정 화면");
	{
		const pl: any = new (Mimic as any)(fakeApp([]));
		await pl.onload();
		const tab: any = new (Mimic as any).SettingTabForTest(pl.app, pl);
		pl.settings.tab = "all";
		tab.display();
		let rs = drawn.splice(0);
		const folder = rs.find((r: any) => r.name === "사진 폴더");
		check("전체 탭에 사진 폴더 칸", !!folder && folder.parts[0].kind === "text");
		await folder.parts[0].change("/사진/");
		check("앞뒤 / 정리해서 저장", pl.settings.imageFolder === "사진");
		const hide = rs.find((r: any) => r.name === "탐색기에서 테마 폴더 숨기기");
		check("테마 폴더 숨기기: 처음엔 켜짐", !!hide && hide.parts[0].value === true && pl.settings.hideThemeFolder === true);
		await hide.parts[0].change(false);
		check("끄면 저장됨", pl.settings.hideThemeFolder === false && pl.data.hideThemeFolder === false);
		const hideP = rs.find((r: any) => r.name === "탐색기에서 사람 폴더 숨기기");
		check("사람 폴더 숨기기: 처음엔 켜짐", !!hideP && hideP.parts[0].value === true && pl.settings.hidePeopleFolder === true);
		await hideP.parts[0].change(false);
		check("사람 폴더 숨기기 끄면 저장됨", pl.settings.hidePeopleFolder === false && pl.data.hidePeopleFolder === false);
		const hideI = rs.find((r: any) => r.name === "탐색기에서 미믹 사진 폴더 숨기기");
		check("미믹 사진 폴더 숨기기: 처음엔 켜짐", !!hideI && hideI.parts[0].value === true && pl.settings.hideImageFolder === true);
		await hideI.parts[0].change(false);
		check("미믹 사진 폴더 숨기기 끄면 저장됨", pl.settings.hideImageFolder === false && pl.data.hideImageFolder === false);
		check("숨기기 CSS: 그 폴더 줄만, 따옴표 걸러냄", explorerHideCss("mimic-themes").includes('.nav-folder-title[data-path="mimic-themes"]') && explorerHideCss('an"b\\c').includes('data-path="anbc"'));
		pl.settings.tab = "kakao";
		put(pl, "kakao", [{ name: "민지", image: "", color: "" }]);
		tab.display();
		rs = drawn.splice(0);
		const btn = (r: any) => r?.parts.some((p: any) => p.kind === "extra" && p.click);
		check("기본 프로필 사진·사람 줄에 가져오기 버튼", btn(rs.find((r: any) => r.name === "기본 프로필 사진")) && rs.filter((r: any) => r.parts.filter((p: any) => p.kind === "extra").length >= 2).length >= 2);
		check("틀 설명은 짧게, 칸은 사용법 노트로", rs.find((r: any) => r.name === "내 틀").desc.includes("사용법 노트"));
		const save = rs.find((r: any) => r.name === "테마").parts.find((p: any) => p.kind === "extra");
		save.click();
		const m: any = opened.pop();
		const ms = drawn.splice(0);
		check("테마 저장 창에 사람 함께 저장 칸", m?.titleEl.text === "테마 저장" && ms.some((r: any) => r.name === "사람 목록도 함께 저장"));
	}

	console.log("사람 그룹 (볼트 파일)");
	{
		const app = fakeApp([
			["mimic-people/학교.json", JSON.stringify({ type: "mimic-people", version: 1, people: { kakao: [{ name: "민지", image: "a.png" }] } })],
			["mimic-people/2 회사.json", JSON.stringify({ type: "mimic-people", version: 1, people: { kakao: [{ name: "민지", image: "b.png" }, { name: "도윤", image: "" }], memo: [{ name: "너", color: "#00ff00" }] } })],
			["mimic-people/메모.json", "그냥 글"],
			["mimic-people/안/깊은.json", JSON.stringify({ type: "mimic-people", people: {} })],
		]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const st = pl.people;
		check("폴더 바로 안의 미믹 사람 파일만, 이름 순", st.groups.map((g: any) => g.name).join() === "2 회사,학교", st.groups.map((g: any) => g.name));
		check("같은 이름은 앞 그룹 것", st.find("kakao", "민지").image === "b.png" && st.list("kakao").length === 2);
		check("가려진 사람 알려 줌", st.shadowed("kakao", st.group("학교"), st.group("학교").people.kakao[0])?.name === "2 회사");
		check("메모장 색은 그룹에서", JSON.stringify(pl.look("memo").people) === '{"너":"#00ff00"}');

		const g = st.group("학교");
		g.people.kakao.push({ name: "하린", image: "", color: "" });
		await st.save(g);
		const f = app.files.find((x: any) => x.path === "mimic-people/학교.json");
		check("고치면 그 그룹 파일에 씀", JSON.parse(f.data).people.kakao[1].name === "하린");
		check("내가 쓴 파일 알림은 무시", (await st.changed(f.path, f.data)) === false);
		const remote = JSON.stringify({ type: "mimic-people", version: 1, people: { kakao: [{ name: "서아", image: "" }] } });
		f.data = remote;
		check("다른 기기에서 바뀌면 다시 읽음", (await st.changed(f.path, remote)) === true && !!st.find("kakao", "서아") && !st.find("kakao", "하린"));

		const ng = await st.addGroup("학교");
		check("겹치는 이름은 번호 붙여 새 그룹", ng.name === "학교 2" && app.files.some((x: any) => x.path === "mimic-people/학교 2.json"));
		check("이미 있는 이름으로는 못 바꿈", (await st.renameGroup(ng, "학교")) === false);
		await st.renameGroup(ng, "동아리/1");
		check("이름 바꾸면 파일도 (못 쓰는 글자는 빈칸)", ng.name === "동아리 1" && app.files.some((x: any) => x.path === "mimic-people/동아리 1.json") && !app.files.some((x: any) => x.path === "mimic-people/학교 2.json"));
		check("내가 바꾼 이름 알림은 무시", (await st.changed("mimic-people/학교 2.json", null)) === false);
		await st.removeGroup(ng);
		check("그룹 지우면 파일도", !app.files.some((x: any) => x.path.startsWith("mimic-people/동아리")) && !st.group("동아리 1"));

		pl.settings.tab = "kakao";
		const tab: any = new (Mimic as any).SettingTabForTest(pl.app, pl);
		drawn.splice(0);
		tab.display();
		const rs = drawn.splice(0);
		const head = rs.find((r: any) => r.name === "학교");
		check("설정 화면: 그룹 줄과 그 안 사람", !!head && head.desc === "1명" && rs.some((r: any) => r.parts[0]?.kind === "text" && r.parts[0].value === "서아"));
		const nameBox = rs.find((r: any) => r.parts[0]?.kind === "text" && r.parts[0].value === "서아");
		await nameBox.parts[0].change("민지");
		check("이름 고치면 파일에 쓰이고 가려짐 표시", JSON.parse(app.files.find((x: any) => x.path === "mimic-people/학교.json").data).people.kakao[0].name === "민지" && nameBox.desc === "2 회사 그룹의 같은 이름이 먼저 쓰입니다", nameBox.desc);
	}

	console.log("사람 그룹: 처음 쓰기");
	{
		const app = fakeApp([]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		pl.settings.tab = "twitter";
		const tab: any = new (Mimic as any).SettingTabForTest(pl.app, pl);
		drawn.splice(0);
		tab.display();
		const rs = drawn.splice(0);
		const after = rs.slice(rs.findIndex((r: any) => r.name === "프로필 사진" && r.heading));
		const buttons = after.flatMap((r: any) => r.parts).filter((p: any) => p.kind === "button" && p.click);
		const addBtn = buttons.find((p: any) => p.text === "추가");
		check("그룹이 없을 때 추가 버튼", !!addBtn);
		check("그룹 추가 버튼은 사람 제목 줄에", rs.find((r: any) => r.name === "프로필 사진" && r.heading)?.parts.some((p: any) => p.text === "그룹 추가"));
		await addBtn.click();
		drawn.splice(0);
		check("누르면 '기본' 그룹 파일이 생기고 빈 사람 한 줄", pl.people.groups[0]?.name === "기본" && pl.people.groups[0].people.twitter.length === 1 && app.files.some((x: any) => x.path === "mimic-people/기본.json"));
	}

	console.log("너비·배율");
	{
		const app = fakeApp([]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const s = pl.settings;
		check("처음엔 기본 너비·100%", s.skins.kakao.look.width === "" && s.skins.kakao.look.scale === 100);
		pl.settings.tab = "all";
		const tab: any = new (Mimic as any).SettingTabForTest(pl.app, pl);
		drawn.splice(0);
		tab.display();
		let rs = drawn.splice(0);
		const w = rs.find((r: any) => r.name === "너비");
		const z = rs.find((r: any) => r.name === "배율");
		check("전체 탭에 너비·배율", !!w && !!z && w.parts[0].options.map((o: any) => o[0]).join() === ",500,600,800,full" && z.parts[0].value === "100");
		await w.parts[0].change("full");
		await z.parts[0].change("130");
		drawn.splice(0);
		check("전체 탭에서 고르면 모든 탭", SKINS.every(({ id }) => s.skins[id].look.width === "full" && s.skins[id].look.scale === 130));
		check("짤에 넘어감", pl.look("kakao").width === "full" && pl.look("kakao").scale === 130);
		pl.settings.tab = "dc";
		tab.display();
		rs = drawn.splice(0);
		await rs.find((r: any) => r.name === "너비").parts[0].change("600");
		drawn.splice(0);
		pl.settings.tab = "all";
		tab.display();
		rs = drawn.splice(0);
		check("탭마다 다르면 '탭마다 다름'", rs.find((r: any) => r.name === "너비").parts[0].value === "@mixed" && s.skins.dc.look.width === "600");
		const again: any = new (Mimic as any)(fakeApp([]));
		again.data = JSON.parse(JSON.stringify(s));
		await again.onload();
		check("저장했다 다시 읽힘", again.settings.skins.dc.look.width === "600" && again.settings.skins.kakao.look.scale === 130);
		const { cleanLook } = require("../src/themes");
		const bad = cleanLook("kakao", { width: "넓게", scale: 999 });
		check("이상한 값은 기본으로", bad.width === "" && bad.scale === 100);

		console.log("테마 틀 두 파일");
		const t1 = await pl.makeThemeTemplate();
		check("라이트·다크 두 파일", t1.join() === "mimic-themes/테마 틀 라이트.json,mimic-themes/테마 틀 다크.json" && t1.every((x: string) => app.files.some((f: any) => f.path === x)), t1);
		app.files.splice(app.files.findIndex((f: any) => f.path === "mimic-themes/테마 틀 라이트.json"), 1);
		const t2 = await pl.makeThemeTemplate();
		check("한쪽만 남아 있어도 둘 다 같은 번호로", t2.join() === "mimic-themes/테마 틀 라이트 2.json,mimic-themes/테마 틀 다크 2.json", t2);

		console.log("사용법 노트");
		const path = await pl.makeGuide();
		const note = app.files.find((f: any) => f.path === path);
		check("볼트 맨 위에 사용법 노트", path === "미믹 사용법.md" && !!note && String(note.data).includes("```mimic-kakao"));
		check("같은 이름이 있으면 번호", (await pl.makeGuide()) === "미믹 사용법 2.md");
		const blocks = [...String(note.data).matchAll(/```(mimic-\w+)\n([\s\S]*?)\n```/g)];
		check("네 형식 예시가 다 있음", blocks.map((m) => m[1]).join() === "mimic-kakao,mimic-eta,mimic-dc,mimic-twitter");
		const k = parseKakao(blocks[0][2]);
		check("카톡 예시가 제대로 읽힘", k[0].kind === "date" && k.some((x: any) => x.kind === "notice") && k.some((x: any) => x.kind === "msg" && x.mine));
		const e = parseBoard(blocks[1][2]);
		check("에타 예시가 제대로 읽힘", e.title !== "" && e.counts.length === 3 && e.comments[0].replies[0].writer);
		const t = parseTwitter(blocks[3][2]);
		check("트위터 예시가 제대로 읽힘", t.main?.who.handle === "minji" && t.main?.quote?.who?.handle === "school_cafe" && t.replies.length === 1);
		const memoEx = /```text\n([\s\S]*?)\n```/.exec(String(note.data))![1];
		check("메모장 예시도 읽힘", parseMemo(memoEx.split("\n")).some((x: any) => x.kind === "memo" && x.name === "민지"));
	}

	console.log("1.7.0: 글꼴 담기·스니펫");
	{
		const ttf = new Uint8Array([0, 1, 0, 0, 9, 9, 9]);
		const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 1, 2]);
		const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
		check("글꼴 종류 알아보기", fontKind(ttf) === "ttf" && fontKind(woff2) === "woff2" && fontKind(new Uint8Array([1, 2, 3, 4])) === null);
		check("글꼴 주소 만들고 풀기", fontDataUrl(ttf) === `data:font/ttf;base64,${b64(ttf)}` && decodeFontUrl(fontDataUrl(ttf)!)!.ext === "ttf");
		check("글꼴인 척하는 주소는 안 풀림", decodeFontUrl(`data:font/ttf;base64,${b64(new Uint8Array([1, 2, 3, 4]))}`) === null && fontDataUrl(new Uint8Array([1, 2])) === null);
		const css = `/* 색 바꾸기 */
body { --text-normal: red; }
@font-face { font-family: "손글씨"; font-weight: 700; src: url("data:font/woff2;base64,${b64(woff2)}") format("woff2"); }
@font-face { font-family: "손글씨"; src: url(data:application/font-woff2;charset=utf-8;base64,${b64(woff2)}) format("woff2"); }
@font-face { font-family: '웹글꼴'; src: url(https://example.com/a.woff2); }
@font-face { font-family: 가짜; src: url(data:font/ttf;base64,${b64(new Uint8Array([1, 2, 3, 4]))}); }
/* @font-face { font-family: 주석; src: url(data:font/ttf;base64,${b64(ttf)}); } */`;
		const fs = snippetFonts(css, "글꼴.css");
		check("스니펫: 글꼴만 골라냄 (주석·가짜 데이터·글꼴 아닌 규칙 빼고)", fs.map((f) => f.family).join() === "손글씨,웹글꼴", fs);
		check("스니펫: 보통 굵기 먼저, 이상한 mime도 앞머리로 확인", fs[0].data === `data:font/woff2;base64,${b64(woff2)}` && fs[0].file === "글꼴.css");
		check("스니펫: 인터넷 글꼴은 담을 수 없음 표시", fs[1].data === null && fs[1].remote);
		check("글꼴 없는 스니펫은 빈 목록", snippetFonts("body { color: red; } .x::before { content: '@font-face'; }", "a.css").length === 0);

		const app = fakeApp([["fonts/나눔.ttf", ttf], [".obsidian/snippets/글꼴.css", css], [".obsidian/snippets/색.css", "body{color:red}"]]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const s = pl.settings;
		const list = await pl.loadSnippetFonts();
		check("스니펫 폴더 읽기", list.map((f: any) => f.family).join() === "손글씨,웹글꼴");
		s.skins.kakao.look.font = "file:fonts/나눔.ttf";
		s.skins.memo.look.font = "name:손글씨";
		s.skins.dc.look.font = "name:웹글꼴";
		const r = await pl.buildBundle("글꼴팩", ["kakao", "memo", "dc"], ["looks", "fonts"]);
		check("볼트 글꼴·스니펫 글꼴 담김", r.bundle.fonts["file:fonts/나눔.ttf"]?.name === "나눔" && r.bundle.fonts["name:손글씨"]?.data === fs[0].data);
		check("못 담은 글꼴은 알려줌", r.missing.join() === "웹글꼴", r.missing);
		const r2 = await pl.buildBundle("글꼴팩", ["kakao"], ["looks"]);
		check("글꼴 파일 안 고르면 안 담음", !Object.keys(r2.bundle.fonts).length);
		put(pl, "kakao", [{ name: "민지", image: "", color: "" }, { name: "도윤", image: "", color: "" }]);
		put(pl, "eta", [{ name: "익명1", image: "", color: "" }]);
		const all = await pl.buildBundle("사람", ["kakao", "eta"], ["people"]);
		check("에타 사람도 내보냄", all.bundle.people.kakao?.length === 2 && all.bundle.people.eta?.[0]?.name === "익명1", all.bundle.people);
		const some = await pl.buildBundle("사람", ["kakao", "eta"], ["people"], (q: any) => q.name === "도윤");
		check("고른 사람만 내보냄", some.bundle.people.kakao?.map((q: any) => q.name).join() === "도윤" && !some.bundle.people.eta, some.bundle.people);

		const app2 = fakeApp([]);
		const other: any = new (Mimic as any)(app2);
		await other.onload();
		const b = other.readBundleText(require("../src/themes").bundleText(r.bundle), "글꼴팩.json");
		check("담긴 글꼴 읽힘 (안 쓰는 글꼴은 버림)", Object.keys(b.fonts).sort().join() === "file:fonts/나눔.ttf,name:손글씨" && bundleParts(b).includes("fonts"));
		const res = await other.importBundle(b, { name: "글꼴팩.json" }, ["looks", "fonts"]);
		check("가져오면 fonts 폴더에 풀고 테마가 그 파일을 씀", res.fonts === 2 && res.theme.skins.kakao.font === "file:fonts/나눔.ttf" && res.theme.skins.memo.font === "file:fonts/손글씨.woff2" && app2.files.some((f: any) => f.path === "fonts/손글씨.woff2"), res.theme.skins);
		check("못 담은 글꼴은 이름 그대로", res.theme.skins.dc.font === "name:웹글꼴");
		const res2 = await other.importBundle(b, { name: "글꼴팩2.json" }, ["looks"]);
		check("글꼴 끄고 가져오면 안 풂", res2.fonts === 0 && res2.theme.skins.memo.font === "name:손글씨" && app2.files.filter((f: any) => f.path.startsWith("fonts/")).length === 2);
		check("글꼴 빼고 테마 파일만 테마 폴더에", !JSON.parse(app2.files.find((f: any) => f.path === res.theme.file).data).fonts && JSON.parse(app2.files.find((f: any) => f.path === res.theme.file).data).skins.kakao.font === "file:fonts/나눔.ttf");
		await other.applyTheme("kakao", res.theme.id);
		const use = other.fontUsers("fonts/나눔.ttf");
		check("글꼴 쓰는 곳: 탭과 테마 (같은 이름은 한 번)", use.tabs.join() === "카톡" && use.themes.join() === res.theme.name, use);
		const nanum = app2.files.find((f: any) => f.path === "fonts/나눔.ttf");
		const before = app2.files.length;
		check("글꼴 지우기: 휴지통으로 1개", (await other.removeFontFiles([nanum])) === 1 && app2.files.length === before - 1 && !app2.files.includes(nanum));
		check("글꼴 지우기: 쓰던 탭은 기본 글꼴, 테마 쓰던 탭은 사용자 설정", other.settings.skins.kakao.look.font === "" && other.settings.skins.kakao.theme === "custom");
		check("글꼴 지우기: 테마는 그대로", other.themes.find((x: any) => x.id === res.theme.id)?.skins.kakao.font === "file:fonts/나눔.ttf");

		console.log("1.7.0: 공유하기");
		(Platform as any).isDesktopApp = false;
		const copied: string[] = [];
		const navDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
		Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async (t: string) => { copied.push(t); } } }, configurable: true });
		const sh = await pl.shareBundle(r.bundle);
		check("공유 창 없는 폰: 볼트에 저장 + 글꼴 뺀 내용 복사", sh.how === "saved" && sh.copied && sh.path === "mimic-themes/내보내기/글꼴팩.json" && !JSON.parse(copied[0]).fonts && JSON.parse(copied[0]).skins.kakao.font === "file:fonts/나눔.ttf", sh);
		check("복사한 내용은 붙여넣기로 다시 읽힘", !!pl.readBundleText(copied[0], "붙여넣기"));
		let sharedFile: any = null;
		Object.defineProperty(globalThis, "navigator", { value: { canShare: () => true, share: async (d: any) => { sharedFile = d.files[0]; } }, configurable: true });
		const sh2 = await pl.shareBundle(r.bundle);
		check("공유 창이 있으면 파일로 공유", sh2.how === "shared" && sharedFile?.name === "글꼴팩.json");
		Object.defineProperty(globalThis, "navigator", { value: { share: async () => { const e = new Error("x"); e.name = "AbortError"; throw e; } }, configurable: true });
		check("공유 창 닫으면 아무것도 안 함", (await pl.shareBundle(r.bundle)).how === "cancelled");
		if (navDesc) Object.defineProperty(globalThis, "navigator", navDesc);
		(Platform as any).isDesktopApp = true;

		console.log("1.7.0: 글꼴 폴더 옵션");
		pl.settings.tab = "all";
		const tab: any = new (Mimic as any).SettingTabForTest(pl.app, pl);
		tab.display();
		let rs = drawn.splice(0);
		const hideF = rs.find((r: any) => r.name === "탐색기에서 글꼴 폴더 숨기기");
		check("글꼴 폴더 숨기기: 처음엔 켜짐", !!hideF && hideF.parts[0].value === true);
		await hideF.parts[0].change(false);
		check("끄면 저장됨", pl.settings.hideFontFolder === false && pl.data.hideFontFolder === false);
		const fontRow = rs.find((r: any) => r.name === "글꼴");
		check("fonts 폴더 있으면 만들기 버튼 없음", !fontRow.parts.some((p: any) => p.kind === "extra" && p.click && fontRow.desc.includes("만들고")));
		check("글꼴 목록에 스니펫 글꼴", fontRow.parts[0].options.some((o: any) => o[0] === "name:손글씨" && o[1].includes("스니펫")));
		const empty: any = new (Mimic as any)(fakeApp([]));
		await empty.onload();
		empty.settings.tab = "kakao";
		await new Promise((r) => setTimeout(r, 0)); // 앞 화면이 스니펫을 읽고 다시 그리는 것까지 끝내기
		drawn.splice(0);
		const tab2: any = new (Mimic as any).SettingTabForTest(empty.app, empty);
		tab2.display();
		rs = drawn.splice(0);
		const fr = rs.find((r: any) => r.name === "글꼴");
		const mk = fr.parts.find((p: any) => p.kind === "extra");
		check("fonts 폴더 없으면 설명과 만들기 버튼", fr.desc.includes("만들고") && !!mk);
		notices.length = 0;
		await mk.click();
		check("누르면 폴더 생김", !!empty.app.vault.getAbstractFileByPath("fonts") && notices.some((n) => n.includes("만들었습니다")));
		drawn.splice(0);
	}

	console.log(failed ? `\n실패 ${failed}개` : "\n전부 통과");
	process.exit(failed ? 1 : 0);
})();
