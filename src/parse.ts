// 미믹: 코드블록 글자 → 그릴 거리 (화면과 상관없는 순수 함수만)

export interface Count {
	key: string; // 적은 그대로 (좋아요, 댓글 …)
	kind: CountKind; // 아이콘 종류
	value: string; // 적은 그대로 ("1.2만"도 됨)
}
export type CountKind = "like" | "comment" | "quote" | "repost" | "scrap" | "view" | "dislike" | "bookmark" | "text";

const KEYWORDS: Record<string, CountKind> = {
	좋아요: "like", 공감: "like", 추천: "like", 하트: "like", 마음: "like",
	댓글: "comment", 답글: "comment", 답장: "comment",
	인용: "quote",
	리트윗: "repost", 리포스트: "repost", 재게시: "repost", 알티: "repost",
	스크랩: "scrap",
	조회: "view", 조회수: "view",
	비추: "dislike", 비추천: "dislike",
	북마크: "bookmark", 저장: "bookmark",
};

/** `+`로 시작하는 줄이면 숫자들, 아니면 null. 숫자를 안 채운 칸은 빠짐 */
export function parseCounts(line: string): Count[] | null {
	const m = /^\+(.*)$/.exec(line.trim());
	if (!m) return null;
	const words = m[1].trim().split(/\s+/).filter(Boolean);
	const out: Count[] = [];
	for (let i = 0; i < words.length; i++) {
		const w = words[i];
		const kind = KEYWORDS[w];
		const next = words[i + 1];
		const nextIsValue = next !== undefined && !(next in KEYWORDS);
		if (kind) {
			if (nextIsValue) {
				out.push({ key: w, kind, value: next });
				i++;
			}
		} else if (nextIsValue) {
			// 모르는 낱말 + 값: 글자 그대로 보여 줌
			out.push({ key: w, kind: "text", value: next });
			i++;
		}
	}
	return out;
}

const DIVIDER = /^-{1,3}$/;
const BRACKET = /^\[(.+)\]$/;

// ── 카톡 ───────────────────────────────────────────────

export type KakaoItem =
	| { kind: "date"; text: string }
	| { kind: "notice"; text: string }
	| { kind: "msg"; name: string; mine: boolean; lines: string[]; time: string };

const TIME_TAIL = /\s*\(((?:오전|오후|AM|PM|am|pm)?\s*\d{1,2}:\d{2})\)\s*$/;
// "이름: 내용" (쌍점 뒤 띄어쓰기 필수: "ㅋㅋ 3:12" 같은 줄을 이름으로 오해하지 않게)
const SPEAKER = /^([^:]{1,20}?)\s*:(?:\s(.*)|)$/;

function takeTime(s: string): { text: string; time: string } {
	const m = TIME_TAIL.exec(s);
	return m ? { text: s.slice(0, m.index), time: m[1].trim() } : { text: s, time: "" };
}

export function parseKakao(src: string): KakaoItem[] {
	const out: KakaoItem[] = [];
	let last: Extract<KakaoItem, { kind: "msg" }> | null = null;
	for (const raw of src.split("\n")) {
		const line = raw.replace(/\r$/, "");
		const t = line.trim();
		if (!t) continue;
		const d = BRACKET.exec(t);
		if (d) {
			out.push({ kind: "date", text: d[1].trim() });
			last = null;
			continue;
		}
		const sp = SPEAKER.exec(t);
		if (sp) {
			const name = sp[1].trim();
			const { text, time } = takeTime(sp[2] ?? "");
			last = { kind: "msg", name, mine: name === "나", lines: [text], time };
			out.push(last);
			continue;
		}
		if (last) {
			// 이름 없는 줄 = 바로 위 말풍선의 다음 줄
			const { text, time } = takeTime(t);
			last.lines.push(text);
			if (time) last.time = time;
			continue;
		}
		out.push({ kind: "notice", text: t });
	}
	return out;
}

// ── 에타·디씨 (익명 게시판) ───────────────────────────

