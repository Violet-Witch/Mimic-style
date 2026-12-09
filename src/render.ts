// 미믹: 그릴 거리 → 화면 (옵시디언 없이 보통 DOM만 씀. 테스트를 브라우저에서 그대로 돌리려고)
import {
	BlockSkin, BoardComment, BoardPost, Count, CountKind, KakaoItem, MemoItem, Skin, Thread, Tweet, Who,
	parseBoard, parseKakao, parseTwitter,
} from "./parse";

export interface RenderContext {
	/** 이름(또는 아이디)에 등록된 사진 주소. 없으면 null → 기본 사람 모양 */
	avatar: (key: string) => string | null;
	/** 트위터: 등록한 사람으로 빈 이름·아이디 채우기 (없으면 그대로) */
	who?: (w: Who) => Who;
}

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement | null, tag: K, cls = "", text?: string): HTMLElementTagNameMap[K] {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	parent?.appendChild(e);
	return e;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** 24칸짜리 그림 (선 그림) */
function svg(parent: HTMLElement, cls: string, inner: string, fill = false): SVGSVGElement {
	const s = document.createElementNS(SVG_NS, "svg");
	s.setAttribute("viewBox", "0 0 24 24");
	s.setAttribute("class", cls);
	s.setAttribute("aria-hidden", "true");
	s.setAttribute("fill", fill ? "currentColor" : "none");
	s.setAttribute("stroke", fill ? "none" : "currentColor");
	s.setAttribute("stroke-width", "1.8");
	s.setAttribute("stroke-linecap", "round");
	s.setAttribute("stroke-linejoin", "round");
	s.innerHTML = inner;
	parent.appendChild(s);
	return s;
}

export const ICONS: Record<Exclude<CountKind, "text">, string> = {
	like: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
	comment: '<path d="M4 5h16v11H9l-5 4z"/>',
	quote: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
	repost: '<path d="M7 7h10l-3-3M17 17H7l3 3"/><path d="M17 7v5M7 17v-5"/>',
	scrap: '<path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z"/>',
	view: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
	dislike: '<path d="M7 4h9l3 8h-6l1 6-2 2-5-8V4z"/>',
	bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
};
const THUMB_UP = '<path d="M7 11v9H3.5v-9z"/><path d="M7 11l3.6-7c1.5 0 2.6 1.1 2.3 2.6L12.4 10h6a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 17.2 20H7"/>';

/** 등록 안 된 사람: 머리 동그라미 + 반원 어깨 */
const PERSON = '<circle cx="12" cy="9.2" r="4.2"/><path d="M3.6 22.5c.6-5 4.1-8 8.4-8s7.8 3 8.4 8z"/>';

function avatar(parent: HTMLElement, cls: string, url: string | null): HTMLElement {
	const box = el(parent, "div", `mimic-avatar ${cls}`);
	if (url) {
		const img = el(box, "img");
		img.src = url;
		img.alt = "";
	} else {
		box.classList.add("is-default");
		svg(box, "mimic-person", PERSON, true);
	}
	return box;
}

/** 추가 CSS에서 사람마다 다르게 꾸밀 수 있게 이름(트위터는 아이디도)을 붙임: [data-name="민지"] */
function named(e: HTMLElement, name: string, handle = "") {
	if (name) e.setAttribute("data-name", name);
	if (handle) e.setAttribute("data-handle", handle);
}

function textBlock(parent: HTMLElement, cls: string, lines: string[]): HTMLElement {
	// 빈 줄도 그대로 (짤에서 줄 간격 맞추려고)
	return el(parent, "div", cls, lines.join("\n"));
}

function countRow(parent: HTMLElement, cls: string, counts: Count[], icons: Partial<Record<CountKind, string>> = {}): HTMLElement | null {
	if (!counts.length) return null;
	const row = el(parent, "div", `mimic-counts ${cls}`);
	for (const c of counts) {
		const item = el(row, "span", `mimic-count is-${c.kind}`);
		if (c.kind === "text") el(item, "span", "mimic-count-key", c.key);
		else svg(item, "mimic-icon", icons[c.kind] ?? ICONS[c.kind]);
		el(item, "span", "mimic-count-value", c.value);
	}
	return row;
}

// ── 카톡 ───────────────────────────────────────────────

export function renderKakao(items: KakaoItem[], ctx: RenderContext): HTMLElement {
	const root = el(null, "div", "mimic mimic-kakao");
	for (let i = 0; i < items.length; i++) {
		const it = items[i];
		if (it.kind === "date") {
			el(el(root, "div", "mimic-kakao-date"), "span", "", it.text);
			continue;
		}
		if (it.kind === "notice") {
			el(el(root, "div", "mimic-kakao-notice"), "span", "", it.text);
			continue;
		}
		const prev = items[i - 1];
		const next = items[i + 1];
		const sameAsPrev = prev?.kind === "msg" && prev.name === it.name;
		const sameAsNext = next?.kind === "msg" && next.name === it.name;
		// 카톡처럼: 같은 사람이 같은 시각에 이어 보낸 말은 마지막 말풍선에만 시각
		const showTime = !!it.time && !(sameAsNext && next.kind === "msg" && (next.time === it.time || !next.time));

		const row = el(root, "div", `mimic-kakao-row ${it.mine ? "is-mine" : "is-other"}${sameAsPrev ? " is-cont" : " is-first"}`);
		named(row, it.name);
		if (!it.mine) {
			if (sameAsPrev) el(row, "div", "mimic-avatar-space");
			else avatar(row, "mimic-kakao-avatar", ctx.avatar(it.name));
		}
		const col = el(row, "div", "mimic-kakao-col");
		if (!it.mine && !sameAsPrev) el(col, "div", "mimic-kakao-name", it.name);
		const line = el(col, "div", "mimic-kakao-line");
		textBlock(line, "mimic-kakao-bubble", it.lines);
		if (showTime) el(line, "span", "mimic-kakao-time", it.time);
	}
	return root;
}

// ── 에타·디씨 ──────────────────────────────────────────

/** 디씨 유동 아이피처럼 보이는 숫자 (글자에서 정해져서 매번 같음) */
export function fakeIp(seed: string): string {
	let h = 2166136261;
	for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
	return `${1 + (h % 223)}.${(h >>> 8) % 256}`;
}

function etaComment(parent: HTMLElement, c: BoardComment, label: string, reply: boolean, ctx: RenderContext) {
	const box = el(parent, "div", `mimic-eta-comment${reply ? " is-reply" : ""}`);
	named(box, label);
	if (reply) svg(box, "mimic-eta-reply-arrow", '<path d="M6 4v8h12M14 8l4 4-4 4"/>');
	const inner = el(box, "div", "mimic-eta-comment-inner");
	const head = el(inner, "div", "mimic-eta-comment-head");
	avatar(head, "mimic-eta-avatar is-small", ctx.avatar(label));
	el(head, "span", `mimic-eta-name${c.writer ? " is-writer" : ""}`, label);
	textBlock(inner, "mimic-eta-comment-text", [c.text]);
	countRow(inner, "mimic-eta-counts is-small", c.counts, { like: THUMB_UP });
}

export function renderEta(p: BoardPost, ctx: RenderContext): HTMLElement {
	const root = el(null, "div", "mimic mimic-eta");
	const head = el(root, "div", "mimic-eta-head");
	named(head, "익명");
	avatar(head, "mimic-eta-avatar", ctx.avatar("익명"));
	el(head, "span", "mimic-eta-name", "익명");
	if (p.title) el(root, "div", "mimic-eta-title", p.title);
	if (p.body.length) textBlock(root, "mimic-eta-body", p.body);
	countRow(root, "mimic-eta-counts", p.counts, { like: THUMB_UP });
	if (p.comments.length) {
		const list = el(root, "div", "mimic-eta-comments");
		// 익명 번호는 처음 나온 순서대로, 글쓴이는 따로
		let n = 0;
		const label = (c: BoardComment) => (c.writer ? "익명(글쓴이)" : `익명${++n}`);
		for (const c of p.comments) {
			etaComment(list, c, label(c), false, ctx);
			for (const r of c.replies) etaComment(list, r, label(r), true, ctx);
		}
	}
	return root;
}

function dcComment(parent: HTMLElement, c: BoardComment, reply: boolean) {
	const box = el(parent, "div", `mimic-dc-comment${reply ? " is-reply" : ""}`);
	const head = el(box, "div", "mimic-dc-comment-head");
	el(head, "span", "mimic-dc-nick", "ㅇㅇ");
	el(head, "span", "mimic-dc-ip", `(${fakeIp(c.text)})`);
	if (c.writer) el(head, "span", "mimic-dc-writer", "글쓴이");
	textBlock(box, "mimic-dc-comment-text", [c.text]);
	countRow(box, "mimic-dc-counts is-small", c.counts);
}

export function renderDc(p: BoardPost, _ctx: RenderContext): HTMLElement {
	const root = el(null, "div", "mimic mimic-dc");
	const top = el(root, "div", "mimic-dc-top");
	el(top, "div", "mimic-dc-title", p.title || " ");
	const meta = el(top, "div", "mimic-dc-meta");
	el(meta, "span", "mimic-dc-nick", "ㅇㅇ");
	el(meta, "span", "mimic-dc-ip", `(${fakeIp(p.title + p.body.join(""))})`);
	const view = p.counts.find((c) => c.kind === "view");
	if (view) el(meta, "span", "mimic-dc-view", `조회 ${view.value}`);
	if (p.body.length) textBlock(root, "mimic-dc-body", p.body);
	const votes = p.counts.filter((c) => c.kind !== "view");
	if (votes.length) {
		const box = el(root, "div", "mimic-dc-votes");
		for (const c of votes) {
			const v = el(box, "div", `mimic-dc-vote is-${c.kind}`);
			el(v, "div", "mimic-dc-vote-value", c.value);
			el(v, "div", "mimic-dc-vote-key", c.key);
		}
	}
	if (p.comments.length) {
		const total = p.comments.reduce((n, c) => n + 1 + c.replies.length, 0);
		const list = el(root, "div", "mimic-dc-comments");
		el(list, "div", "mimic-dc-comments-head", `전체 댓글 ${total}개`);
		for (const c of p.comments) {
			dcComment(list, c, false);
			for (const r of c.replies) dcComment(list, r, true);
		}
	}
	return root;
}

// ── 트위터 ─────────────────────────────────────────────

function whoAvatar(who: Who, ctx: RenderContext): string | null {
	return (who.handle && ctx.avatar("@" + who.handle)) || (who.handle && ctx.avatar(who.handle)) || (who.name && ctx.avatar(who.name)) || null;
}

function whoLine(parent: HTMLElement, who: Who) {
	const line = el(parent, "div", "mimic-tw-who");
	if (who.name) el(line, "span", "mimic-tw-name", who.name);
	if (who.handle) el(line, "span", "mimic-tw-handle", "@" + who.handle);
}

function tweet(parent: HTMLElement, tw: Tweet, main: boolean, ctx: RenderContext) {
	const fill = (w: Who) => (ctx.who ? ctx.who(w) : w);
	const who = fill(tw.who);
	const box = el(parent, "div", `mimic-tw-tweet${main ? " is-main" : " is-reply"}`);
	named(box, who.name, who.handle);
	avatar(box, "mimic-tw-avatar", whoAvatar(who, ctx));
	const col = el(box, "div", "mimic-tw-col");
	whoLine(col, who);
	if (tw.body.length) textBlock(col, "mimic-tw-body", tw.body);
	if (tw.quote) {
		const q = el(col, "div", "mimic-tw-quote");
		if (tw.quote.who) {
			const qw = fill(tw.quote.who);
			named(q, qw.name, qw.handle);
			const qh = el(q, "div", "mimic-tw-quote-head");
			avatar(qh, "mimic-tw-avatar is-tiny", whoAvatar(qw, ctx));
			whoLine(qh, qw);
		}
		if (tw.quote.body.length) textBlock(q, "mimic-tw-quote-body", tw.quote.body);
	}
	countRow(col, "mimic-tw-counts", tw.counts);
}

export function renderTwitter(th: Thread, ctx: RenderContext): HTMLElement {
	const root = el(null, "div", "mimic mimic-twitter");
	if (th.main) tweet(root, th.main, true, ctx);
	for (const r of th.replies) tweet(root, r, false, ctx);
	return root;
}

// ── 사과의 메모장 ───────────────────────────────────────

/**
 * 노트 한 조각(옵시디언이 나눈 문단 하나)에 든 것만 그림. 앞 조각의 마지막 것은 prev로 받아
 * 같은 사람이 이어 말하면 이름·사진을 다시 안 붙임
 */
export function renderMemo(items: MemoItem[], prev: MemoItem | null, ctx: RenderContext, look: Look): HTMLElement {
	const root = el(null, "div", "mimic mimic-memo");
	const who = (it: MemoItem | null) => (it && it.kind !== "date" ? it.name ?? "\u0000나" : null);
	let before = prev;
	for (const it of items) {
		if (it.kind === "date") {
			el(el(root, "div", "mimic-memo-date"), "span", "", it.text);
			before = it;
			continue;
		}
		const mine = it.name === null;
		const first = who(before) !== who(it);
		const row = el(root, "div", `mimic-memo-row ${mine ? "is-mine" : "is-other"}${first ? " is-first" : ""}${it.kind === "memo" ? " is-memo" : ""}`);
		named(row, it.name ?? "나");
		if (!mine && look.showOthers) {
			if (first) avatar(row, "mimic-memo-avatar", ctx.avatar(it.name!));
			else el(row, "div", "mimic-memo-avatar-space");
		}
		const col = el(row, "div", "mimic-memo-col");
		if (!mine && look.showOthers && first) el(col, "div", "mimic-memo-name", it.name!);
		if (it.kind === "memo") {
			const box = el(col, "div", "mimic-memo-note");
			textBlock(box, "mimic-memo-note-text", it.lines);
			el(col, "div", "mimic-memo-shared", "글이 공유되었습니다");
		} else {
			const line = el(col, "div", "mimic-memo-line");
			const b = textBlock(line, "mimic-memo-bubble", [it.text]);
			const color = !mine ? look.people?.[it.name!] : undefined;
			if (color) {
				b.style.setProperty("--mm-c", color);
				b.style.setProperty("--mm-t", textOn(color));
			}
			if (it.time) el(line, "span", "mimic-memo-time", it.time);
		}
		before = it;
	}
	return root;
}

// ── 바깥 상자 ───────────────────────────────────────────

export interface Look {
	bubble?: string; // 카톡: fill·outline / 메모장: round·outline·folded
	mode?: "system" | "light" | "dark"; // system = 옵시디언의 라이트·다크 그대로
	font?: string; // CSS font-family 값 (비면 시스템)
	bg?: string; // 직접 고른 배경색 (비면 기본)
	transparent?: boolean; // 배경 없음
	mine?: string; // 내 말풍선 색 (비면 기본)
	other?: string; // 상대 말풍선 색 (메모장은 목록에 없는 사람)
	memo?: string; // 메모장 상자 색
	rule?: string; // 메모장 줄 색
	showOthers?: boolean; // 메모장: 상대 프로필·이름 보이기
	people?: Record<string, string>; // 메모장: 이름 → 말풍선 색
	width?: string; // "" 기본 · "full" 꽉 차게 · 숫자(px)
	scale?: number; // 배율(%)
}

/** 말풍선 색 위에 올릴 글자색 (밝은 색엔 검정, 어두운 색엔 흰색) */
export function textOn(hex: string): string {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	if (!m) return "#111111";
	const n = parseInt(m[1], 16);
	const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
	const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
	return L > 0.4 ? "#111111" : "#ffffff";
}

/** 바깥 상자: 밝기·배경·글꼴·색을 붙임 (코드블록·메모장 공통) */
function frame(skin: Skin, card: HTMLElement, look: Look): HTMLElement {
	const wrap = el(null, "div", `mimic-block mimic-block-${skin}`);
	if (look.mode === "light") wrap.classList.add("is-light");
	if (look.mode === "dark") wrap.classList.add("is-dark");
	if (look.transparent) wrap.classList.add("is-transparent");
	if (skin === "kakao" && look.bubble === "outline") wrap.classList.add("is-outline");
	if (skin === "memo") wrap.classList.add(`is-${look.bubble || "round"}`);
	if (look.bg) card.style.setProperty("--mimic-bg-user", look.bg);
	if (look.font) card.style.setProperty("--mimic-font", look.font);
	if (look.width === "full") card.style.setProperty("--mimic-width", "100%");
	else if (look.width && /^\d+$/.test(look.width)) card.style.setProperty("--mimic-width", `${look.width}px`);
	// zoom: 글자·사진·여백을 한꺼번에. 너비도 같이 커지지만 노트 폭을 넘지는 않음
	if (look.scale && look.scale !== 100) (card.style as any).zoom = String(look.scale / 100);
	const pre = skin === "kakao" ? "--mk" : skin === "memo" ? "--mm" : "";
	if (pre && look.mine) {
		card.style.setProperty(`${pre}-mine`, look.mine);
		card.style.setProperty(`${pre}-mine-text`, textOn(look.mine));
		card.style.setProperty(`${pre}-mine-line`, look.mine); // 테두리만일 때도 고른 색 그대로
	}
	if (pre && look.other) {
		card.style.setProperty(`${pre}-other`, look.other);
		card.style.setProperty(`${pre}-other-text`, textOn(look.other));
		if (skin === "kakao") card.style.setProperty("--mk-line", look.other);
		if (skin === "memo") card.style.setProperty("--mm-other-line", look.other);
	}
	if (skin === "memo" && look.memo) {
		card.style.setProperty("--mm-memo", look.memo);
		card.style.setProperty("--mm-memo-text", textOn(look.memo));
		card.style.setProperty("--mm-memo-line", look.memo);
	}
	// 줄 색을 따로 안 골랐으면 메모장 색에서 조금 진하게(어두운 메모장은 밝게) 뽑음
	if (skin === "memo" && look.rule) card.style.setProperty("--mm-rule", look.rule);
	else if (skin === "memo" && look.memo) {
		const toward = textOn(look.memo) === "#111111" ? "#000000" : "#ffffff";
		card.style.setProperty("--mm-rule", `color-mix(in srgb, ${look.memo} 82%, ${toward})`);
	}
	wrap.appendChild(card);
	return wrap;
}

/**
 * 코드블록 자리에 넣을 것: 짤 + 적힌 글자 그대로.
 * 어느 쪽을 보일지는 CSS가 정함 (읽기 모드 = 짤, 쓰기 화면 = 글자)
 */
export function renderBlock(skin: BlockSkin, source: string, ctx: RenderContext, look: Look = {}): HTMLElement {
	const wrap = frame(skin, render(skin, source, ctx), look);
	el(wrap, "pre", "mimic-raw", source.replace(/\n$/, ""));
	return wrap;
}

/** 메모장 노트의 한 조각 */
export function renderMemoSection(items: MemoItem[], prev: MemoItem | null, ctx: RenderContext, look: Look = {}): HTMLElement {
	return frame("memo", renderMemo(items, prev, ctx, look), look);
}

export function render(skin: BlockSkin, source: string, ctx: RenderContext): HTMLElement {
	switch (skin) {
		case "kakao": return renderKakao(parseKakao(source), ctx);
		case "eta": return renderEta(parseBoard(source), ctx);
		case "dc": return renderDc(parseBoard(source), ctx);
		case "twitter": return renderTwitter(parseTwitter(source), ctx);
	}
}
