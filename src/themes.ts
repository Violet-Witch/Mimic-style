// 미믹: 겉모양 값·테마·글꼴·추가 CSS (화면·옵시디언과 상관없는 순수 함수만)
import { Skin } from "./parse";

export type Mode = "system" | "light" | "dark";

/** 탭 하나의 겉모양. 테마에 담기는 것은 이것뿐 (틀·프로필 사진 목록·시간 형식·사람별 색은 빠짐) */
export interface LookValues {
	mode: Mode;
	font: string; // "" 시스템 · "@mimic" 미믹 고딕 · "file:경로" 볼트 글꼴 파일 · "name:이름" 설치된/직접 입력
	bg: string;
	transparent: boolean;
	css: string; // 추가 CSS (그 탭 짤 안에만)
	avatar: string; // 기본 프로필 사진: 볼트 경로 또는 data: 주소 (비면 사람 모양)
	bubble: string; // 카톡 fill·outline / 메모장 round·outline·folded
	mine: string;
	other: string;
	memo: string; // 메모장 상자 색
	rule: string; // 메모장 줄 색
	showOthers: boolean; // 메모장: 상대 프로필·이름 보이기
	width: string; // 짤 최대 너비: "" 기본(400px) · "full" 꽉 차게 · 숫자(px)
	scale: number; // 배율(%): 글자·사진·여백이 같이 커지고 작아짐
}

export const WIDTHS = ["", "500", "600", "800", "full"];
export const SCALES = [70, 80, 90, 100, 110, 120, 130, 140, 150, 160];

export function defaultLook(skin: Skin): LookValues {
	return {
		mode: "system",
		font: "",
		bg: "",
		transparent: false,
		css: "",
		avatar: "",
		bubble: skin === "memo" ? "round" : skin === "kakao" ? "fill" : "",
		mine: "",
		other: "",
		memo: "",
		rule: "",
		showOthers: false,
		width: "",
		scale: 100,
	};
}

const STR = ["font", "bg", "css", "avatar", "bubble", "mine", "other", "memo", "rule", "width"] as const;

/** 밖에서 온 값(저장 파일·남의 테마)을 형식에 맞게 걸러서 기본값 위에 얹음 */
export function cleanLook(skin: Skin, raw: any): LookValues {
	const l = defaultLook(skin);
	if (!raw || typeof raw !== "object") return l;
	if (raw.mode === "light" || raw.mode === "dark" || raw.mode === "system") l.mode = raw.mode;
	for (const k of STR) if (typeof raw[k] === "string") l[k] = raw[k];
	if (typeof raw.transparent === "boolean") l.transparent = raw.transparent;
	if (typeof raw.showOthers === "boolean") l.showOthers = raw.showOthers;
	if (l.width !== "full" && !/^\d{2,4}$/.test(l.width)) l.width = "";
	if (typeof raw.scale === "number" && raw.scale >= 50 && raw.scale <= 200) l.scale = Math.round(raw.scale);
	const shapes = skin === "memo" ? ["round", "outline", "folded"] : skin === "kakao" ? ["fill", "outline"] : [""];
	if (!shapes.includes(l.bubble)) l.bubble = shapes[0];
	return l;
}

export function sameLook(a: LookValues, b: LookValues): boolean {
	return (Object.keys(a) as (keyof LookValues)[]).every((k) => a[k] === b[k]);
}

/** 사람 하나: 이름과 사진, 메모장 말풍선 색, 트위터 아이디 */
export interface Person {
	name: string; // 카톡·메모장·에타 이름, 트위터 표시 이름
	handle?: string; // 트위터 아이디 (@ 빼고). 다른 탭은 없음
	image: string; // 볼트 안 이미지 경로·[[링크]]·사진 폴더 안 파일 이름, 또는 data: 주소(파일에 담겨 온 그림)
	color: string; // 메모장 말풍선 색 (비면 상대 기본색)
}

const noAt = (s: string) => s.trim().replace(/^@/, "");

/** 같은 사람인지 볼 때 쓰는 값: 아이디가 있으면 아이디, 없으면 이름 (@는 있든 없든 같음) */
export const personId = (p: Person) => noAt(p.handle ?? "") || noAt(p.name);