export interface BoardComment {
	text: string;
	writer: boolean; // 글쓴이가 단 댓글
	counts: Count[];
	replies: BoardComment[];
}
export interface BoardPost {
	title: string;
	body: string[];
	counts: Count[];
	comments: BoardComment[];
}

const WRITER = /^글쓴이\s*:\s?/;

function boardComment(s: string): BoardComment {
	const writer = WRITER.test(s);
	return { text: writer ? s.replace(WRITER, "") : s, writer, counts: [], replies: [] };
}

export function parseBoard(src: string): BoardPost {
	const post: BoardPost = { title: "", body: [], counts: [], comments: [] };
	const lines = src.split("\n").map((l) => l.replace(/\r$/, ""));
	let i = 0;
	while (i < lines.length && !lines[i].trim()) i++;
	const t = BRACKET.exec(lines[i]?.trim() ?? "");
	if (t) {
		post.title = t[1].trim();
		i++;
	}
	let inComments = false;
	let lastItem: { counts: Count[] } = post;
	let lastTop: BoardComment | null = null;
	for (; i < lines.length; i++) {
		const line = lines[i];
		const tr = line.trim();
		if (!inComments) {
			if (DIVIDER.test(tr)) {
				inComments = true;
				continue;
			}
			const c = parseCounts(tr);
			if (c) {
				post.counts = c;
				continue;
			}
			post.body.push(line);
			continue;
		}
		if (!tr) continue;
		const c = parseCounts(tr);
		if (c) {
			lastItem.counts = c;
			continue;
		}
		if (/^ㄴ/.test(tr)) {
			const r = boardComment(tr.replace(/^ㄴ\s?/, ""));
			if (lastTop) lastTop.replies.push(r);
			else post.comments.push((lastTop = r));
			lastItem = r;
			continue;
		}
		lastTop = boardComment(tr);
		post.comments.push(lastTop);
		lastItem = lastTop;
	}
	// 본문 앞뒤 빈 줄 정리
	while (post.body.length && !post.body[0].trim()) post.body.shift();
	while (post.body.length && !post.body[post.body.length - 1].trim()) post.body.pop();
	return post;
}

// ── 트위터 ─────────────────────────────────────────────

export interface Who {
	name: string; // 보이는 이름 (없으면 아이디)
	handle: string; // @ 뺀 아이디 (없으면 "")
}
export interface Tweet {
	who: Who;
	body: string[];
	quote: { who: Who | null; body: string[] } | null;
	counts: Count[];
}
export interface Thread {
	main: Tweet | null;
	replies: Tweet[];
}

/** "[이름 @아이디]", "[@아이디]", "[이름]" */
export function parseWho(s: string): Who {
	const m = /^(.*?)\s*@(\S+)$/.exec(s.trim());
	if (m) return { name: m[1].trim() || m[2], handle: m[2] };
	return { name: s.trim(), handle: "" };
}

export function parseTwitter(src: string): Thread {
	const th: Thread = { main: null, replies: [] };
	let cur: Tweet | null = null;
	let inReplies = false;
	const start = (who: Who) => {
		cur = { who, body: [], quote: null, counts: [] };
		if (inReplies || th.main) th.replies.push(cur);
		else th.main = cur;
	};
	for (const raw of src.split("\n")) {
		const line = raw.replace(/\r$/, "");
		const tr = line.trim();
		if (DIVIDER.test(tr)) {
			inReplies = true;
			cur = null;
			continue;
		}
		const q = /^>\s?(.*)$/.exec(tr);
		if (q && cur) {
			const tw = cur as Tweet;
			const inner = q[1];
			const head = BRACKET.exec(inner.trim());
			if (!tw.quote) tw.quote = { who: head ? parseWho(head[1]) : null, body: head ? [] : [inner] };
			else tw.quote.body.push(inner);
			continue;
		}
		const h = BRACKET.exec(tr);
		if (h) {
			start(parseWho(h[1]));
			continue;
		}
		const c = parseCounts(tr);
		if (c && cur) {
			(cur as Tweet).counts = c;
			continue;
		}
		if (!cur) {
			if (!tr) continue;
			start({ name: "", handle: "" });
		}
		(cur as unknown as Tweet).body.push(line);
	}
	const trim = (a: string[]) => {
		while (a.length && !a[0].trim()) a.shift();
		while (a.length && !a[a.length - 1].trim()) a.pop();
	};
	for (const tw of [th.main, ...th.replies]) if (tw) {
		trim(tw.body);
		if (tw.quote) trim(tw.quote.body);
	}
	return th;
}

