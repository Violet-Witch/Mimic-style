import {
	App, Editor, MarkdownPostProcessorContext, MarkdownView, Modal, Notice, Plugin, PluginSettingTab, Setting, TAbstractFile, TFile, TFolder, addIcon, normalizePath,
} from "obsidian";
import { BLOCK_SKINS, Clock, MemoItem, SKINS, Skin, TEMPLATES, blockName, findBlockLine, parseMemo, templateInsert } from "./parse";
import { Look, renderBlock, renderMemoSection } from "./render";
import {
	FONT_EXT, LookValues, Mode, Theme, cleanLook, defaultLook, fileFamily, fontCss, readThemeFile, scopeCss, themeFileText, themeLabel,
} from "./themes";

export interface Person {
	name: string; // 카톡·메모장 이름, 트위터 아이디(@ 있든 없든) 또는 이름
	image: string; // 볼트 안 이미지 경로 또는 [[링크]]
	color: string; // 메모장 말풍선 색 (비면 상대 기본색)
}

interface SkinSettings {
	look: LookValues;
	theme: string; // "system"·"light"·"dark" 기본색 · "custom" 사용자 설정 · 저장한 테마 id
	template: string; // 비면 기본 틀
	clock: Clock;
	people: Person[];
}

export interface Settings {
	tab: Skin | "all";
	skins: Record<Skin, SkinSettings>;
	themes: Theme[];
	memoScope: string[]; // 사과의 메모장으로 볼 폴더·파일
}

export const THEME_FOLDER = "mimic-themes";

// 리본 아이콘: 사과 꼭지 달린 닫힌 상자, 네모 눈, 닫힌 선에 이빨 두 개 (24칸 그림을 100칸으로 키움)
export const ICON_ID = "mimic-box";
export const ICON_SVG = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13V8.5A3 3 0 0 1 6 5.5h12a3 3 0 0 1 3 3V13"/><path d="M3 13h18v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M6.9 13l1.3 2.2 1.3-2.2M14.5 13l1.3 2.2 1.3-2.2"/><rect x="8" y="9.3" width="1.8" height="1.8" fill="currentColor" stroke="none"/><rect x="14.2" y="9.3" width="1.8" height="1.8" fill="currentColor" stroke="none"/><path d="M12 5.5c0-1.3.4-2.4 1.3-3.3"/></g>`;

/** 설정 화면 맨 아래 고마운 분들 */
export const THANKS = "슈크림 / 슈쥬 / 내 3번 자아 / 보라괴물";
export const FONT_FOLDER = "fonts";

const skinDefaults = (skin: Skin): SkinSettings => ({ look: defaultLook(skin), theme: "system", template: "", clock: "12", people: [] });

export const PRESETS: { id: Mode; label: string }[] = [
	{ id: "system", label: "시스템" },
	{ id: "light", label: "라이트" },
	{ id: "dark", label: "다크" },
];
const isPreset = (id: string): id is Mode => id === "system" || id === "light" || id === "dark";
const COLOR_KEYS = ["bg", "mine", "other", "memo", "rule"] as const;
const noColors = (l: LookValues) => COLOR_KEYS.every((k) => !l[k]);
/** 기본색 테마(시스템·라이트·다크)인지 사용자 설정인지 겉모양으로 판단 */
const presetOf = (l: LookValues): string => (noColors(l) ? l.mode : "custom");

export function defaults(): Settings {
	const skins = {} as Record<Skin, SkinSettings>;
	for (const { id } of SKINS) skins[id] = skinDefaults(id);
	return { tab: "kakao", skins, themes: [], memoScope: [] };
}

const people = (raw: any): Person[] =>
	Array.isArray(raw)
		? raw.filter((p) => p && typeof p === "object").map((p) => ({ name: String(p.name ?? ""), image: String(p.image ?? ""), color: String(p.color ?? "") }))
		: [];

/** 저장된 설정 읽기. 1.0.0·1.1.0 모양도 옮김 */
export function loadSettings(saved: any): Settings {
	const s = defaults();
	if (!saved || typeof saved !== "object") return s;
	if (saved.tab === "all" || SKINS.some(({ id }) => id === saved.tab)) s.tab = saved.tab;
	if (Array.isArray(saved.memoScope)) s.memoScope = saved.memoScope.filter((x: any) => typeof x === "string");
	if (Array.isArray(saved.themes)) {
		for (const t of saved.themes) {
			if (!t || typeof t.id !== "string" || typeof t.name !== "string") continue;
			const skins: Theme["skins"] = {};
			for (const { id } of SKINS) if (t.skins?.[id]) skins[id] = cleanLook(id, t.skins[id]);
			s.themes.push({ id: t.id, name: t.name, file: typeof t.file === "string" ? t.file : "", skins });
		}
	}
	const isNew = SKINS.some(({ id }) => saved.skins?.[id]?.look);
	for (const { id } of SKINS) {
		const k = s.skins[id];
		const old = saved.skins?.[id] ?? {};
		if (isNew) {
			k.look = cleanLook(id, old.look);
			k.theme = typeof old.theme === "string" ? old.theme : "";
			if (k.theme === "") k.theme = presetOf(k.look); // 1.2.0의 '기본'
			else if (!isPreset(k.theme) && k.theme !== "custom" && !s.themes.some((t) => t.id === k.theme && t.skins[id])) k.theme = "custom";
			k.template = typeof old.template === "string" ? old.template : "";
			k.clock = old.clock === "24" ? "24" : "12";
			k.people = people(old.people);
			continue;
		}
		// ── 1.1.0 이하에서 옮기기
		const l = k.look;
		if (saved.mode === "light" || saved.mode === "dark") l.mode = saved.mode;
		if (typeof old.bg === "string") l.bg = old.bg;
		else if (typeof saved.bg?.[id] === "string") l.bg = saved.bg[id]; // 1.0.0
		if (typeof old.transparent === "boolean") l.transparent = old.transparent;
		if (typeof old.template === "string") k.template = old.template;
		if (id === "kakao") {
			if (saved.kakaoBubble === "outline") l.bubble = "outline";
			if (typeof saved.kakaoMine === "string") l.mine = saved.kakaoMine;
			if (typeof saved.kakaoOther === "string") l.other = saved.kakaoOther;
			if (saved.clock === "24") k.clock = "24";
		}
		if (id === "eta" && typeof old.image === "string") l.avatar = old.image;
		if (id === "kakao" || id === "twitter") k.people = people(old.profiles ?? saved.profiles);
		k.theme = presetOf(l);
	}
	return s;
}

