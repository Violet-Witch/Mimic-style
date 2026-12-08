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
}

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
	};
}

const STR = ["font", "bg", "css", "avatar", "bubble", "mine", "other", "memo", "rule"] as const;

/** 밖에서 온 값(저장 파일·남의 테마)을 형식에 맞게 걸러서 기본값 위에 얹음 */
export function cleanLook(skin: Skin, raw: any): LookValues {
	const l = defaultLook(skin);
	if (!raw || typeof raw !== "object") return l;
	if (raw.mode === "light" || raw.mode === "dark" || raw.mode === "system") l.mode = raw.mode;
	for (const k of STR) if (typeof raw[k] === "string") l[k] = raw[k];
	if (typeof raw.transparent === "boolean") l.transparent = raw.transparent;
	if (typeof raw.showOthers === "boolean") l.showOthers = raw.showOthers;
	const shapes = skin === "memo" ? ["round", "outline", "folded"] : skin === "kakao" ? ["fill", "outline"] : [""];
	if (!shapes.includes(l.bubble)) l.bubble = shapes[0];
	return l;
}

export function sameLook(a: LookValues, b: LookValues): boolean {
	return (Object.keys(a) as (keyof LookValues)[]).every((k) => a[k] === b[k]);
}

export interface Theme {
	id: string;
	name: string;
	file: string; // 가져온 파일 이름 (내가 저장한 테마면 "")
	skins: Partial<Record<Skin, LookValues>>;
}

/** 드롭다운에 보일 이름 */
export function themeLabel(t: Theme): string {
	return t.file ? `${t.name} (${t.file})` : t.name;
}

// ── 테마 파일 ───────────────────────────────────────────

export const THEME_MARK = "mimic-theme";

export function themeFileText(name: string, skins: Partial<Record<Skin, LookValues>>): string {
	return JSON.stringify({ type: THEME_MARK, version: 1, name, skins }, null, 2);
}

/** 테마 파일 읽기. 미믹 테마가 아니면 null. 모르는 탭 이름은 버림 */
export function readThemeFile(text: string, fileName: string, skins: Skin[], id: string): Theme | null {
	let o: any;
	try {
		o = JSON.parse(text);
	} catch {
		return null;
	}
	if (!o || o.type !== THEME_MARK || typeof o.skins !== "object" || !o.skins) return null;
	const t: Theme = { id, name: typeof o.name === "string" && o.name.trim() ? o.name.trim() : fileName.replace(/\.json$/i, ""), file: fileName, skins: {} };
	for (const s of skins) if (o.skins[s]) t.skins[s] = cleanLook(s, o.skins[s]);
	return Object.keys(t.skins).length ? t : null;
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