// ── 사과의 메모장 (코드블록이 아니라 노트 전체) ──────

export type MemoItem =
	| { kind: "date"; text: string; line: number }
	| { kind: "msg"; name: string | null; text: string; time: string; line: number } // name null = 나
	| { kind: "memo"; name: string | null; lines: string[]; line: number; end: number };

/** 노트 맨 앞 속성 칸(---)이 끝나는 다음 줄 */
export function bodyStart(lines: string[]): number {
	if (lines[0]?.trim() !== "---") return 0;
	for (let i = 1; i < lines.length; i++) if (lines[i].trim() === "---") return i + 1;
	return 0;
}

/**
 * 줄마다: [날짜] = 날짜, "이름: 내용" = 그 사람, 그냥 쓴 줄 = 나, ">" 줄이 이어지면 메모장 상자 하나.
 * 상자 첫 줄이 "> 이름: …"이면 그 사람이 보낸 메모
 */
export function parseMemo(lines: string[]): MemoItem[] {
	const out: MemoItem[] = [];
	for (let i = bodyStart(lines); i < lines.length; i++) {
		const t = lines[i].trim();
		if (!t) continue;
		const q = /^>\s?(.*)$/.exec(t);
		if (q) {
			const start = i;
			const body: string[] = [];
			while (i < lines.length && /^\s*>/.test(lines[i])) {
				body.push(lines[i].trim().replace(/^>\s?/, ""));
				i++;
			}
			i--;
			let name: string | null = null;
			const sp = SPEAKER.exec(body[0] ?? "");
			if (sp) {
				name = sp[1].trim();
				body[0] = sp[2] ?? "";
			}
			while (body.length && !body[0].trim()) body.shift();
			while (body.length && !body[body.length - 1].trim()) body.pop();
			out.push({ kind: "memo", name: name === "나" ? null : name, lines: body, line: start, end: i });
			continue;
		}
		const d = BRACKET.exec(t);
		if (d) {
			out.push({ kind: "date", text: d[1].trim(), line: i });
			continue;
		}
		const sp = SPEAKER.exec(t);
		const name = sp ? sp[1].trim() : null;
		const { text, time } = takeTime(sp ? sp[2] ?? "" : t);
		out.push({ kind: "msg", name: name === "나" ? null : name, text, time, line: i });
	}
	return out;
}

// ── 틀 ────────────────────────────────────────────────

export type BlockSkin = "kakao" | "eta" | "dc" | "twitter";
export type Skin = BlockSkin | "memo";
export const BLOCK_SKINS: { id: BlockSkin; label: string }[] = [
	{ id: "kakao", label: "카톡" },
	{ id: "eta", label: "에타" },
	{ id: "dc", label: "디씨" },
	{ id: "twitter", label: "트위터" },
];
export const SKINS: { id: Skin; label: string }[] = [...BLOCK_SKINS, { id: "memo", label: "사과의 메모장" }];

export type Clock = "12" | "24";

/** 기본 틀. {날짜}·{시간}은 넣는 순간의 날짜·시간으로 바뀜 */
export const TEMPLATES: Record<Skin, string> = {
	kakao: "[{날짜}]\n이름: 내용 ({시간})\n나: 내용 ({시간})",
	eta: "[제목]\n본문\n+ 공감  댓글  스크랩 \n-\n댓글\n+ 공감 \nㄴ대댓글\n댓글",
	dc: "[제목]\n본문\n+ 추천  비추  조회 \n-\n댓글\nㄴ대댓글\n댓글",
	twitter: "[이름 @아이디]\n본문\n> [이름 @아이디]\n> 인용내용\n+ 댓글  인용  좋아요 \n-\n[이름 @아이디]\n댓글\n+ 좋아요 ",
	memo: "[{날짜}]\n너: 내용\n내용\n> 메모 내용",
};