/**
 * 밖에서 온 사람 목록 거르기. 트위터는 아이디 칸이 따로 있고,
 * 예전처럼 이름 칸에 "@아이디"만 적혀 있으면 아이디 칸으로 옮김
 */
export function cleanPeople(raw: any, skin?: Skin): Person[] {
	if (!Array.isArray(raw)) return [];
	return raw.filter((p) => p && typeof p === "object").map((p) => {
		const out: Person = { name: String(p.name ?? ""), image: String(p.image ?? ""), color: String(p.color ?? "") };
		if (skin === "twitter") {
			let handle = noAt(String(p.handle ?? ""));
			if (!handle && out.name.trim().startsWith("@")) {
				handle = noAt(out.name);
				out.name = "";
			}
			out.handle = handle;
		}
		return out;
	});
}

/** 같은 사람(아이디, 없으면 이름)은 바꾸고, 없던 사람은 뒤에 붙임 (트위터 @는 있든 없든 같은 사람) */
export function mergePeople(list: Person[], add: Person[]): Person[] {
	const key = personId;
	const out = list.map((p) => ({ ...p }));
	for (const p of add) {
		if (!key(p)) continue;
		const i = out.findIndex((x) => key(x) === key(p));
		if (i >= 0) out[i] = { ...p };
		else out.push({ ...p });
	}
	return out;
}

export interface Theme {
	id: string;
	name: string;
	file: string; // 테마 파일 경로 (mimic-themes/…). 2.7까지 설정 안에 있던 테마는 가져온 파일 이름, 내가 저장했으면 ""
	skins: Partial<Record<Skin, LookValues>>;
	people?: Partial<Record<Skin, Person[]>>; // 테마를 고르면 그 탭 사람 목록에 더해짐
}

/** 고르기 칸에 보일 이름. 이름만 쓰고, 같은 목록에 같은 이름이 또 있을 때만 파일 이름을 붙여 구별 */
export function themeLabel(t: Theme, list: Theme[] = []): string {
	const twin = list.some((x) => x !== t && x.name === t.name);
	if (!twin) return t.name;
	return t.file ? `${t.name} (${t.file.replace(/^.*\//, "").replace(/\.json$/i, "")})` : `${t.name} (내 테마)`;
}

// ── 테마(묶음) 파일 ─────────────────────────────────────

export const THEME_MARK = "mimic-theme";

/** 파일 하나에 담을 수 있는 것. 다 고를 수 있고 비어도 됨 */
export interface Bundle {
	name: string;
	looks: Partial<Record<Skin, LookValues>>; // 겉모양 (가져오면 테마 목록에)
	people: Partial<Record<Skin, Person[]>>;
	templates: Partial<Record<Skin, string>>;
	clocks: Partial<Record<Skin, "12" | "24">>;
	memoScope: string[] | null;
	fonts: Record<string, BundleFont>; // 겉모양의 글꼴 값("file:…"·"name:…") → 담긴 글꼴 파일
}

/** 파일 안에 담긴 글꼴 하나 */
export interface BundleFont {
	name: string; // 풀 때 쓸 파일 이름 (확장자 빼고)
	data: string; // data:font/…;base64,…
}

export type BundlePart = "looks" | "fonts" | "people" | "templates" | "clocks" | "memoScope";

export const BUNDLE_PARTS: { id: BundlePart; label: string }[] = [
	{ id: "looks", label: "겉모양 (테마)" },
	{ id: "fonts", label: "글꼴 파일" },
	{ id: "people", label: "사람 목록" },
	{ id: "templates", label: "내 틀" },
	{ id: "clocks", label: "시간 형식" },
	{ id: "memoScope", label: "메모장 적용할 곳" },
];

export function emptyBundle(name = ""): Bundle {
	return { name, looks: {}, people: {}, templates: {}, clocks: {}, memoScope: null, fonts: {} };
}

