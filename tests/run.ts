// 글자 읽기·플러그인 연결 테스트 (화면은 tests/look.mjs 에서 진짜 브라우저로 봄)
// 실행: npm test
import { MarkdownView, drawn, fakeApp, fakeEditor, icons, opened } from "obsidian";
import Mimic, { DEFAULT_COLORS, THANKS, defaultColor, isMimicData, scopeSummary, toggleScope } from "../src/main";
import { SKINS, TEMPLATES, bodyStart, fillTemplate, findBlockLine, formatDate, formatTime, parseBoard, parseCounts, parseKakao, parseMemo, parseTwitter, parseWho, templateInsert } from "../src/parse";
import { MIMIC_GOTHIC, fileFamily, fontCss, readThemeFile, scopeCss, themeLabel } from "../src/themes";

let failed = 0;
function check(name: string, ok: boolean, detail: unknown = "") {
	console.log(`${ok ? "  ok " : "  !! "} ${name}${!ok && detail !== "" ? `\n      ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
	if (!ok) failed++;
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
		check("틀·시간 형식·사람", kk.template === "나: 옛 틀" && kk.clock === "24" && kk.people[0].name === "민지" && kk.people[0].color === "" && s.skins.twitter.people[0].name === "@yupi");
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
		check("틀 넣기 명령 다섯 개", pl.commands.map((c: any) => c.name).join() === "카톡 틀 넣기,에타 틀 넣기,디씨 틀 넣기,트위터 틀 넣기,사과의 메모장 틀 넣기", pl.commands.map((c: any) => c.name));
		s.skins.kakao.people = [{ name: "민지", image: "사진/민지.png", color: "" }];
		s.skins.twitter.people = [{ name: "@yupi", image: "[[yupi.jpg]]", color: "" }];
		check("이름으로 사진", pl.avatarUrl("kakao", "민지", "") === "app://vault/사진/민지.png");
		check("@ 붙여 등록 → @ 있든 없든", pl.avatarUrl("twitter", "yupi", "") === "app://vault/사진/yupi.jpg" && pl.avatarUrl("twitter", "@yupi", "") === "app://vault/사진/yupi.jpg");
		check("등록 안 됐으면 사람 모양", pl.avatarUrl("kakao", "모름", "") === null);
		s.skins.kakao.look.avatar = "사진/기본.png";
		check("기본 프로필 사진이 있으면 그것", pl.avatarUrl("kakao", "모름", "") === "app://vault/사진/기본.png" && pl.avatarUrl("kakao", "민지", "") === "app://vault/사진/민지.png");
		s.skins.eta.look.avatar = "data:image/png;base64,AAAA";
		check("테마에 담긴 그림은 그대로", pl.avatarUrl("eta", "익명1", "") === "data:image/png;base64,AAAA");
		check("탭마다 따로", pl.avatarUrl("twitter", "민지", "") === null);
		check("글꼴 폴더의 글꼴 파일만", pl.fontFiles().map((f: any) => f.path).join() === "fonts/나눔.ttf");

		const run = (id: string, text = "") => { const e = fakeEditor(text); pl.commands.find((c: any) => c.id === "insert-" + id).editorCallback(e); return e.text; };
		s.skins.kakao.clock = "24";
		check("탭 시간 형식대로 지금 시간", /\(\d\d:\d\d\)/.test(run("kakao")) && !run("kakao").includes("{"), run("kakao"));
		check("글 뒤면 줄 바꾸고 틀", run("eta", "앞에 글").startsWith("앞에 글\n```mimic-eta\n"));
		s.skins.twitter.template = "[{날짜}]\n본문";
		check("직접 쓴 틀에도 {날짜}", /^```mimic-twitter\n\[\d{4}년 /.test(run("twitter")), run("twitter"));
		check("메모장 틀은 울타리 없이", !run("memo").includes("```") && run("memo").includes("너: 내용"));

		s.skins.memo.people = [{ name: "너", image: "", color: "#ff0000" }, { name: "민지", image: "", color: "" }];
		s.skins.memo.look.font = "@mimic";
		const lk = pl.look("memo");
		check("메모장 사람별 색 (색 있는 사람만)", JSON.stringify(lk.people) === '{"너":"#ff0000"}' && lk.bubble === "round" && lk.font === MIMIC_GOTHIC, lk);

		console.log("적용할 곳");
		s.memoScope = ["메모장/", "따로/한개.md", "  ", "따로/확장자없음"];
		check("폴더 안", pl.inMemoScope("메모장/a.md") && pl.inMemoScope("메모장/안/b.md") && !pl.inMemoScope("메모장2/a.md"));
		check("파일 하나 (확장자 있든 없든)", pl.inMemoScope("따로/한개.md") && pl.inMemoScope("따로/확장자없음.md") && !pl.inMemoScope("따로/다른.md"));
		check("빈 칸은 무시", !pl.inMemoScope("아무거나.md"));
	}

	console.log("테마");
	{
		const app = fakeApp([["사진/기본.png", new Uint8Array([1, 2, 3])]]);
		const pl: any = new (Mimic as any)(app);
		await pl.onload();
		const s = pl.settings;
		pl.setLook("kakao", "mine", "#00ffaa");
		check("모양을 바꾸면 사용자 지정", s.skins.kakao.theme === "custom");
		const t = pl.saveTheme("kakao", "민트");
		check("저장하면 그 테마가 선택됨", s.skins.kakao.theme === t.id && t.skins.kakao.mine === "#00ffaa" && !t.file);
		pl.setLook("memo", "bubble", "folded");
		pl.saveTheme("memo", "민트");
		check("같은 이름으로 다른 탭 저장 → 한 테마에 두 탭", s.themes.length === 1 && Object.keys(t.skins).sort().join() === "kakao,memo");
		pl.setLook("kakao", "mine", "#111111");
		check("저장된 테마는 안 바뀜", t.skins.kakao.mine === "#00ffaa");
		pl.applyTheme("kakao", t.id);
		check("고르면 그 모양으로", s.skins.kakao.look.mine === "#00ffaa" && s.skins.kakao.theme === t.id);
		pl.applyTheme("kakao", "dark");
		check("다크를 고르면 색만 지우고 다크, 나머지 모양은 그대로", s.skins.kakao.look.mine === "" && s.skins.kakao.look.mode === "dark" && s.skins.kakao.theme === "dark");
		pl.setLook("kakao", "font", "@mimic");
		check("시스템·라이트·다크 중엔 글꼴을 바꿔도 그대로", s.skins.kakao.theme === "dark");
		pl.setLook("kakao", "bg", "#123456");
		check("색을 바꾸면 사용자 설정", s.skins.kakao.theme === "custom");
		pl.setLook("kakao", "bg", "");
		check("직접 고른 색을 다 되돌리면 다시 그 밝기", s.skins.kakao.theme === "dark");
		pl.applyTheme("kakao", t.id);
		pl.setLook("kakao", "font", "@mimic");
		check("저장한 테마 쓰다 글꼴 바꾸면 사용자 설정", s.skins.kakao.theme === "custom");
		pl.applyTheme("kakao", t.id);
		pl.setLook("kakao", "mine", "");
		check("저장한 테마 쓰다 색 되돌려도 사용자 설정", s.skins.kakao.theme === "custom");

		s.skins.memo.template = "내 틀";
		s.skins.memo.clock = "24";
		s.skins.memo.people = [{ name: "너", image: "", color: "#ff0000" }];
		s.memoScope = ["메모장/"];
		s.skins.memo.look.css = ".x{}";
		pl.resetSkin("memo");
		check("초기화: 모양·틀·시간 형식은 처음으로", s.skins.memo.look.css === "" && s.skins.memo.look.bubble === "round" && s.skins.memo.template === "" && s.skins.memo.clock === "12" && s.skins.memo.theme === "system");
		check("초기화: 사람 목록·적용할 곳·저장한 테마는 남음", s.skins.memo.people.length === 1 && s.memoScope.length === 1 && s.themes.includes(t));

		const file = JSON.stringify({ type: "mimic-theme", version: 1, name: "새벽", skins: { kakao: { mode: "dark" }, memo: { bubble: "outline" }, dc: { bg: "#000000" } } });
		const imp = pl.importThemeText(file, "새벽팩.json");
		check("가져오면 든 탭마다 목록에", pl.themesFor("kakao").some((x: any) => x.id === imp.id) && pl.themesFor("memo").some((x: any) => x.id === imp.id) && pl.themesFor("dc").some((x: any) => x.id === imp.id) && !pl.themesFor("eta").some((x: any) => x.id === imp.id));
		check("목록은 내 테마 먼저", pl.themesFor("kakao")[0].id === t.id && themeLabel(pl.themesFor("kakao")[1]) === "새벽 (새벽팩.json)");
		check("가져오기만 해서는 안 바뀜", s.skins.dc.look.bg === "");
		pl.applyTheme("dc", imp.id);
		check("고르면 바뀜", s.skins.dc.look.bg === "#000000" && s.skins.dc.theme === imp.id);
		const again = pl.importThemeText(JSON.stringify({ type: "mimic-theme", name: "새벽", skins: { kakao: { mode: "light" } } }), "새벽팩.json");
		check("같은 파일 다시 가져오면 바꿔 넣음", again.id === imp.id && s.themes.length === 2 && !imp.skins.dc && s.skins.dc.theme === "custom");
		check("미믹 테마가 아니면 null", pl.importThemeText('{"a":1}', "x.json") === null);
		pl.deleteTheme("memo", t.id);
		check("한 탭에서 지우면 그 탭에서만", !t.skins.memo && !!t.skins.kakao && s.themes.includes(t));
		pl.deleteTheme("kakao", t.id);
		check("다 지우면 테마째", !s.themes.includes(t));

		s.skins.eta.look.avatar = "사진/기본.png";
		s.skins.eta.look.css = ".x { color: red; }";
		const path = await pl.exportTheme("내 테마", ["eta", "dc"]);
		const out = JSON.parse(app.files.find((f: any) => f.path === path).data);
		check("내보내기: 테마 폴더에", path === "mimic-themes/내 테마.json", path);
		check("내보내기: 고른 탭만, 사진은 그림째", Object.keys(out.skins).join() === "eta,dc" && out.skins.eta.avatar === "data:image/png;base64,AQID" && out.skins.eta.css === ".x { color: red; }", out);
		const path2 = await pl.exportTheme("내 테마", ["eta"]);
		check("같은 이름이면 번호 붙임", path2 === "mimic-themes/내 테마 2.json", path2);
		const back = pl.importThemeText(out && JSON.stringify(out), "내 테마.json");
		check("내보낸 걸 다시 가져오면 그대로", back.skins.eta.avatar === out.skins.eta.avatar && back.skins.eta.css === out.skins.eta.css);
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
		pl.settings.skins.memo.people = [{ name: "너", image: "", color: "" }];
		const btns = rs.find((r: any) => r.parts.some((p: any) => p.kind === "button" && r.desc.startsWith("가져오기는")));
		check("전체 탭: 가져오기·내보내기 옆에 초기화 버튼", btns.parts.filter((p: any) => p.kind === "button").length === 3 && !row(rs, "초기화"));
		btns.parts.filter((p: any) => p.kind === "button")[2].click();
		const reset: any = opened.pop();
		check("초기화 창이 뜨고, 그것만으로는 안 바뀜", reset?.titleEl.text === "초기화" && pl.settings.skins.kakao.look.font === "@mimic");
		rows();

		pl.settings.tab = "kakao";
		tab.display();
		rs = rows();
		check("탭에는 초기화 칸이 없음", !row(rs, "초기화") && !rs.some((r: any) => r.parts.some((p: any) => p.kind === "button" && p.click && r.desc.startsWith("가져오기는") && r.parts.filter((q: any) => q.kind === "button").length > 2)));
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
		check("리본 아이콘 하나, 누르면 미믹 설정", pl.ribbon.length === 1 && pl.ribbon[0].title === "미믹 설정" && !!icons[pl.ribbon[0].icon] && (pl.ribbon[0].cb(), opened2 === "mimic-style"));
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

	console.log(failed ? `\n실패 ${failed}개` : "\n전부 통과");
	process.exit(failed ? 1 : 0);
})();