export const blockName = (s: Skin) => `mimic-${s}`;

const DAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

export function formatDate(d: Date): string {
	return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}`;
}

export function formatTime(d: Date, clock: Clock): string {
	const h = d.getHours();
	const m = String(d.getMinutes()).padStart(2, "0");
	if (clock === "24") return `${String(h).padStart(2, "0")}:${m}`;
	return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${m}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** 영어 날짜: Tuesday, December 8, 2026 (카톡 영어 날짜 줄과 같은 순서) */
export function formatDateEn(d: Date): string {
	return `${EN_DAYS[d.getDay()]}, ${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** 영어 시간: 12시간이면 3:12 PM, 24시간이면 15:12 */
export function formatTimeEn(d: Date, clock: Clock): string {
	if (clock === "24") return formatTime(d, "24");
	const h = d.getHours();
	return `${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
}

/** 틀에 쓸 수 있는 칸. {날짜}·{시간}({date}·{time})은 통째로, 나머지는 하나씩 */
export const TEMPLATE_TOKENS: Record<string, (d: Date, clock: Clock) => string> = {
	날짜: (d) => formatDate(d),
	시간: (d, c) => formatTime(d, c),
	요일: (d) => DAYS[d.getDay()],
	date: (d) => formatDateEn(d),
	time: (d, c) => formatTimeEn(d, c),
	day: (d) => EN_DAYS[d.getDay()],
	YYYY: (d) => String(d.getFullYear()),
	YY: (d) => String(d.getFullYear()).slice(-2),
	MM: (d) => pad(d.getMonth() + 1),
	M: (d) => String(d.getMonth() + 1),
	DD: (d) => pad(d.getDate()),
	D: (d) => String(d.getDate()),
	HH: (d) => pad(d.getHours()),
	H: (d) => String(d.getHours()),
	mm: (d) => pad(d.getMinutes()),
};

export function fillTemplate(t: string, now: Date, clock: Clock): string {
	return t.replace(/\{([^{}\s]{1,4})\}/g, (all, key: string) => (key in TEMPLATE_TOKENS ? TEMPLATE_TOKENS[key](now, clock) : all));
}

/** 틀 넣기에 쓸 글자 (코드블록 형식은 울타리까지, 메모장은 그대로) */
export function templateInsert(s: Skin, own: string, now: Date, clock: Clock): string {
	const body = fillTemplate(own.replace(/\s+$/, "") || TEMPLATES[s], now, clock);
	return s === "memo" ? body + "\n" : "```" + blockName(s) + "\n" + body + "\n```\n";
}

/**
 * 노트 줄들에서 이 코드블록이 시작하는 줄(``` 줄) 찾기.
 * 옵시디언이 블록 위치를 안 알려 줄 때 쓰는 대비책. 내용까지 같은 블록을 먼저, 없으면 이름만 같은 첫 블록
 */
export function findBlockLine(lines: string[], name: string, source: string): number | null {
	const want = source.replace(/\s+$/, "");
	let firstByName: number | null = null;
	for (let i = 0; i < lines.length; i++) {
		const m = /^\s*(`{3,}|~{3,})\s*(\S+)\s*$/.exec(lines[i]);
		if (!m || m[2] !== name) continue;
		if (firstByName === null) firstByName = i;
		const body: string[] = [];
		for (let j = i + 1; j < lines.length; j++) {
			if (lines[j].trim().startsWith(m[1])) break;
			body.push(lines[j]);
		}
		if (body.join("\n").replace(/\s+$/, "") === want) return i;
	}
	return firstByName;
}