/** 미믹 설정 파일인지 (1.0.0~1.4.0 어느 모양이든) */
export function isMimicData(o: any): boolean {
	if (!o || typeof o !== "object") return false;
	if (o.skins && typeof o.skins === "object" && ["kakao", "eta", "dc", "twitter"].some((k) => k in o.skins)) return true;
	return "kakaoBubble" in o || ("profiles" in o && "bg" in o);
}

/** 적용할 곳 목록 켜고 끄기 (폴더는 경로, 파일은 .md까지) */
export function toggleScope(list: string[], path: string, on: boolean): string[] {
	const rest = list.filter((x) => x.replace(/\/$/, "") !== path);
	return on ? [...rest, path] : rest;
}

/** "폴더 2개, 파일 1개" */
export function scopeSummary(list: string[]): string {
	const files = list.filter((x) => /\.md$/i.test(x.trim())).length;
	const folders = list.filter((x) => x.trim() && !/\.md$/i.test(x.trim())).length;
	const parts = [];
	if (folders) parts.push(`폴더 ${folders}개`);
	if (files) parts.push(`파일 ${files}개`);
	return parts.length ? parts.join(", ") : "고른 곳 없음";
}

const newId = () => Math.random().toString(36).slice(2, 10);

export default class Mimic extends Plugin {
	/** 테스트에서 설정 화면을 흉내 내어 그려 보려고 */
	static SettingTabForTest: any;
	settings!: Settings;
	installedFonts: string[] = []; // 컴퓨터에 설치된 글꼴 (불러왔을 때만)
	private styleEl: HTMLStyleElement | null = null;
	private loadedFonts = new Set<string>();
	private memoCache: { text: string; items: MemoItem[] } | null = null;

	async onload() {
		this.settings = loadSettings((await this.loadData()) ?? (await this.oldData()));
		this.addSettingTab(new MimicSettingTab(this.app, this));
		addIcon(ICON_ID, ICON_SVG);
		this.addRibbonIcon(ICON_ID, "미믹 설정", () => this.openSettings());
		if (typeof document !== "undefined" && document.head) {
			this.styleEl = document.createElement("style");
			this.styleEl.id = "mimic-user-css";
			document.head.appendChild(this.styleEl);
		}
		this.updateCss();
		void this.loadFonts();

		for (const { id, label } of BLOCK_SKINS) {
			this.registerMarkdownCodeBlockProcessor(blockName(id), (source, el, ctx) => {
				const block = renderBlock(id, source, { avatar: (key) => this.avatarUrl(id, key, ctx.sourcePath) }, this.look(id));
				// 쓰기 화면에서 글자를 누르면 그 블록 안으로 커서를 옮김 (바로 고칠 수 있게)
				block.querySelector(".mimic-raw")?.addEventListener("click", (e) => {
					e.preventDefault();
					e.stopPropagation();
					this.editBlock(el, ctx, id, source);
				});
				el.appendChild(block);
			});
			this.addCommand({
				id: `insert-${id}`,
				name: `${label} 틀 넣기`,
				editorCallback: (editor: Editor) => insertText(editor, this.template(id)),
			});
		}

		// 사과의 메모장: 고른 폴더·파일의 노트를 읽기 모드에서 조각마다 바꿔 그림
		this.registerMarkdownPostProcessor((el, ctx) => this.memoSection(el, ctx));
		this.addCommand({
			id: "insert-memo",
			name: "사과의 메모장 틀 넣기",
			editorCallback: (editor: Editor) => insertText(editor, this.template("memo")),
		});
	}

	openSettings() {
		const setting = (this.app as any).setting;
		setting?.open();
		setting?.openTabById(this.manifest?.id ?? "mimic-style");
	}

	/**
	 * 1.4.0까지는 id가 mimic이라 설정이 plugins/mimic/data.json에 있었음. 새 폴더에 설정이 없을 때 한 번 읽어 옴.
	 * 같은 id를 쓰는 남의 플러그인 설정일 수 있어서, 미믹 설정 모양일 때만 씀
	 */
	async oldData(): Promise<any> {
		try {
			const vault: any = this.app.vault;
			const path = normalizePath(`${vault.configDir ?? ".obsidian"}/plugins/mimic/data.json`);
			if (!(await vault.adapter?.exists(path))) return null;
			const o = JSON.parse(await vault.adapter.read(path));
			return isMimicData(o) ? o : null;
		} catch {
			return null;
		}
	}

	onunload() {
		this.styleEl?.remove();
	}

	// ── 그리기 ─────────────────────────────────────────

	template(skin: Skin, now = new Date()): string {
		const k = this.settings.skins[skin];
		return templateInsert(skin, k.template, now, k.clock);
	}

	look(skin: Skin): Look {
		const k = this.settings.skins[skin];
		const l = k.look;
		const people: Record<string, string> = {};
		for (const p of k.people) if (p.name.trim() && p.color) people[p.name.trim()] = p.color;
		return {
			mode: l.mode, font: fontCss(l.font), bg: l.bg, transparent: l.transparent, bubble: l.bubble,
			mine: l.mine, other: l.other, memo: l.memo, rule: l.rule, showOthers: l.showOthers, people,
		};
	}

	inMemoScope(path: string): boolean {
		return this.settings.memoScope.some((raw) => {
			const p = normalizePath(raw.trim()).replace(/\/$/, "");
			if (!p || p === "/") return false;
			return path === p || path === p + ".md" || path.startsWith(p + "/");
		});
	}