/** 묶음에 실제로 든 것 */
export function bundleParts(b: Bundle): BundlePart[] {
	const has: Record<BundlePart, boolean> = {
		looks: Object.keys(b.looks).length > 0,
		fonts: Object.keys(b.fonts).length > 0,
		people: Object.values(b.people).some((l) => l && l.length),
		templates: Object.keys(b.templates).length > 0,
		clocks: Object.keys(b.clocks).length > 0,
		memoScope: !!b.memoScope?.length,
	};
	return BUNDLE_PARTS.map((p) => p.id).filter((id) => has[id]);
}

export function bundleText(b: Bundle): string {
	const o: any = { type: THEME_MARK, version: 2, name: b.name, skins: b.looks };
	if (Object.keys(b.people).length) o.people = b.people;
	if (Object.keys(b.templates).length) o.templates = b.templates;
	if (Object.keys(b.clocks).length) o.clocks = b.clocks;
	if (b.memoScope?.length) o.memoScope = b.memoScope;
	if (Object.keys(b.fonts).length) o.fonts = b.fonts;
	return JSON.stringify(o, null, 2);
}

export function themeFileText(name: string, skins: Partial<Record<Skin, LookValues>>): string {
	return bundleText({ ...emptyBundle(name), looks: skins });
}

/**
 * 손으로 고친 테마 파일도 읽히게: // 줄 주석, 블록 주석, 닫는 괄호 앞 끝 쉼표를 지우고 JSON으로 읽음.
 * 따옴표 안의 글자(CSS 속 // 같은 것)는 건드리지 않음
 */
export function parseJsonc(text: string): any {
	let out = "";
	let i = 0;
	const n = text.length;
	while (i < n) {
		const ch = text[i];
		if (ch === '"') {
			let j = i + 1;
			while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
			out += text.slice(i, j + 1);
			i = j + 1;
		} else if (ch === "/" && text[i + 1] === "/") {
			while (i < n && text[i] !== "\n") i++;
		} else if (ch === "/" && text[i + 1] === "*") {
			const end = text.indexOf("*/", i + 2);
			i = end < 0 ? n : end + 2;
		} else {
			out += ch;
			i++;
		}
	}
	// 끝 쉼표: 따옴표 밖에서 , 뒤에 빈칸만 있고 } 나 ] 가 오면 지움
	let clean = "";
	for (let k = 0; k < out.length; k++) {
		const ch = out[k];
		if (ch === '"') {
			let j = k + 1;
			while (j < out.length && out[j] !== '"') j += out[j] === "\\" ? 2 : 1;
			clean += out.slice(k, j + 1);
			k = j;
		} else if (ch === ",") {
			let j = k + 1;
			while (j < out.length && /\s/.test(out[j])) j++;
			if (out[j] !== "}" && out[j] !== "]") clean += ch;
		} else clean += ch;
	}
	return JSON.parse(clean.replace(/^\uFEFF/, ""));
}