	memoItems(text: string): MemoItem[] {
		if (this.memoCache?.text !== text) this.memoCache = { text, items: parseMemo(text.split("\n")) };
		return this.memoCache.items;
	}

	memoSection(el: HTMLElement, ctx: MarkdownPostProcessorContext) {
		if (!this.inMemoScope(ctx.sourcePath)) return;
		const info = ctx.getSectionInfo(el);
		if (!info) return;
		const items = this.memoItems(info.text);
		const mine = items.filter((it) => it.line >= info.lineStart && it.line <= info.lineEnd);
		if (!mine.length) return;
		let prev: MemoItem | null = null;
		for (const it of items) if (it.line < info.lineStart) prev = it;
		el.empty();
		el.appendChild(renderMemoSection(mine, prev, { avatar: (key) => this.avatarUrl("memo", key, ctx.sourcePath) }, this.look("memo")));
	}

	/** 블록이 들어 있는 편집 화면을 찾아 블록 첫 줄(``` 다음 줄)로 커서 */
	editBlock(el: HTMLElement, ctx: MarkdownPostProcessorContext, skin: Skin, source: string) {
		const view = this.app.workspace
			.getLeavesOfType("markdown")
			.map((l) => l.view)
			.find((v): v is MarkdownView => v instanceof MarkdownView && v.containerEl.contains(el));
		if (!view || view.getMode() !== "source") return;
		const editor = view.editor;
		let start: number | null = ctx.getSectionInfo(el)?.lineStart ?? null;
		if (start === null) start = findBlockLine(editor.getValue().split("\n"), blockName(skin), source);
		if (start === null) return;
		const line = Math.min(start + 1, editor.lineCount() - 1);
		editor.setCursor({ line, ch: 0 });
		editor.focus();
	}

	/** 사진 주소: 그 탭에 등록한 사람(트위터는 @ 있든 없든) → 없으면 그 탭의 기본 프로필 사진 → 없으면 null(사람 모양) */
	avatarUrl(skin: Skin, key: string, sourcePath: string): string | null {
		const k = this.settings.skins[skin];
		const norm = (s: string) => s.trim().replace(/^@/, "");
		const want = norm(key);
		const own = want && skin !== "eta" ? k.people.find((p) => norm(p.name) === want)?.image ?? "" : "";
		return (own && this.imageUrl(own, sourcePath)) || this.imageUrl(k.look.avatar, sourcePath);
	}

	imageUrl(raw: string, sourcePath = ""): string | null {
		if (!raw.trim()) return null;
		if (raw.startsWith("data:")) return raw;
		const file = this.imageFile(raw, sourcePath);
		return file ? this.app.vault.getResourcePath(file) : null;
	}

	imageFile(raw: string, sourcePath = ""): TFile | null {
		const link = raw.trim().replace(/^!?\[\[/, "").replace(/\]\]$/, "").split("|")[0].trim();
		if (!link) return null;
		const direct = this.app.vault.getAbstractFileByPath(link);
		if (direct instanceof TFile) return direct;
		return this.app.metadataCache.getFirstLinkpathDest(link, sourcePath);
	}

	// ── 추가 CSS·글꼴 ───────────────────────────────────

	/** 탭마다 추가 CSS를 그 탭 짤 안으로 감싸서 한 군데에. 괄호가 안 맞는 것은 뺌 */
	updateCss(): Skin[] {
		const bad: Skin[] = [];
		const parts: string[] = [];
		for (const { id } of SKINS) {
			const css = scopeCss(id, this.settings.skins[id].look.css);
			if (css === null) bad.push(id);
			else if (css) parts.push(css);
		}
		if (this.styleEl) this.styleEl.textContent = parts.join("\n");
		return bad;
	}

	fontFiles(): TFile[] {
		return this.app.vault.getFiles()
			.filter((f) => (f.path.startsWith(FONT_FOLDER + "/")) && FONT_EXT.test(f.name))
			.sort((a, b) => a.path.localeCompare(b.path));
	}

	/** 탭에서 고른 볼트 글꼴 파일을 읽어 둠 (한 번만) */
	async loadFonts() {
		for (const { id } of SKINS) {
			const f = this.settings.skins[id].look.font;
			if (!f.startsWith("file:")) continue;
			const path = f.slice(5);
			if (this.loadedFonts.has(path)) continue;
			const file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile)) continue;
			try {
				const face = new FontFace(fileFamily(path), await this.app.vault.readBinary(file));
				await face.load();
				document.fonts.add(face);
				this.loadedFonts.add(path);
			} catch (e) {
				console.error("[미믹] 글꼴을 읽지 못함", path, e);
			}
		}
	}

	/** 컴퓨터에 설치된 글꼴 목록 (컴퓨터판만. 처음 한 번 권한을 물음) */
	async loadInstalledFonts(): Promise<boolean> {
		const q = (window as any).queryLocalFonts;
		if (typeof q !== "function") return false;
		try {
			const list: { family: string }[] = await q.call(window);
			this.installedFonts = [...new Set(list.map((f) => f.family))].sort((a, b) => a.localeCompare(b, "ko"));
			return true;
		} catch (e) {
			console.error("[미믹] 설치된 글꼴 목록을 못 받음", e);
			return false;
		}
	}

	// ── 테마 ───────────────────────────────────────────

	themesFor(skin: Skin): Theme[] {
		const list = this.settings.themes.filter((t) => t.skins[skin]);
		return [...list.filter((t) => !t.file), ...list.filter((t) => t.file)];
	}

	/**
	 * 겉모양 값 하나 바꾸기. 색을 바꾸면 '사용자 설정'.
	 * 글꼴·모양 같은 건 시스템·라이트·다크면 그대로 두고, 저장한 테마를 쓰던 중이면 '사용자 설정'
	 */
	setLook<K extends keyof LookValues>(skin: Skin, key: K, value: LookValues[K]) {
		const k = this.settings.skins[skin];
		if (k.look[key] === value) return;
		k.look[key] = value;
		if ((COLOR_KEYS as readonly string[]).includes(key)) {
			k.theme = presetOf(k.look) !== "custom" && (isPreset(k.theme) || k.theme === "custom") ? k.look.mode : "custom";
		}
		else if (!isPreset(k.theme)) k.theme = "custom";
	}

	/** 시스템·라이트·다크: 그 밝기의 기본색으로(직접 고른 색만 지움) / 저장한 테마: 그 모양 그대로 */
	applyTheme(skin: Skin, id: string) {
		const k = this.settings.skins[skin];
		if (id === "custom") return;
		if (isPreset(id)) {
			k.look.mode = id;
			for (const c of COLOR_KEYS) k.look[c] = "";
			k.theme = id;
			return;
		}
		const t = this.settings.themes.find((x) => x.id === id);
		if (!t?.skins[skin]) return;
		k.look = { ...t.skins[skin]! };
		k.theme = id;
	}

	/** 탭 초기화: 모양·색·글꼴·추가 CSS·틀·시간 형식. 사람 목록·적용할 곳·저장한 테마는 남김 */
	resetSkin(skin: Skin) {
		const k = this.settings.skins[skin];
		k.look = defaultLook(skin);
		k.theme = "system";
		k.template = "";
		k.clock = "12";
	}

	/** 지금 탭 모양을 이름 붙여 저장. 같은 이름의 내 테마가 있으면 그 테마에 이 탭 모양을 넣거나 바꿈 */
	saveTheme(skin: Skin, name: string): Theme {
		const k = this.settings.skins[skin];
		let t = this.settings.themes.find((x) => !x.file && x.name === name);
		if (!t) {
			t = { id: newId(), name, file: "", skins: {} };
			this.settings.themes.push(t);
		}
		t.skins[skin] = { ...k.look };
		k.theme = t.id;
		return t;
	}

	/** 이 탭에서만 테마를 뺌. 어느 탭에도 안 남으면 테마째 지움 */
	deleteTheme(skin: Skin, id: string) {
		const t = this.settings.themes.find((x) => x.id === id);
		if (!t) return;
		delete t.skins[skin];
		if (!Object.keys(t.skins).length) this.settings.themes = this.settings.themes.filter((x) => x !== t);
		for (const { id: s } of SKINS) {
			const k = this.settings.skins[s];
			if (k.theme === id && !t.skins[s]) k.theme = "custom";
		}
	}

	/** 남의 테마 파일 글자를 받아 목록에 넣음. 같은 파일·같은 이름을 다시 가져오면 바꿔 넣음 */
	importThemeText(text: string, fileName: string): Theme | null {
		const t = readThemeFile(text, fileName, SKINS.map((x) => x.id), newId());
		if (!t) return null;
		const old = this.settings.themes.find((x) => x.file === t.file && x.name === t.name);
		if (old) {
			old.skins = t.skins;
			for (const { id } of SKINS) {
				const k = this.settings.skins[id];
				if (k.theme === old.id && !old.skins[id]) k.theme = "custom";
			}
			return old;
		}
		this.settings.themes.push(t);
		return t;
	}

	async importThemeFile(file: TFile): Promise<Theme | null> {
		return this.importThemeText(await this.app.vault.read(file), file.name);
	}

	/** 고른 탭들의 지금 모양을 파일 하나로. 기본 프로필 사진은 파일 안에 그림째 담음 */
	async exportTheme(name: string, skins: Skin[]): Promise<string> {
		const out: Partial<Record<Skin, LookValues>> = {};
		for (const s of skins) {
			const l = { ...this.settings.skins[s].look };
			if (l.avatar && !l.avatar.startsWith("data:")) l.avatar = (await this.dataUrl(l.avatar)) ?? "";
			out[s] = l;
		}
		const safe = name.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "테마";
		if (!this.app.vault.getAbstractFileByPath(THEME_FOLDER)) await this.app.vault.createFolder(THEME_FOLDER);
		let path = normalizePath(`${THEME_FOLDER}/${safe}.json`);
		for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${THEME_FOLDER}/${safe} ${n}.json`);
		await this.app.vault.create(path, themeFileText(name, out));
		return path;
	}

	private async dataUrl(raw: string): Promise<string | null> {
		const file = this.imageFile(raw);
		if (!file) return null;
		const bytes = new Uint8Array(await this.app.vault.readBinary(file));
		let bin = "";
		for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		const ext = file.extension.toLowerCase();
		const mime = ext === "svg" ? "image/svg+xml" : ext === "jpg" ? "image/jpeg" : `image/${ext}`;
		return `data:${mime};base64,${btoa(bin)}`;
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.updateCss();
		await this.loadFonts();
		this.rerender();
	}

	/** 읽기 모드 화면을 다시 그림 (설정이 바뀌었을 때) */
	rerender() {
		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			const v = leaf.view;
			if (v instanceof MarkdownView) v.previewMode?.rerender(true);
		}
	}
}

/** 커서 자리에 넣음. 줄 중간이면 앞에 줄을 바꿈 */
export function insertText(editor: Editor, text: string) {
	const cur = editor.getCursor();
	const before = editor.getLine(cur.line).slice(0, cur.ch);
	editor.replaceSelection((before.trim() ? "\n" : "") + text);
}

// ── 설정 화면 ──────────────────────────────────────────

/** 색 고르기 칸의 처음 값: 지금 라이트·다크의 기본색 (styles.css 값과 같게) */
type ColorKey = "bg" | "mine" | "other" | "memo" | "rule";
export const DEFAULT_COLORS: Record<"light" | "dark", Record<Skin, Partial<Record<ColorKey, string>>>> = {
	light: {
		kakao: { bg: "#bacee0", mine: "#fee500", other: "#ffffff" },
		eta: { bg: "#ffffff" },
		dc: { bg: "#ffffff" },
		twitter: { bg: "#ffffff" },
		memo: { bg: "#f4f1ea", mine: "#ffd84d", other: "#ffffff", memo: "#fff6bf", rule: "#e2d383" },
	},
	dark: {
		kakao: { bg: "#2a2d31", mine: "#fee500", other: "#3b3f45" },
		eta: { bg: "#1c1c1e" },
		dc: { bg: "#1e1f22" },
		twitter: { bg: "#000000" },
		memo: { bg: "#1f1f1f", mine: "#ffd84d", other: "#333335", memo: "#3d3826", rule: "#6b6349" },
	},
};

/** 그 탭이 지금 다크로 보이는지 (시스템이면 옵시디언 화면을 따름) */
export function looksDark(mode: Mode): boolean {
	if (mode === "dark") return true;
	if (mode === "light") return false;
	return typeof document !== "undefined" && !!document.body?.classList?.contains("theme-dark");
}

export function defaultColor(skin: Skin, key: ColorKey, mode: Mode): string {
	return DEFAULT_COLORS[looksDark(mode) ? "dark" : "light"][skin][key] ?? "#ffffff";
}

class MimicSettingTab extends PluginSettingTab {
	private typingFont = false;

	constructor(app: App, private plugin: Mimic) {
		super(app, plugin);
	}

	private save = () => this.plugin.saveSettings();

	display(): void {
		const { containerEl } = this;
		const s = this.plugin.settings;
		const top = containerEl.scrollTop;
		containerEl.empty();
		const bar = containerEl.createDiv({ cls: "mimic-tabs" });
		for (const { id, label } of [{ id: "all" as const, label: "전체" }, ...SKINS]) {
			const b = bar.createEl("button", { cls: "mimic-tab", text: label });
			if (id === s.tab) b.addClass("is-active");
			b.onclick = async () => {
				if (s.tab === id) return;
				s.tab = id;
				this.typingFont = false;
				await this.plugin.saveData(s);
				this.display();
				containerEl.scrollTop = 0;
			};
		}
		const body = containerEl.createDiv();
		if (s.tab === "all") this.allTab(body);
		else this.skinTab(body, s.tab);
		containerEl.scrollTop = top;
	}

	/** 겉모양 하나 바꾸고 저장 (테마 칸이 바뀌면 다시 그림) */
	private async set<K extends keyof LookValues>(skins: Skin[], key: K, value: LookValues[K], redraw = false) {
		const before = skins.map((x) => this.plugin.settings.skins[x].theme).join();
		for (const x of skins) this.plugin.setLook(x, key, value);
		await this.save();
		if (redraw || before !== skins.map((x) => this.plugin.settings.skins[x].theme).join()) this.display();
	}

	/** 테마 칸: 시스템·라이트·다크·저장한 테마·사용자 설정 */
	private themeSetting(el: HTMLElement, skins: Skin[]) {
		const pl = this.plugin;
		const values = skins.map((x) => pl.settings.skins[x].theme);
		const same = values.every((v) => v === values[0]);
		const themes = skins.length === 1 ? pl.themesFor(skins[0]) : pl.settings.themes.filter((t) => skins.some((x) => t.skins[x]));
		const row = new Setting(el).setName("테마").addDropdown((d) => {
			for (const p of PRESETS) d.addOption(p.id, p.label);
			for (const t of themes) d.addOption(t.id, themeLabel(t));
			d.addOption("custom", "사용자 설정");
			if (!same) d.addOption("@mixed", "탭마다 다름");
			d.setValue(same ? values[0] : "@mixed").onChange(async (v) => {
				if (v === "@mixed") return;
				for (const x of skins) pl.applyTheme(x, v);
				this.typingFont = false;
				await this.save();
				this.display();
			});
		});
		if (skins.length === 1) {
			const skin = skins[0];
			const k = pl.settings.skins[skin];
			row.addExtraButton((b) => b.setIcon("save").setTooltip("테마 저장").onClick(() => {
				const cur = pl.settings.themes.find((t) => t.id === k.theme && !t.file);
				new NameModal(this.app, "테마 저장", cur?.name ?? "", async (name) => {
					pl.saveTheme(skin, name);
					await this.save();
					this.display();
				}).open();
			}));
			const t = pl.settings.themes.find((x) => x.id === k.theme);
			if (t) {
				row.addExtraButton((b) => b.setIcon("trash").setTooltip("이 탭에서 테마 삭제").onClick(async () => {
					pl.deleteTheme(skin, t.id);
					await this.save();
					this.display();
				}));
			}
		}
		const buttons = new Setting(el)
			.setDesc(`가져오기는 볼트 안 .json 테마 파일을 고릅니다. 내보내기는 ${THEME_FOLDER} 폴더에 저장합니다.`)
			.addButton((b) => b.setButtonText("가져오기").onClick(() => new ImportModal(this.app, pl, () => this.display()).open()))
			.addButton((b) => b.setButtonText("내보내기").onClick(() => new ExportModal(this.app, pl, skins.length === 1 ? skins[0] : null).open()));
		if (skins.length > 1) {
			buttons.addButton((b) => b.setButtonText("초기화").setWarning().onClick(() => new ResetModal(this.app, pl, async () => {
				this.typingFont = false;
				await this.save();
				this.display();
			}).open()));
		}
	}

	private allTab(el: HTMLElement) {
		const pl = this.plugin;
		const all = SKINS.map((x) => x.id);
		el.createEl("p", { cls: "setting-item-description", text: "여기서 바꾸면 다섯 탭이 모두 같은 값으로 바뀝니다. 그 뒤에 탭마다 따로 바꿀 수 있습니다." });
		this.themeSetting(el, all);

		new Setting(el).setName("모양").setHeading();
		this.fontSetting(el, all);
		const tr = all.map((x) => pl.settings.skins[x].look.transparent);
		new Setting(el)
			.setName("배경 없음")
			.addDropdown((d) => {
				d.addOption("off", "끔").addOption("on", "켬");
				if (!tr.every((v) => v === tr[0])) d.addOption("@mixed", "탭마다 다름");
				d.setValue(tr.every((v) => v === tr[0]) ? (tr[0] ? "on" : "off") : "@mixed").onChange(async (v) => {
					if (v === "@mixed") return;
					await this.set(all, "transparent", v === "on", true);
				});
			});
		new Setting(el).setName("고마운 분들").setDesc(THANKS).setHeading();
	}

	private skinTab(el: HTMLElement, skin: Skin) {
		const pl = this.plugin;
		const k = pl.settings.skins[skin];
		const l = k.look;
		const one = [skin];

		this.themeSetting(el, one);

		if (skin === "memo") {
			new Setting(el)
				.setName("적용할 곳")
				.setDesc(scopeSummary(pl.settings.memoScope))
				.addButton((b) => b.setButtonText("고르기").onClick(() => new ScopeModal(this.app, pl, () => this.display()).open()));
		}

		// ── 모양
		new Setting(el).setName("모양").setHeading();
		this.fontSetting(el, one);
		this.color(el, skin, "배경색", "bg");
		new Setting(el)
			.setName("배경 없음")
			.addToggle((t) => t.setValue(l.transparent).onChange((v) => this.set(one, "transparent", v)));

		if (skin === "kakao") {
			new Setting(el)
				.setName("말풍선 모양")
				.addDropdown((d) => d.addOption("fill", "채움").addOption("outline", "테두리만").setValue(l.bubble).onChange((v) => this.set(one, "bubble", v)));
			this.color(el, skin, "내 말풍선 색", "mine");
			this.color(el, skin, "상대 말풍선 색", "other");
		}
		if (skin === "memo") {
			new Setting(el)
				.setName("말풍선 모양")
				.setDesc("메모장 상자도 같은 모양을 따릅니다.")
				.addDropdown((d) => d
					.addOption("round", "기본")
					.addOption("outline", "테두리")
					.addOption("folded", "접힌 네모")
					.setValue(l.bubble)
					.onChange((v) => this.set(one, "bubble", v)));
			this.color(el, skin, "내 말풍선 색", "mine");
			this.color(el, skin, "상대 말풍선 기본색", "other");
			this.color(el, skin, "메모장 색", "memo");
			this.color(el, skin, "메모장 줄 색", "rule");
			new Setting(el)
				.setName("상대 프로필·이름 보이기")
				.addToggle((t) => t.setValue(l.showOthers).onChange((v) => this.set(one, "showOthers", v)));
		}
		if (skin !== "dc") {
			const st = new Setting(el).setName("기본 프로필 사진");
			const status = () => (!l.avatar ? "사람 모양" : l.avatar.startsWith("data:") ? "테마에 담긴 그림" : pl.imageFile(l.avatar) ? "직접 선택" : "파일을 찾을 수 없음");
			st.setDesc(status());
			st.addText((t) => t.setPlaceholder("사진/기본.png").setValue(l.avatar.startsWith("data:") ? "" : l.avatar).onChange(async (v) => {
				await this.set(one, "avatar", v.trim());
				st.setDesc(status());
			}));
			st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("되돌리기").onClick(() => this.set(one, "avatar", "", true)));
		}
		const css = new Setting(el).setName("추가 CSS").setClass("mimic-template");
		const cssState = () => (pl.updateCss().includes(skin) ? "괄호가 맞지 않아 적용하지 않았습니다." : "이 탭 짤 안에만 적용됩니다.");
		css.setDesc(cssState());
		css.addTextArea((t) => {
			t.setPlaceholder(".mimic-person { color: pink; }").setValue(l.css).onChange(async (v) => {
				await this.set(one, "css", v);
				css.setDesc(cssState());
			});
		});

		// ── 틀
		new Setting(el).setName("틀").setHeading();
		if (skin === "kakao" || skin === "memo") {
			new Setting(el)
				.setName("시간 형식")
				.addDropdown((d) => d
					.addOption("12", "12시간 (오후 3:12)")
					.addOption("24", "24시간 (15:12)")
					.setValue(k.clock)
					.onChange(async (v) => { k.clock = v as Clock; await this.save(); }));
		}
		const tpl = new Setting(el)
			.setName("내 틀")
			.setDesc("{날짜}, {시간}은 넣는 순간의 날짜와 시간으로 바뀝니다.")
			.setClass("mimic-template");
		tpl.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("되돌리기").onClick(async () => {
			k.template = "";
			await this.save();
			this.display();
		}));
		tpl.addTextArea((t) => {
			t.setValue(k.template.trim() ? k.template : TEMPLATES[skin]).onChange(async (v) => {
				k.template = v.replace(/\s+$/, "") === TEMPLATES[skin] ? "" : v;
				await this.save();
			});
		});

		// ── 사람
		if (skin === "kakao" || skin === "twitter" || skin === "memo") {
			new Setting(el)
				.setName(skin === "memo" ? "사람" : "프로필 사진")
				.setDesc(skin === "twitter"
					? "아이디(또는 이름)와 볼트 안 이미지 파일을 짝지어 둡니다."
					: skin === "memo" ? "이름마다 말풍선 색과 프로필 사진을 정합니다." : "이름과 볼트 안 이미지 파일을 짝지어 둡니다.")
				.setHeading();
			k.people.forEach((p, i) => {
				const row = new Setting(el);
				const status = () => (!p.image.trim() ? "" : pl.imageFile(p.image) ? "" : "사진 파일을 찾을 수 없음");
				row.setDesc(status());
				row.addText((t) => t.setPlaceholder(skin === "twitter" ? "@아이디" : "이름").setValue(p.name).onChange(async (v) => { p.name = v; await this.save(); }));
				if (skin === "memo") {
					row.addColorPicker((c) => c.setValue(p.color || defaultColor("memo", "other", k.look.mode)).onChange(async (v) => { p.color = v; await this.save(); }));
				}
				row.addText((t) => t.setPlaceholder("사진/민지.png").setValue(p.image).onChange(async (v) => { p.image = v; row.setDesc(status()); await this.save(); }));
				row.addExtraButton((b) => b.setIcon("trash").setTooltip("삭제").onClick(async () => {
					k.people.splice(i, 1);
					await this.save();
					this.display();
				}));
			});
			new Setting(el).addButton((b) => b.setButtonText("추가").setCta().onClick(async () => {
				k.people.push({ name: "", image: "", color: "" });
				await this.save();
				this.display();
			}));
		}

	}

	private fontSetting(el: HTMLElement, skins: Skin[]) {
		const pl = this.plugin;
		const values = skins.map((x) => pl.settings.skins[x].look.font);
		const same = values.every((v) => v === values[0]);
		const cur = same ? values[0] : "@mixed";
		const files = pl.fontFiles();
		const known = new Set(["", "@mimic", ...files.map((f) => "file:" + f.path), ...pl.installedFonts.map((n) => "name:" + n)]);
		const st = new Setting(el)
			.setName("글꼴")
			.setDesc(`볼트의 ${FONT_FOLDER} 폴더에 넣은 글꼴 파일도 목록에 나옵니다.`)
			.addDropdown((d) => {
				d.addOption("", "시스템");
				d.addOption("@mimic", "미믹 고딕");
				for (const f of files) d.addOption("file:" + f.path, f.basename);
				for (const n of pl.installedFonts) d.addOption("name:" + n, n);
				for (const v of new Set(values)) if (!known.has(v)) d.addOption(v, v.replace(/^(name|file):/, ""));
				if (!same) d.addOption("@mixed", "탭마다 다름");
				d.addOption("@type", "직접 입력");
				d.setValue(this.typingFont ? "@type" : cur).onChange(async (v) => {
					if (v === "@mixed") return;
					if (v === "@type") {
						this.typingFont = true;
						this.display();
						return;
					}
					this.typingFont = false;
					await this.set(skins, "font", v, true);
				});
			});
		if ("queryLocalFonts" in window) {
			st.addExtraButton((b) => b.setIcon("download").setTooltip("설치된 글꼴 불러오기").onClick(async () => {
				if (await pl.loadInstalledFonts()) this.display();
				else new Notice("설치된 글꼴 목록을 불러오지 못했습니다.");
			}));
		}
		if (this.typingFont) {
			new Setting(el)
				.setName("글꼴 이름")
				.addText((t) => t.setPlaceholder("예: Nanum Gothic").setValue(same && cur.startsWith("name:") ? cur.slice(5) : "").onChange(async (v) => {
					for (const x of skins) pl.setLook(x, "font", v.trim() ? "name:" + v.trim() : "");
					await this.save();
				}));
		}
	}

	/** 색 고르기 + 되돌리기 */
	private color(el: HTMLElement, skin: Skin, name: string, key: ColorKey) {
		const l = this.plugin.settings.skins[skin].look;
		const fallback = defaultColor(skin, key, l.mode);
		const st = new Setting(el).setName(name).setDesc(l[key] ? "직접 선택" : "기본");
		st.addColorPicker((c) => c.setValue(l[key] || fallback).onChange(async (v) => {
			st.setDesc("직접 선택");
			await this.set([skin], key, v);
		}));
		st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("되돌리기").onClick(() => this.set([skin], key, "", true)));
	}
}

// ── 작은 창들 ──────────────────────────────────────────

class NameModal extends Modal {
	constructor(app: App, private title: string, private value: string, private done: (name: string) => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText(this.title);
		let v = this.value;
		new Setting(this.contentEl).setName("이름").addText((t) => {
			t.setValue(v).onChange((x) => (v = x));
			t.inputEl.focus();
		});
		new Setting(this.contentEl).addButton((b) => b.setButtonText("저장").setCta().onClick(() => {
			if (!v.trim()) return;
			this.close();
			this.done(v.trim());
		}));
	}

	onClose() {
		this.contentEl.empty();
	}
}

/** 초기화할 탭을 체크박스로 고르고 확인 */
class ResetModal extends Modal {
	constructor(app: App, private plugin: Mimic, private after: () => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("초기화");
		const { contentEl } = this;
		contentEl.createEl("p", {
			cls: "setting-item-description",
			text: "고른 탭의 모양, 색, 글꼴, 추가 CSS, 틀, 시간 형식을 처음 상태로 되돌립니다. 프로필 사진·사람 목록, 적용할 곳, 저장한 테마는 남습니다.",
		});
		const pick = new Set<Skin>();
		const list = contentEl.createDiv({ cls: "mimic-checks" });
		let go: any;
		for (const { id, label } of SKINS) {
			const row = list.createEl("label", { cls: "mimic-check" });
			const cb = row.createEl("input", { type: "checkbox" }) as HTMLInputElement;
			row.createSpan({ text: label });
			cb.onchange = () => {
				if (cb.checked) pick.add(id);
				else pick.delete(id);
				go?.setDisabled(pick.size === 0);
			};
		}
		new Setting(contentEl)
			.addButton((b) => b.setButtonText("취소").onClick(() => this.close()))
			.addButton((b) => {
				go = b;
				b.setButtonText("초기화").setWarning().setDisabled(true).onClick(() => {
					if (!pick.size) return;
					for (const x of pick) this.plugin.resetSkin(x);
					this.close();
					this.after();
				});
			});
	}

	onClose() {
		this.contentEl.empty();
	}
}

/** 사과의 메모장으로 볼 폴더·노트를 트리에서 체크박스로 고름 */
class ScopeModal extends Modal {
	private open_ = new Set<string>();
	private query = "";
	private listEl!: HTMLElement;

	constructor(app: App, private plugin: Mimic, private after: () => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("적용할 곳");
		this.modalEl.addClass("mimic-scope-modal");
		const search = this.contentEl.createEl("input", { type: "search", cls: "mimic-scope-search", attr: { placeholder: "폴더·노트 이름 찾기" } }) as HTMLInputElement;
		search.addEventListener("input", () => {
			this.query = search.value.trim().toLowerCase();
			this.render();
		});
		this.listEl = this.contentEl.createDiv({ cls: "mimic-scope-list" });
		// 이미 고른 것의 위쪽 폴더는 펼쳐 둠
		for (const p of this.plugin.settings.memoScope) {
			const parts = p.replace(/\/$/, "").split("/");
			for (let i = 1; i < parts.length; i++) this.open_.add(parts.slice(0, i).join("/"));
		}
		this.render();
	}

	private kids(f: TFolder): TAbstractFile[] {
		return f.children
			.filter((c) => !c.name.startsWith(".") && (c instanceof TFolder || (c instanceof TFile && c.extension === "md")))
			.sort((a, b) => Number(b instanceof TFolder) - Number(a instanceof TFolder) || a.name.localeCompare(b.name, "ko", { numeric: true }));
	}

	private chosen(path: string) {
		return this.plugin.settings.memoScope.some((x) => x.replace(/\/$/, "") === path);
	}

	private async set(path: string, on: boolean) {
		const s = this.plugin.settings;
		s.memoScope = toggleScope(s.memoScope, path, on);
		await this.plugin.saveSettings();
		this.render();
	}

	private render() {
		this.listEl.empty();
		if (this.query) {
			const hits = this.app.vault.getAllLoadedFiles()
				.filter((f) => f.path !== "/" && !f.path.split("/").some((x) => x.startsWith(".")))
				.filter((f) => f instanceof TFolder || (f instanceof TFile && f.extension === "md"))
				.filter((f) => f.name.toLowerCase().includes(this.query))
				.sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
			if (!hits.length) this.listEl.createDiv({ cls: "mimic-scope-empty", text: "찾는 폴더·노트가 없습니다." });
			for (const f of hits) this.row(f, 0, true);
			return;
		}
		const top = this.kids(this.app.vault.getRoot());
		if (!top.length) this.listEl.createDiv({ cls: "mimic-scope-empty", text: "볼트가 비어 있습니다." });
		for (const f of top) this.branch(f, 0);
	}

	private branch(f: TAbstractFile, depth: number) {
		this.row(f, depth, false);
		if (f instanceof TFolder && this.open_.has(f.path)) for (const c of this.kids(f)) this.branch(c, depth + 1);
	}

	private row(f: TAbstractFile, depth: number, flat: boolean) {
		const row = this.listEl.createDiv({ cls: "mimic-scope-row" });
		row.style.paddingLeft = `${depth * 18 + 4}px`;
		const arrow = row.createSpan({ cls: "mimic-scope-arrow" });
		if (f instanceof TFolder && !flat && this.kids(f).length) {
			const open = this.open_.has(f.path);
			arrow.setText(open ? "▾" : "▸");
			arrow.onclick = () => {
				if (open) this.open_.delete(f.path);
				else this.open_.add(f.path);
				this.render();
			};
		}
		const label = row.createEl("label", { cls: "mimic-check" });
		const cb = label.createEl("input", { type: "checkbox" }) as HTMLInputElement;
		// 위쪽 폴더를 골랐으면 안쪽은 따라 켜짐 (따로 끌 수는 없음)
		const parts = f.path.split("/");
		const byParent = parts.slice(0, -1).some((_, i) => this.chosen(parts.slice(0, i + 1).join("/")));
		cb.checked = byParent || this.chosen(f.path);
		cb.disabled = byParent;
		cb.onchange = () => this.set(f.path, cb.checked);
		label.createSpan({ text: (f instanceof TFolder ? "📁 " : "") + (flat ? f.path : f.name.replace(/\.md$/, "")) });
	}

	onClose() {
		this.contentEl.empty();
		this.after();
	}
}

class ExportModal extends Modal {
	constructor(app: App, private plugin: Mimic, private skin: Skin | null) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("테마 내보내기");
		const pick = new Set<Skin>(this.skin ? [this.skin] : SKINS.map((x) => x.id));
		let name = "";
		new Setting(this.contentEl).setName("이름").addText((t) => t.onChange((x) => (name = x)));
		this.contentEl.createEl("p", { cls: "setting-item-description", text: "담을 탭을 고릅니다. 각 탭의 지금 모양이 들어갑니다." });
		for (const { id, label } of SKINS) {
			new Setting(this.contentEl).setName(label).addToggle((t) => t.setValue(pick.has(id)).onChange((v) => (v ? pick.add(id) : pick.delete(id))));
		}
		new Setting(this.contentEl).addButton((b) => b.setButtonText("내보내기").setCta().onClick(async () => {
			if (!name.trim() || !pick.size) {
				new Notice("이름과 담을 탭을 골라 주십시오.");
				return;
			}
			const path = await this.plugin.exportTheme(name.trim(), SKINS.map((x) => x.id).filter((x) => pick.has(x)));
			this.close();
			new Notice(`테마를 저장했습니다: ${path}`);
		}));
	}

	onClose() {
		this.contentEl.empty();
	}
}

class ImportModal extends Modal {
	constructor(app: App, private plugin: Mimic, private after: () => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("테마 가져오기");
		const files = this.app.vault.getFiles()
			.filter((f) => f.extension.toLowerCase() === "json")
			.sort((a, b) => Number(b.path.startsWith(THEME_FOLDER + "/")) - Number(a.path.startsWith(THEME_FOLDER + "/")) || a.path.localeCompare(b.path));
		if (!files.length) {
			this.contentEl.createEl("p", { text: "볼트에 .json 파일이 없습니다. 받은 테마 파일을 볼트 안에 넣어 주십시오." });
			return;
		}
		for (const f of files) {
			new Setting(this.contentEl).setName(f.name).setDesc(f.parent?.path && f.parent.path !== "/" ? f.parent.path : "").addButton((b) => b.setButtonText("가져오기").onClick(async () => {
				const t = await this.plugin.importThemeFile(f);
				if (!t) {
					new Notice("미믹 테마 파일이 아닙니다.");
					return;
				}
				await this.plugin.saveSettings();
				this.close();
				this.after();
				const where = SKINS.filter(({ id }) => t.skins[id]).map(({ label }) => label).join(", ");
				new Notice(`테마를 가져왔습니다: ${t.name} (${where})`);
			}));
		}
	}

	onClose() {
		this.contentEl.empty();
	}
}

Mimic.SettingTabForTest = MimicSettingTab;