/** 묶음 파일 읽기. 미믹 파일이 아니거나 든 게 없으면 null. 모르는 탭 이름은 버림 */
export function readBundle(text: string, fileName: string, skins: Skin[]): Bundle | null {
	let o: any;
	try {
		o = parseJsonc(text);
	} catch {
		return null;
	}
	if (!o || o.type !== THEME_MARK) return null;
	const b = emptyBundle(typeof o.name === "string" && o.name.trim() ? o.name.trim() : fileName.replace(/^.*\//, "").replace(/\.json$/i, ""));
	const obj = (x: any) => (x && typeof x === "object" ? x : {});
	for (const s of skins) {
		if (obj(o.skins)[s]) b.looks[s] = cleanLook(s, o.skins[s]);
		const ppl = cleanPeople(obj(o.people)[s], s).filter((p) => personId(p));
		if (ppl.length) b.people[s] = ppl;
		if (typeof obj(o.templates)[s] === "string") b.templates[s] = o.templates[s];
		const c = obj(o.clocks)[s];
		if (c === "12" || c === "24") b.clocks[s] = c;
	}
	if (Array.isArray(o.memoScope)) {
		const list = o.memoScope.filter((x: any) => typeof x === "string" && x.trim());
		if (list.length) b.memoScope = list;
	}
	// 글꼴은 담긴 겉모양이 쓰는 것만, 진짜 글꼴 파일 주소만
	const used = new Set(Object.values(b.looks).map((l) => l!.font));
	for (const [key, f] of Object.entries(obj(o.fonts))) {
		const font: any = f;
		if (!used.has(key) || !font || typeof font.data !== "string" || !decodeFontUrl(font.data)) continue;
		b.fonts[key] = { name: typeof font.name === "string" && font.name.trim() ? font.name.trim() : key.replace(/^(file|name):/, "").replace(/^.*\//, "").replace(FONT_EXT, ""), data: font.data };
	}
	return bundleParts(b).length ? b : null;
}

/** 테마 파일 읽기: 겉모양과, 겉모양과 같이 든 사람(테마를 고르면 더해짐). 미믹 테마가 아니거나 겉모양이 없으면 null */
export function readThemeFile(text: string, fileName: string, skins: Skin[], id: string): Theme | null {
	const b = readBundle(text, fileName, skins);
	if (!b || !Object.keys(b.looks).length) return null;
	const t: Theme = { id, name: b.name, file: fileName, skins: b.looks };
	if (Object.keys(b.people).length) t.people = b.people;
	return t;
}

/** data: 주소 → 바이트와 확장자 (그림이 아니면 null) */
export function decodeDataUrl(url: string): { ext: string; bytes: Uint8Array } | null {
	const m = /^data:image\/([a-z0-9.+-]+);base64,(.*)$/i.exec(url.trim());
	if (!m) return null;
	const sub = m[1].toLowerCase();
	const ext = sub === "jpeg" ? "jpg" : sub === "svg+xml" ? "svg" : sub;
	if (!/^[a-z0-9]+$/.test(ext)) return null;
	try {
		const bin = atob(m[2]);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return { ext, bytes };
	} catch {
		return null;
	}
}

export const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

/** 글꼴 파일 바이트의 앞머리로 종류 알아내기 (모르는 모양이면 null) */
export function fontKind(bytes: Uint8Array): "ttf" | "otf" | "woff" | "woff2" | null {
	const head = String.fromCharCode(...bytes.subarray(0, 4));
	if (head === "wOF2") return "woff2";
	if (head === "wOFF") return "woff";
	if (head === "OTTO") return "otf";
	if (head === "\u0000\u0001\u0000\u0000" || head === "true") return "ttf";
	return null;
}

export function bytesToBase64(bytes: Uint8Array): string {
	let bin = "";
	for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(bin);
}

/** 글꼴 바이트 → data: 주소 (글꼴이 아니면 null) */
export function fontDataUrl(bytes: Uint8Array): string | null {
	const kind = fontKind(bytes);
	return kind ? `data:font/${kind};base64,${bytesToBase64(bytes)}` : null;
}

/** data: 주소(종류 상관없이 base64) → 바이트 */
function base64Bytes(url: string): Uint8Array | null {
	const m = /^data:[^,;]*(?:;[^,;]*)*;base64,([A-Za-z0-9+/=\s]*)$/i.exec(url.trim());
	if (!m) return null;
	try {
		const bin = atob(m[1].replace(/\s+/g, ""));
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return bytes;
	} catch {
		return null;
	}
}

/** 스니펫에서 찾은 글꼴 하나 */
export interface SnippetFont {
	family: string;
	file: string; // 스니펫 파일 이름
	data: string | null; // 담을 수 있으면 data:font/… (안에 글꼴이 박혀 있고 진짜 글꼴일 때만)
	remote: boolean; // 인터넷 주소·설치 글꼴(local)로만 불러오는지
}

/**
 * 스니펫 CSS에서 @font-face만 골라 읽음. @font-face가 없는 스니펫(색·모양 등)은 빈 목록.
 * 같은 이름이 여러 개(굵게·기울임)면 보통 굵기·보통 모양을 먼저 씀
 */
export function snippetFonts(css: string, file: string): SnippetFont[] {
	const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
	const byFamily = new Map<string, { font: SnippetFont; regular: boolean }>();
	for (const m of body.matchAll(/@font-face\s*\{([^{}]*)\}/gi)) {
		const block = m[1];
		const fam = /font-family\s*:\s*(?:"([^"]+)"|'([^']+)'|([^;]+))/i.exec(block);
		const family = (fam?.[1] ?? fam?.[2] ?? fam?.[3] ?? "").trim();
		if (!family) continue;
		const weight = /font-weight\s*:\s*([^;]+)/i.exec(block)?.[1].trim().toLowerCase() ?? "normal";
		const style = /font-style\s*:\s*([^;]+)/i.exec(block)?.[1].trim().toLowerCase() ?? "normal";
		const regular = (weight === "normal" || weight === "400" || /^\d+\s+\d+$/.test(weight)) && style === "normal";
		let data: string | null = null;
		let remote = false;
		const src = block; // @font-face 안의 url()·local()은 src에만 나옴 (data: 주소 속 ; 때문에 src만 잘라 내지 않음)
		for (const u of src.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) {
			const url = (u[1] ?? u[2] ?? u[3] ?? "").trim();
			if (/^data:/i.test(url)) {
				const bytes = base64Bytes(url);
				const url2 = bytes ? fontDataUrl(bytes) : null;
				if (url2) {
					data = url2;
					break;
				}
			} else if (url) remote = true;
		}
		if (/local\(/i.test(src)) remote = true;
		if (!data && !remote) continue; // 글꼴 데이터도 주소도 없는 이상한 칸
		const font: SnippetFont = { family, file, data, remote: !data && remote };
		const old = byFamily.get(family);
		if (!old || (!old.regular && regular) || (!old.font.data && data && old.regular === regular)) byFamily.set(family, { font, regular });
	}
	return [...byFamily.values()].map((x) => x.font);
}

/** data:font/… 주소 → 바이트와 확장자. 앞머리가 진짜 글꼴일 때만 */
export function decodeFontUrl(url: string): { ext: string; bytes: Uint8Array } | null {
	const m = /^data:font\/(ttf|otf|woff2?);base64,([A-Za-z0-9+/=]*)$/.exec(url.trim());
	if (!m) return null;
	try {
		const bin = atob(m[2]);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		const kind = fontKind(bytes);
		return kind ? { ext: kind, bytes } : null;
	} catch {
		return null;
	}
}

/** 파일 이름으로 못 쓰는 글자 빼기 */
export function safeName(name: string, fallback: string): string {
	return name.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || fallback;
}

// ── 글꼴 ───────────────────────────────────────────────

export const MIMIC_GOTHIC = `"Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", sans-serif`;

export function fileFamily(path: string): string {
	let h = 2166136261;
	for (const ch of path) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
	return `mimic-f-${h.toString(36)}`;
}

const quote = (name: string) => `"${name.replace(/["\\\n;{}]/g, "")}"`;

/** 설정 값 → CSS font-family (시스템이면 "" = 옵시디언 글꼴) */
export function fontCss(font: string): string {
	if (!font) return "";
	if (font === "@mimic") return MIMIC_GOTHIC;
	if (font.startsWith("file:")) return `"${fileFamily(font.slice(5))}", var(--font-text, sans-serif)`;
	if (font.startsWith("name:")) return `${quote(font.slice(5))}, var(--font-text, sans-serif)`;
	return "";
}

export const FONT_EXT = /\.(ttf|otf|woff2?)$/i;

// ── 추가 CSS ───────────────────────────────────────────

/**
 * 그 탭 짤 안에만 먹게 감쌈. 괄호가 안 맞으면(감싼 밖으로 새어 나갈 수 있으면) 아예 안 씀
 */
export function scopeCss(skin: Skin, css: string): string | null {
	const body = css.replace(/<\/?style/gi, "");
	if (!body.trim()) return "";
	let depth = 0;
	for (const ch of body.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "")) {
		if (ch === "{") depth++;
		else if (ch === "}" && --depth < 0) return null;
	}
	if (depth !== 0 || /@import/i.test(body)) return null;
	return `.mimic-block.mimic-block-${skin} {\n${body}\n}`;
}
