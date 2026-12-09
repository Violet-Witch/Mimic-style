import {
	App, Editor, MarkdownPostProcessorContext, MarkdownView, Modal, Notice, Platform, Plugin, PluginSettingTab, Setting, TAbstractFile, TFile, TFolder, TextComponent, addIcon, normalizePath,
} from "obsidian";
import * as obsidian from "obsidian";
import { BLOCK_SKINS, Clock, MemoItem, SKINS, Skin, TEMPLATES, Who, blockName, findBlockLine, parseMemo, templateInsert } from "./parse";
import { GUIDE_NAME, guideText } from "./guide";
import { TemplateMode, themeTemplate, themeTemplateName } from "./theme-template";
import { DEFAULT_GROUP, PEOPLE_FOLDER, PeopleStore, isPeoplePath } from "./people";
import { Look, renderBlock, renderMemoSection } from "./render";
import {
	BUNDLE_PARTS, Bundle, BundlePart, FONT_EXT, IMAGE_EXT, LookValues, Mode, Person, SnippetFont, Theme, bundleParts, bundleText, cleanLook, cleanPeople,
	SCALES, WIDTHS, decodeDataUrl, decodeFontUrl, defaultLook, emptyBundle, fileFamily, fontCss, fontDataUrl, readBundle, readThemeFile, safeName, scopeCss, snippetFonts,
	themeLabel,
} from "./themes";

export type { Person } from "./themes";

interface SkinSettings {
	look: LookValues;
	theme: string; // "system"·"light"·"dark" 기본색 · "custom" 사용자 설정 · 테마 파일 경로 (2.7까지는 설정 속 테마 id)
	template: string; // 비면 기본 틀
	clock: Clock;
	/** 내가 직접 고른 기본 프로필 사진. 사진 없는 테마를 고르면 이걸 쓰고, 테마에서 시스템·라이트·다크로 돌아올 때도 이걸로 */
	ownAvatar: string;
}

export interface Settings {
	tab: Skin | "all";
	skins: Record<Skin, SkinSettings>;
	/** 2.7까지 설정 안에 있던 테마. 볼트가 열리면 테마 폴더의 파일로 옮기고 비움 */
	legacyThemes: Theme[];
	memoScope: string[]; // 사과의 메모장으로 볼 폴더·파일
	imageFolder: string; // 사진 폴더: 정해 두면 파일 이름만 써도 여기서 먼저 찾음 (비면 볼트 전체)
	hideThemeFolder: boolean; // 파일 탐색기에서 테마 폴더 숨기기 (폴더·파일은 그대로라 동기화·가져오기는 됨)
	hideFontFolder: boolean; // 파일 탐색기에서 글꼴 폴더 숨기기
	hidePeopleFolder: boolean; // 파일 탐색기에서 사람 폴더 숨기기 (파일은 그대로라 동기화됨)
	hideImageFolder: boolean; // 파일 탐색기에서 mimic-images 폴더 숨기기 (직접 정한 사진 폴더는 안 건드림)
	themePeople: boolean; // 테마를 고를 때 그 테마에 담긴 사람도 사람 목록에 더하기
	/** 1.7.0까지 설정 안에 있던 사람 목록. 켤 때 사람 폴더의 '기본' 그룹으로 옮기고 비움 */
	legacyPeople: Partial<Record<Skin, Person[]>>;
}

export const THEME_FOLDER = "mimic-themes";
/** 내보낸 파일을 두는 곳 (테마 폴더 바로 안이 아니라서 테마 목록에는 안 나옴) */
export const EXPORT_FOLDER = `${THEME_FOLDER}/내보내기`;
/** 테마 파일인지: 테마 폴더 바로 안의 .json */
export const isThemePath = (p: string) => p.startsWith(THEME_FOLDER + "/") && !p.slice(THEME_FOLDER.length + 1).includes("/") && /\.json$/i.test(p);
/** 사진 폴더를 안 정했을 때 가져온 사진을 넣는 곳 */
export const IMAGE_FALLBACK_FOLDER = "mimic-images";

// 리본 아이콘: 사과 꼭지 달린 닫힌 상자, 네모 눈, 닫힌 선에 이빨 두 개 (24칸 그림을 100칸으로 키움)
export const ICON_ID = "mimic-box";
export const ICON_SVG = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13V8.5A3 3 0 0 1 6 5.5h12a3 3 0 0 1 3 3V13"/><path d="M3 13h18v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M6.9 13l1.3 2.2 1.3-2.2M14.5 13l1.3 2.2 1.3-2.2"/><rect x="8" y="9.3" width="1.8" height="1.8" fill="currentColor" stroke="none"/><rect x="14.2" y="9.3" width="1.8" height="1.8" fill="currentColor" stroke="none"/><path d="M12 5.5c0-1.3.4-2.4 1.3-3.3"/></g>`;

/** 설정 화면 맨 아래 고마운 분들 */
export const THANKS = "슈크림 / 슈쥬 / 내 3번 자아 / 보라괴물";
export const FONT_FOLDER = "fonts";

const skinDefaults = (skin: Skin): SkinSettings => ({ look: defaultLook(skin), theme: "system", template: "", clock: "12", ownAvatar: "" });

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
	return { tab: "kakao", skins, legacyThemes: [], memoScope: [], imageFolder: "", hideThemeFolder: true, hideFontFolder: true, hidePeopleFolder: true, hideImageFolder: true, themePeople: true, legacyPeople: {} };
}

const people = cleanPeople;

/** 저장된 설정 읽기. 1.0.0·1.1.0 모양도 옮김 */
export function loadSettings(saved: any): Settings {
	const s = defaults();
	if (!saved || typeof saved !== "object") return s;
	if (saved.tab === "all" || SKINS.some(({ id }) => id === saved.tab)) s.tab = saved.tab;
	if (Array.isArray(saved.memoScope)) s.memoScope = saved.memoScope.filter((x: any) => typeof x === "string");
	if (typeof saved.imageFolder === "string") s.imageFolder = saved.imageFolder;
	if (typeof saved.hideThemeFolder === "boolean") s.hideThemeFolder = saved.hideThemeFolder;
	if (typeof saved.hideFontFolder === "boolean") s.hideFontFolder = saved.hideFontFolder;
	if (typeof saved.hidePeopleFolder === "boolean") s.hidePeopleFolder = saved.hidePeopleFolder;
	if (typeof saved.hideImageFolder === "boolean") s.hideImageFolder = saved.hideImageFolder;
	if (typeof saved.themePeople === "boolean") s.themePeople = saved.themePeople;
	const keepOld = (id: Skin, list: Person[]) => { if (list.length) s.legacyPeople[id] = list; };
	for (const { id } of SKINS) keepOld(id, people(saved.legacyPeople?.[id], id));
	const oldThemes = Array.isArray(saved.legacyThemes) ? saved.legacyThemes : saved.themes;
	if (Array.isArray(oldThemes)) {
		for (const t of oldThemes) {
			if (!t || typeof t.id !== "string" || typeof t.name !== "string") continue;
			const skins: Theme["skins"] = {};
			const ppl: NonNullable<Theme["people"]> = {};
			for (const { id } of SKINS) {
				if (t.skins?.[id]) skins[id] = cleanLook(id, t.skins[id]);
				const list = people(t.people?.[id], id);
				if (list.length) ppl[id] = list;
			}
			const theme: Theme = { id: t.id, name: t.name, file: typeof t.file === "string" ? t.file : "", skins };
			if (Object.keys(ppl).length) theme.people = ppl;
			s.legacyThemes.push(theme);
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
			else if (!isPreset(k.theme) && k.theme !== "custom" && !isThemePath(k.theme) && !s.legacyThemes.some((t) => t.id === k.theme && t.skins[id])) k.theme = "custom";
			k.template = typeof old.template === "string" ? old.template : "";
			// 2.9까지는 따로 안 적었으니, 테마를 안 쓰는 탭이면 지금 사진을 내 사진으로
			k.ownAvatar = typeof old.ownAvatar === "string" ? old.ownAvatar : isPreset(k.theme) || k.theme === "custom" ? k.look.avatar : "";
			k.clock = old.clock === "24" ? "24" : "12";
			keepOld(id, people(old.people));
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
		if (id === "kakao" || id === "twitter") keepOld(id, people(old.profiles ?? saved.profiles, id));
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

/** 파일 탐색기에서 그 폴더 줄(과 안쪽)만 가리는 CSS. 폴더는 볼트에 그대로 있음 */
export function explorerHideCss(folder: string): string {
	const p = folder.replace(/["\\\n]/g, "");
	return `.nav-folder:has(> .nav-folder-title[data-path="${p}"]) { display: none; }\n.nav-folder-title[data-path="${p}"] { display: none; }`;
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
	/** 사람 그룹 (볼트의 사람 폴더 파일들) */
	people!: PeopleStore;
	/** 테마 폴더의 테마 파일들 (볼트에서 읽음) */
	themes: Theme[] = [];
	private themesReady = false;
	/** 내가 테마 폴더에 쓴 글. 바뀌었다는 알림이 이것과 같으면 다시 읽지 않음 */
	private themeWrites = new Map<string, string>();
	private settingTab: MimicSettingTab | null = null;
	installedFonts: string[] = []; // 컴퓨터에 설치된 글꼴 (불러왔을 때만)
	snippetFontList: SnippetFont[] = []; // 스니펫 CSS의 @font-face (설정 화면을 열 때 읽음)
	private styleEl: HTMLStyleElement | null = null;
	private loadedFonts = new Set<string>();
	private memoCache: { text: string; items: MemoItem[] } | null = null;

	async onload() {
		this.settings = loadSettings((await this.loadData()) ?? (await this.oldData()));
		this.people = new PeopleStore(this.peopleIO());
		this.settingTab = new MimicSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
		addIcon(ICON_ID, ICON_SVG);
		this.addRibbonIcon(ICON_ID, "미믹", () => this.openSettings());
		if (typeof document !== "undefined" && document.head) {
			this.styleEl = document.createElement("style");
			this.styleEl.id = "mimic-user-css";
			document.head.appendChild(this.styleEl);
		}
		this.updateCss();
		void this.loadFonts();

		for (const { id, label } of BLOCK_SKINS) {
			this.registerMarkdownCodeBlockProcessor(blockName(id), (source, el, ctx) => {
				const block = renderBlock(id, source, { avatar: (key) => this.avatarUrl(id, key, ctx.sourcePath), who: (w) => this.fillWho(w) }, this.look(id));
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

		// 사람 그룹: 볼트가 다 읽힌 뒤 불러오고, 다른 기기에서 바뀌어 들어오면 다시 읽음
		// 테마도 볼트가 다 읽힌 뒤 테마 폴더에서 읽고, 2.7까지 설정 안에 있던 테마는 파일로 옮김
		const ws: any = this.app.workspace;
		const ready = async () => {
			await this.loadPeople();
			try {
				await this.loadThemes();
				await this.migrateThemes();
			} catch (e) {
				console.error("[미믹] 테마 폴더를 못 읽음", e);
			}
			this.themesReady = true;
			this.settingTab?.refreshIfOpen();
		};
		if (ws.onLayoutReady) ws.onLayoutReady(() => void ready());
		else await ready();
		const vault: any = this.app.vault;
		if (vault.on) {
			const watch = (f: TAbstractFile, old?: string) => {
				const path = (f as any).path as string;
				if (isPeoplePath(path) || (old && isPeoplePath(old))) void this.peopleFileChanged(f, old);
				if (isThemePath(path) || (old && isThemePath(old))) void this.themeFileChanged(f, old);
			};
			for (const ev of ["create", "modify", "delete"]) this.registerEvent(vault.on(ev, (f: TAbstractFile) => watch(f)));
			this.registerEvent(vault.on("rename", (f: TAbstractFile, old: string) => watch(f, old)));
		}

		// 사과의 메모장: 고른 폴더·파일의 노트를 읽기 모드에서 조각마다 바꿔 그림
		this.registerMarkdownPostProcessor((el, ctx) => this.memoSection(el, ctx));
		this.addCommand({
			id: "insert-memo",
			name: "사과의 메모장 틀 넣기",
			editorCallback: (editor: Editor) => insertText(editor, this.template("memo")),
		});
		this.addCommand({
			id: "make-guide",
			name: "사용법 노트 만들기",
			callback: () => void this.makeGuide(),
		});
		this.addCommand({
			id: "make-theme-template",
			name: "테마 파일 틀 만들기",
			callback: () => void this.makeThemeTemplate(),
		});
	}

	/**
	 * 칸마다 주석을 단 테마 파일 틀을 라이트·다크 두 파일로 테마 폴더에 만듦.
	 * 둘 중 하나라도 이름이 겹치면 두 파일에 같은 번호를 붙임 (짝이 맞게)
	 */
	async makeThemeTemplate(): Promise<string[]> {
		await this.ensureFolder(THEME_FOLDER);
		const modes: TemplateMode[] = ["light", "dark"];
		const at = (mode: TemplateMode, n: number) => normalizePath(`${THEME_FOLDER}/${themeTemplateName(mode)}${n > 1 ? ` ${n}` : ""}.json`);
		let n = 1;
		while (modes.some((m) => this.app.vault.getAbstractFileByPath(at(m, n)))) n++;
		const paths: string[] = [];
		for (const m of modes) {
			await this.app.vault.create(at(m, n), themeTemplate(m));
			paths.push(at(m, n));
		}
		new Notice(`테마 파일 틀을 만들었습니다: ${paths.join(", ")}
테마 목록에 바로 나옵니다. 다른 편집기로 고쳐 저장하면 그 테마도 바뀝니다.`, 10000);
		if (this.themesReady) {
			await this.syncThemes({ changed: paths });
			this.settingTab?.refreshIfOpen();
		}
		return paths;
	}

	/** 예시가 든 사용법 노트를 볼트 맨 위에 만들고 엶 (같은 이름이 있으면 번호) */
	async makeGuide(): Promise<string> {
		let path = `${GUIDE_NAME}.md`;
		for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = `${GUIDE_NAME} ${n}.md`;
		await this.app.vault.create(path, guideText());
		const file = this.app.vault.getAbstractFileByPath(path);
		const leaf: any = (this.app.workspace as any).getLeaf?.(true);
		if (leaf && file instanceof TFile) await leaf.openFile(file, { state: { mode: "preview" } });
		(this.app as any).setting?.close?.();
		return path;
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

	// ── 사람 그룹 ───────────────────────────────────────

	private peopleIO() {
		const vault: any = this.app.vault;
		const file = (path: string) => {
			const f = vault.getAbstractFileByPath(normalizePath(path));
			return f instanceof TFile ? f : null;
		};
		return {
			list: async () => {
				const out: { path: string; text: string }[] = [];
				for (const f of vault.getFiles() as TFile[]) if (isPeoplePath(f.path)) out.push({ path: f.path, text: await vault.read(f) });
				return out;
			},
			write: async (path: string, text: string) => {
				const f = file(path);
				if (f) await vault.modify(f, text);
				else {
					await this.ensureFolder(PEOPLE_FOLDER);
					await vault.create(normalizePath(path), text);
				}
			},
			rename: async (from: string, to: string) => {
				const f = file(from);
				if (!f) return;
				const fm: any = (this.app as any).fileManager;
				if (fm?.renameFile) await fm.renameFile(f, normalizePath(to));
				else await vault.rename(f, normalizePath(to));
			},
			remove: async (path: string) => {
				const f = file(path);
				if (!f) return;
				const fm: any = (this.app as any).fileManager;
				if (fm?.trashFile) await fm.trashFile(f);
				else await vault.trash(f, true);
			},
			exists: (path: string) => !!vault.getAbstractFileByPath(normalizePath(path)),
		};
	}

	/** 사람 그룹 읽기. 옛 설정 속 사람이 남아 있으면 '기본' 그룹으로 옮김 */
	async loadPeople() {
		try {
			await this.people.load();
			const old = this.settings.legacyPeople;
			const skins = (Object.keys(old) as Skin[]).filter((x) => old[x]?.length);
			if (!skins.length) return;
			for (const x of skins) await this.people.merge(x, old[x]!, DEFAULT_GROUP);
			this.settings.legacyPeople = {};
			await this.saveData(this.settings);
		} catch (e) {
			console.error("[미믹] 사람 폴더를 못 읽음", e);
		} finally {
			this.rerender();
		}
	}

	/** 사람 파일이 바뀌었다는 알림 (내가 쓴 것이면 무시) */
	async peopleFileChanged(f: TAbstractFile, old?: string) {
		const path = (f as any).path as string;
		const gone = !this.app.vault.getAbstractFileByPath(path);
		const text = !gone && f instanceof TFile ? await this.app.vault.read(f) : null;
		let changed = await this.people.changed(old ?? path, old ? null : text);
		if (!changed && old) changed = await this.people.changed(path, text);
		if (!changed) return;
		this.rerender();
		this.settingTab?.refreshIfOpen();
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
		for (const p of this.people.list(skin)) if (p.color) people[p.name.trim()] = p.color;
		return {
			mode: l.mode, font: fontCss(l.font), bg: l.bg, transparent: l.transparent, bubble: l.bubble,
			mine: l.mine, other: l.other, memo: l.memo, rule: l.rule, showOthers: l.showOthers, people,
			width: l.width, scale: l.scale,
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

	/**
	 * 트위터: 짤에 아이디만 썼으면 등록한 이름을, 이름만 썼으면 등록한 아이디를 채움.
	 * "[@yupi]"처럼 아이디만 쓰면 이름 자리에도 아이디가 들어와 있으므로 그때도 이름을 바꿈
	 */
	fillWho(w: Who): Who {
		const p = (w.handle && this.people.find("twitter", w.handle)) || (w.name && this.people.find("twitter", w.name));
		if (!p) return w;
		const nameIsHandle = !!w.handle && w.name === w.handle;
		return {
			name: (!w.name || nameIsHandle) && p.name.trim() ? p.name.trim() : w.name,
			handle: w.handle || p.handle || "",
		};
	}

	/** 사진 주소: 그 탭에 등록한 사람(트위터는 @ 있든 없든, 에타는 익명·익명1·글쓴이) → 없으면 그 탭의 기본 프로필 사진 → 없으면 null(사람 모양) */
	avatarUrl(skin: Skin, key: string, sourcePath: string): string | null {
		const k = this.settings.skins[skin];
		const norm = (s: string) => s.trim().replace(/^@/, "");
		const want = norm(key);
		// 에타 글쓴이 댓글은 짤에 '익명(글쓴이)'로 나오지만 '글쓴이'로 적어도 찾음
		const own = !want ? "" : this.people.find(skin, want)?.image || (skin === "eta" && want === "익명(글쓴이)" ? this.people.find(skin, "글쓴이")?.image : "") || "";
		return (own && this.imageUrl(own, sourcePath)) || this.imageUrl(k.look.avatar, sourcePath);
	}

	imageUrl(raw: string, sourcePath = ""): string | null {
		if (!raw.trim()) return null;
		if (raw.startsWith("data:")) return raw;
		const file = this.imageFile(raw, sourcePath);
		return file ? this.app.vault.getResourcePath(file) : null;
	}

	/** 사진 폴더 경로 (안 정했으면 "") */
	imageDir(): string {
		const d = normalizePath(this.settings.imageFolder.trim());
		return d === "/" ? "" : d;
	}

	/**
	 * 사진 찾기: 적은 경로 그대로 → 사진 폴더 안 그 이름 → (확장자 없이 썼으면) 사진 폴더 안 같은 이름의 그림 → 볼트 전체에서 링크처럼
	 */
	imageFile(raw: string, sourcePath = ""): TFile | null {
		const link = raw.trim().replace(/^!?\[\[/, "").replace(/\]\]$/, "").split("|")[0].trim();
		if (!link) return null;
		const direct = this.app.vault.getAbstractFileByPath(link);
		if (direct instanceof TFile) return direct;
		const dir = this.imageDir();
		if (dir) {
			const inDir = this.app.vault.getAbstractFileByPath(normalizePath(`${dir}/${link}`));
			if (inDir instanceof TFile) return inDir;
			if (!IMAGE_EXT.test(link)) {
				const hit = this.imagesIn(dir).find((f) => f.basename === link);
				if (hit) return hit;
			}
		}
		return this.app.metadataCache.getFirstLinkpathDest(link, sourcePath);
	}

	/** 폴더 바로 안의 그림 파일들 */
	imagesIn(dir: string): TFile[] {
		return this.app.vault.getFiles().filter((f) => f.path === `${dir}/${f.name}` && IMAGE_EXT.test(f.name));
	}

	/** 설정 칸에 적을 짧은 이름: 사진 폴더 안이고 이름이 겹치지 않으면 확장자 뺀 이름, 아니면 경로 */
	imageValue(file: TFile): string {
		const dir = this.imageDir();
		if (dir && file.path === `${dir}/${file.name}` && this.imagesIn(dir).filter((f) => f.basename === file.basename).length === 1) return file.basename;
		return file.path;
	}

	async ensureFolder(path: string) {
		const parts = path.split("/").filter(Boolean);
		for (let i = 1; i <= parts.length; i++) {
			const p = parts.slice(0, i).join("/");
			if (!this.app.vault.getAbstractFileByPath(p)) await this.app.vault.createFolder(p);
		}
	}

	/** 볼트 파일을 휴지통으로 (옵시디언의 지우기 설정을 따름) */
	async trashFile(f: TFile) {
		const fm: any = (this.app as any).fileManager;
		if (fm?.trashFile) await fm.trashFile(f);
		else await this.app.vault.trash(f, true);
	}

	/**
	 * 그림을 사진 폴더(안 정했으면 mimic-images)에 이름 붙여 저장하고 설정 칸에 적을 값을 돌려줌.
	 * 같은 이름이 있으면 번호를 붙이고, 내용까지 같은 파일이 이미 있으면 그걸 씀
	 */
	async saveImage(name: string, ext: string, bytes: Uint8Array): Promise<{ value: string; path: string }> {
		const dir = this.imageDir() || IMAGE_FALLBACK_FOLDER;
		const path = await this.saveFile(dir, name.replace(IMAGE_EXT, ""), "사진", ext || "png", bytes, IMAGE_EXT);
		const file = this.app.vault.getAbstractFileByPath(path);
		return { value: file instanceof TFile ? this.imageValue(file) : path, path };
	}

	/**
	 * 폴더 바로 안에 이름 붙여 저장하고 경로를 돌려줌. 같은 이름(확장자 상관없이 kind에 맞는 파일)이 있으면 번호,
	 * 내용까지 같은 파일이 이미 있으면 그걸 씀
	 */
	async saveFile(dir: string, name: string, fallback: string, ext: string, bytes: Uint8Array, kind: RegExp): Promise<string> {
		await this.ensureFolder(dir);
		const base = safeName(name, fallback);
		const e = ext.toLowerCase().replace(/^\./, "");
		const inDir = () => this.app.vault.getFiles().filter((f) => f.path === `${dir}/${f.name}` && kind.test(f.name));
		for (let n = 1; ; n++) {
			const stem = n === 1 ? base : `${base} ${n}`;
			const taken = inDir().filter((f) => f.basename === stem);
			if (!taken.length) {
				const path = normalizePath(`${dir}/${stem}.${e}`);
				await this.app.vault.createBinary(path, bytes.slice().buffer);
				return path;
			}
			if (taken.length === 1 && taken[0].extension.toLowerCase() === e && (await this.sameBytes(taken[0], bytes))) return taken[0].path;
		}
	}

	private async sameBytes(file: TFile, bytes: Uint8Array): Promise<boolean> {
		const have = new Uint8Array(await this.app.vault.readBinary(file));
		return have.length === bytes.length && have.every((b, i) => b === bytes[i]);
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
		if (this.settings.hideThemeFolder) parts.push(explorerHideCss(THEME_FOLDER));
		if (this.settings.hideFontFolder) parts.push(explorerHideCss(FONT_FOLDER));
		if (this.settings.hidePeopleFolder) parts.push(explorerHideCss(PEOPLE_FOLDER));
		if (this.settings.hideImageFolder) parts.push(explorerHideCss(IMAGE_FALLBACK_FOLDER));
		if (this.styleEl) this.styleEl.textContent = parts.join("\n");
		return bad;
	}

	/** 이 글꼴 파일을 쓰는 곳: 지금 그 글꼴인 탭 이름, 그 글꼴을 담은 테마 이름 */
	fontUsers(path: string): { tabs: string[]; themes: string[] } {
		const v = "file:" + path;
		return {
			tabs: SKINS.filter(({ id }) => this.settings.skins[id].look.font === v).map(({ label }) => label),
			themes: [...new Set(this.themes.filter((t) => Object.values(t.skins).some((l) => l?.font === v)).map((t) => t.name))],
		};
	}

	/**
	 * 글꼴 파일들을 휴지통으로. 그 글꼴을 쓰던 탭은 기본 글꼴로 (저장·가져온 테마를 쓰던 탭은 '사용자 설정').
	 * 그 글꼴을 담은 테마는 그대로 두니, 고르면 글꼴만 기본으로 보임. 지운 개수
	 */
	async removeFontFiles(files: TFile[]): Promise<number> {
		let n = 0;
		for (const f of files) {
			const v = "file:" + f.path;
			for (const { id } of SKINS) {
				const k = this.settings.skins[id];
				if (k.look.font !== v) continue;
				k.look.font = "";
				if (!isPreset(k.theme)) k.theme = "custom";
			}
			await this.trashFile(f);
			this.loadedFonts.delete(f.path);
			n++;
		}
		return n;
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

	/** 스니펫 폴더의 CSS에서 @font-face만 읽어 둠. 글꼴이 없는 스니펫은 건너뜀 */
	async loadSnippetFonts(): Promise<SnippetFont[]> {
		const out: SnippetFont[] = [];
		try {
			const vault: any = this.app.vault;
			const dir = normalizePath(`${vault.configDir ?? ".obsidian"}/snippets`);
			const adapter = vault.adapter;
			if (typeof adapter?.list !== "function" || !(await adapter.exists(dir))) return (this.snippetFontList = out);
			const { files } = await adapter.list(dir);
			for (const path of [...files].sort()) {
				if (!/\.css$/i.test(path)) continue;
				const name = path.replace(/^.*\//, "");
				try {
					for (const f of snippetFonts(await adapter.read(path), name)) if (!out.some((x) => x.family === f.family)) out.push(f);
				} catch (e) {
					console.error("[미믹] 스니펫을 읽지 못함", path, e);
				}
			}
		} catch (e) {
			console.error("[미믹] 스니펫 목록을 못 받음", e);
		}
		return (this.snippetFontList = out);
	}

	/** 그 스니펫이 켜져 있는지 (옵시디언이 안 알려 주면 null) */
	snippetOn(file: string): boolean | null {
		const set = (this.app as any).customCss?.enabledSnippets;
		return set && typeof set.has === "function" ? set.has(file.replace(/\.css$/i, "")) : null;
	}

	/**
	 * 글꼴 값 → 파일에 담을 글꼴. 볼트 글꼴 파일 → 스니펫에 박힌 글꼴 → (컴퓨터판) 설치된 글꼴 순. 못 담으면 null
	 */
	async fontForBundle(value: string): Promise<{ name: string; data: string } | null> {
		if (value.startsWith("file:")) {
			const file = this.app.vault.getAbstractFileByPath(value.slice(5));
			if (!(file instanceof TFile)) return null;
			const data = fontDataUrl(new Uint8Array(await this.app.vault.readBinary(file)));
			return data ? { name: file.basename, data } : null;
		}
		if (!value.startsWith("name:")) return null;
		const family = value.slice(5);
		if (!this.snippetFontList.length) await this.loadSnippetFonts();
		const snip = this.snippetFontList.find((f) => f.family === family && f.data);
		if (snip?.data) return { name: family, data: snip.data };
		const q = typeof window !== "undefined" ? (window as any).queryLocalFonts : undefined;
		if (typeof q !== "function") return null;
		try {
			const list: any[] = await q.call(window);
			const same = list.filter((f) => f.family === family);
			const pick = same.find((f) => /^(regular|normal|book|roman)$/i.test(f.style)) ?? same[0];
			if (!pick) return null;
			const data = fontDataUrl(new Uint8Array(await (await pick.blob()).arrayBuffer()));
			return data ? { name: family, data } : null;
		} catch (e) {
			console.error("[미믹] 설치된 글꼴을 못 읽음", family, e);
			return null;
		}
	}

	// ── 테마 ───────────────────────────────────────────
	// 테마는 mimic-themes 폴더 바로 안의 .json 파일. 탭 설정에는 쓰는 테마 파일의 경로만 적고,
	// 고르면 그 겉모양을 탭에 옮겨 씀. 글꼴·사진은 각 폴더의 파일을 볼트 경로로 가리킴

	themesFor(skin: Skin): Theme[] {
		return this.themes.filter((t) => t.skins[skin]);
	}

	/** 테마 폴더를 다시 읽음 */
	async loadThemes() {
		const skins = SKINS.map((x) => x.id);
		const list: Theme[] = [];
		for (const f of this.app.vault.getFiles()) {
			if (!isThemePath(f.path)) continue;
			try {
				const t = readThemeFile(await this.app.vault.read(f), f.path, skins, f.path);
				if (t) list.push(t);
			} catch (e) {
				console.error("[미믹] 테마 파일을 못 읽음", f.path, e);
			}
		}
		this.themes = list.sort((a, b) => a.name.localeCompare(b.name) || a.file.localeCompare(b.file));
	}

	/**
	 * 테마 폴더를 다시 읽고 탭을 맞춤.
	 * changed: 그 테마를 쓰던 탭에 새 모양을 옮김 / gone: 지워진 파일, 쓰던 탭은 지금 모양 그대로 '사용자 설정' /
	 * renamed: 쓰던 탭이 새 경로를 가리키게. 볼트를 막 열었을 때 아직 동기화 안 된 파일 때문에 탭이 바뀌지 않게,
	 * 목록에 없는 파일은 지워졌다고 알려 줄 때만 뺌
	 */
	async syncThemes(o: { changed?: string[]; gone?: string[]; renamed?: [string, string] } = {}) {
		await this.loadThemes();
		for (const { id } of SKINS) {
			const k = this.settings.skins[id];
			if (o.renamed && k.theme === o.renamed[0]) k.theme = o.renamed[1];
			const t = this.themes.find((x) => x.id === k.theme);
			if (o.gone?.includes(k.theme) && !t) k.theme = "custom";
			else if (o.changed?.includes(k.theme) || (o.renamed && k.theme === o.renamed[1])) {
				if (t?.skins[id]) k.look = this.themeLook(id, t);
				else k.theme = "custom";
			}
		}
	}

	/** 테마 파일이 바뀌었다는 알림 (다른 기기·직접 고침·이름 바꿈·지움). 내가 방금 쓴 그대로면 무시 */
	async themeFileChanged(f: TAbstractFile, old?: string) {
		if (!this.themesReady) return;
		const path = (f as any).path as string;
		if (old) await this.syncThemes({ renamed: [old, path] });
		else if (f instanceof TFile && this.app.vault.getAbstractFileByPath(path)) {
			if (this.themeWrites.get(path) === (await this.app.vault.read(f))) return;
			await this.syncThemes({ changed: [path] });
		} else {
			if (!this.themes.some((t) => t.id === path) && !SKINS.some(({ id }) => this.settings.skins[id].theme === path)) return;
			await this.syncThemes({ gone: [path] });
		}
		await this.saveSettings();
		this.settingTab?.refreshIfOpen();
	}

	/** 테마 폴더에 글을 씀 (있으면 바꿈). 쓴 글은 기억해서, 바뀌었다는 알림이 와도 다시 읽지 않음 */
	private async writeThemeText(path: string, text: string) {
		this.themeWrites.set(path, text);
		const f = this.app.vault.getAbstractFileByPath(path);
		if (f instanceof TFile) {
			if ((await this.app.vault.read(f)) !== text) await this.app.vault.modify(f, text);
		} else {
			await this.ensureFolder(THEME_FOLDER);
			await this.app.vault.create(path, text);
		}
	}

	/**
	 * 테마 파일 글을 테마 폴더에 두고 경로를 돌려줌. 이름은 want가 .json 파일 이름이면 그것, 아니면 테마 이름.
	 * 같은 이름 파일이 내용까지 같으면 그대로 쓰고, replace면 같은 테마 이름이 든 파일은 새 내용으로 바꿈(고친 판을 다시 가져올 때),
	 * 아니면 번호를 붙임
	 */
	async placeThemeFile(text: string, want: string, themeName: string, replace = true): Promise<string> {
		const base = /\.json$/i.test(want) ? safeName(want.replace(/^.*\//, "").replace(/\.json$/i, ""), "") : "";
		const stem = base || safeName(themeName, "테마");
		for (let n = 1; ; n++) {
			const path = normalizePath(`${THEME_FOLDER}/${stem}${n > 1 ? ` ${n}` : ""}.json`);
			const f = this.app.vault.getAbstractFileByPath(path);
			if (!f) {
				await this.writeThemeText(path, text);
				return path;
			}
			if (!(f instanceof TFile)) continue;
			const old = await this.app.vault.read(f);
			if (old === text) return path;
			if (replace && this.readBundleText(old, f.name)?.name === themeName) {
				await this.writeThemeText(path, text);
				return path;
			}
		}
	}

	/** 테마 파일에 넣을 겉모양: data: 주소로 담긴 기본 프로필 사진은 사진 폴더에 파일로 풀고 그 경로로 */
	private async vaultLooks(name: string, looks: Theme["skins"]): Promise<Theme["skins"]> {
		const out: Theme["skins"] = {};
		for (const [s, l] of Object.entries(looks) as [Skin, LookValues][]) {
			const img = l.avatar.startsWith("data:") ? decodeDataUrl(l.avatar) : null;
			out[s] = { ...l, avatar: img ? (await this.saveImage(name || "테마", img.ext, img.bytes)).value : l.avatar };
		}
		return out;
	}

	private async readThemeBundle(path: string): Promise<Bundle | null> {
		const f = this.app.vault.getAbstractFileByPath(path);
		return f instanceof TFile ? this.readBundleText(await this.app.vault.read(f), f.name) : null;
	}

	/**
	 * 1.x~2.7의 설정 안 테마를 테마 폴더의 파일로 옮김 (한 번만). 가져온 테마의 원래 파일이 테마 폴더에 그대로 있으면 그 파일을,
	 * 아니면 새 파일을 씀. 탭이 쓰던 테마는 그 파일 경로로 바꿈
	 */
	async migrateThemes() {
		const old = this.settings.legacyThemes;
		if (!old.length) return;
		const map = new Map<string, string>();
		for (const t of old) {
			try {
				const looks = await this.vaultLooks(t.name, t.skins);
				const direct = t.file ? normalizePath(`${THEME_FOLDER}/${t.file}`) : "";
				const b0 = direct ? await this.readThemeBundle(direct) : null;
				const text = bundleText({ ...(b0 ?? emptyBundle(t.name)), name: t.name, looks, people: t.people ?? {}, fonts: {} });
				if (b0 && b0.name === t.name) {
					await this.writeThemeText(direct, text);
					map.set(t.id, direct);
				} else map.set(t.id, await this.placeThemeFile(text, t.file || `${t.name}.json`, t.name));
			} catch (e) {
				console.error("[미믹] 테마를 파일로 못 옮김", t.name, e);
			}
		}
		for (const { id } of SKINS) {
			const k = this.settings.skins[id];
			if (map.has(k.theme)) k.theme = map.get(k.theme)!;
			else if (!isPreset(k.theme) && k.theme !== "custom" && !isThemePath(k.theme)) k.theme = "custom";
		}
		this.settings.legacyThemes = [];
		await this.syncThemes();
		await this.saveData(this.settings);
	}

	/**
	 * 겉모양 값 하나 바꾸기. 색을 바꾸면 '사용자 설정'.
	 * 글꼴·모양 같은 건 시스템·라이트·다크면 그대로 두고, 저장한 테마를 쓰던 중이면 '사용자 설정'
	 */
	setLook<K extends keyof LookValues>(skin: Skin, key: K, value: LookValues[K]) {
		const k = this.settings.skins[skin];
		if (key === "avatar") k.ownAvatar = value as string;
		if (k.look[key] === value) return;
		k.look[key] = value;
		if ((COLOR_KEYS as readonly string[]).includes(key)) {
			k.theme = presetOf(k.look) !== "custom" && (isPreset(k.theme) || k.theme === "custom") ? k.look.mode : "custom";
		}
		else if (!isPreset(k.theme)) k.theme = "custom";
	}

	/** 시스템·라이트·다크: 그 밝기의 기본색으로(직접 고른 색만 지움) / 테마 파일: 그 모양 그대로 */
	async applyTheme(skin: Skin, id: string) {
		const k = this.settings.skins[skin];
		if (id === "custom") return;
		if (isPreset(id)) {
			// 시스템·라이트·다크끼리 옮길 땐 밝기만. 테마 파일이나 사용자 설정에서 오면
			// 그 테마의 글꼴·말풍선 모양·추가 CSS를 기본으로, 기본 프로필 사진은 내가 고른 것으로 (글자 크기·배경 없음·너비·상대 프로필 보이기는 남김)
			if (!isPreset(k.theme)) {
				const { scale, transparent, width, showOthers } = k.look;
				k.look = { ...defaultLook(skin), avatar: k.ownAvatar, scale, transparent, width, showOthers };
			}
			k.look.mode = id;
			for (const c of COLOR_KEYS) k.look[c] = "";
			k.theme = id;
			return;
		}
		const t = this.themes.find((x) => x.id === id);
		if (!t?.skins[skin]) return;
		k.look = this.themeLook(skin, t);
		k.theme = id;
		const ppl = t.people?.[skin];
		if (ppl?.length && this.settings.themePeople) await this.people.merge(skin, ppl, t.name);
	}

	/** 테마의 그 탭 모양. 테마에 기본 프로필 사진이 없으면 내가 고른 사진을 씀 */
	private themeLook(skin: Skin, t: Theme): LookValues {
		const l = { ...t.skins[skin]! };
		if (!l.avatar) l.avatar = this.settings.skins[skin].ownAvatar;
		return l;
	}

	/** 탭 초기화: 모양·색·글꼴·추가 CSS·틀·시간 형식. 사람 목록·적용할 곳·테마 파일은 남김 */
	resetSkin(skin: Skin) {
		const k = this.settings.skins[skin];
		k.look = defaultLook(skin);
		k.ownAvatar = "";
		k.theme = "system";
		k.template = "";
		k.clock = "12";
	}

	/**
	 * 지금 탭 모양을 이름 붙여 테마 파일로 저장. 같은 이름의 테마가 있으면(지금 쓰는 테마 먼저) 그 파일에 이 탭 모양을 넣거나 바꿈.
	 * withPeople이면 지금 사람 목록도 담아서, 나중에 그 테마를 고르면 사람 목록에 더해짐
	 */
	async saveTheme(skin: Skin, name: string, withPeople = false): Promise<Theme | null> {
		const k = this.settings.skins[skin];
		const cur = this.themes.find((x) => x.id === k.theme && x.name === name) ?? this.themes.find((x) => x.name === name);
		const b = (cur ? await this.readThemeBundle(cur.file) : null) ?? emptyBundle(name);
		b.name = name;
		b.looks = await this.vaultLooks(name, { ...b.looks, [skin]: { ...k.look } });
		const ppl = this.people.list(skin).map((p) => ({ ...p }));
		if (withPeople && ppl.length) b.people = { ...b.people, [skin]: ppl };
		else delete b.people[skin];
		const text = bundleText(b);
		let path: string;
		if (cur) {
			path = cur.file;
			await this.writeThemeText(path, text);
		} else path = await this.placeThemeFile(text, `${name}.json`, name, false);
		await this.syncThemes({ changed: [path] });
		k.theme = path;
		return this.themes.find((x) => x.id === path) ?? null;
	}

	/** 이 탭에서만 테마를 뺌 (파일에서 그 탭 모양을 지움). 어느 탭 모양도 안 남으면 파일째 휴지통으로 */
	async deleteTheme(skin: Skin, id: string) {
		const t = this.themes.find((x) => x.id === id);
		const f = t ? this.app.vault.getAbstractFileByPath(t.file) : null;
		if (!t || !(f instanceof TFile)) return;
		const b = this.readBundleText(await this.app.vault.read(f), f.name);
		if (!b) return;
		delete b.looks[skin];
		delete b.people[skin];
		if (!Object.keys(b.looks).length) {
			await this.trashFile(f);
			await this.syncThemes({ gone: [t.file] });
			return;
		}
		await this.writeThemeText(t.file, bundleText(b));
		await this.syncThemes({ changed: [t.file] });
	}

	/** 테마 파일을 휴지통으로. 그 테마를 쓰던 탭은 지금 모양 그대로 '사용자 설정'. 지운 개수 */
	async removeThemes(idList: string[]): Promise<number> {
		const gone: string[] = [];
		for (const id of new Set(idList)) {
			const t = this.themes.find((x) => x.id === id);
			const f = t ? this.app.vault.getAbstractFileByPath(t.file) : null;
			if (!(f instanceof TFile)) continue;
			await this.trashFile(f);
			gone.push(t!.file);
		}
		if (gone.length) await this.syncThemes({ gone });
		return gone.length;
	}

	readBundleText(text: string, fileName: string): Bundle | null {
		return readBundle(text, fileName, SKINS.map((x) => x.id));
	}

	/**
	 * 묶음 파일에서 고른 것만 들임.
	 * - 겉모양: 테마 폴더에 테마 파일로 (바로 바꾸지는 않음). 담겨 온 글꼴은 글꼴 폴더, 기본 프로필 사진은 사진 폴더에 파일로 풀고
	 *   테마 파일에는 그 볼트 경로만 적음. 사람도 고르면 테마에 붙어서 그 테마를 고를 때 더해짐.
	 *   테마 폴더 바로 안의 파일을 가져오면 그 파일을 이렇게 고쳐 쓰고, 다른 곳(기기·붙여넣기·볼트 다른 폴더)이면 테마 폴더에 새로 둠
	 * - 사람: 겉모양 없이 가져오면 바로 사람 목록에. 담겨 온 그림은 사진 폴더에 파일로 풀어 둠
	 * - 틀·시간 형식: 그 탭 것을 바꿈 / 적용할 곳: 더함
	 */
	async importBundle(b: Bundle, src: { name: string; path?: string }, parts: BundlePart[]): Promise<{ theme: Theme | null; people: number; fonts: number }> {
		const want = new Set(parts.filter((p) => bundleParts(b).includes(p)));
		const ppl: NonNullable<Theme["people"]> = {};
		let count = 0;
		if (want.has("people")) {
			for (const { id } of SKINS) {
				const list = b.people[id];
				if (!list?.length) continue;
				ppl[id] = [];
				for (const p of list) {
					const img = decodeDataUrl(p.image);
					const image = img ? (await this.saveImage(p.name.replace(/^@/, ""), img.ext, img.bytes)).value : p.image;
					ppl[id]!.push({ ...p, image });
					count++;
				}
			}
		}
		let theme: Theme | null = null;
		let fonts = 0;
		if (want.has("looks")) {
			const looks: Theme["skins"] = {};
			for (const { id } of SKINS) if (b.looks[id]) looks[id] = { ...b.looks[id]! };
			// 담겨 온 글꼴은 글꼴 폴더에 파일로 풀고, 테마가 그 파일을 쓰게 바꿈
			if (want.has("fonts")) {
				for (const [key, f] of Object.entries(b.fonts)) {
					const font = decodeFontUrl(f.data);
					if (!font) continue;
					const path = await this.saveFile(FONT_FOLDER, f.name, "글꼴", font.ext, font.bytes, FONT_EXT);
					for (const l of Object.values(looks)) if (l!.font === key) l!.font = "file:" + path;
					fonts++;
				}
			}
			const text = bundleText({ ...b, looks: await this.vaultLooks(b.name, looks), people: ppl, fonts: {} });
			let path: string;
			if (src.path && isThemePath(src.path)) {
				path = src.path;
				await this.writeThemeText(path, text);
			} else path = await this.placeThemeFile(text, src.name, b.name);
			await this.syncThemes({ changed: [path] });
			theme = this.themes.find((t) => t.id === path) ?? null;
		} else {
			for (const { id } of SKINS) if (ppl[id]) await this.people.merge(id, ppl[id]!, b.name || DEFAULT_GROUP);
		}
		for (const { id } of SKINS) {
			if (want.has("templates") && typeof b.templates[id] === "string") this.settings.skins[id].template = b.templates[id]!;
			if (want.has("clocks") && b.clocks[id]) this.settings.skins[id].clock = b.clocks[id]!;
		}
		if (want.has("memoScope") && b.memoScope) {
			for (const x of b.memoScope) this.settings.memoScope = toggleScope(this.settings.memoScope, x.replace(/\/$/, ""), true);
		}
		return { theme, people: count, fonts };
	}

	/** 고른 탭들의 지금 모양을 파일 하나로 (겉모양만) */
	async exportTheme(name: string, skins: Skin[]): Promise<string> {
		return this.exportBundle(name, skins, ["looks"]);
	}

	/** 고른 탭·고른 것을 볼트의 테마 폴더에 파일로 */
	async exportBundle(name: string, skins: Skin[], parts: BundlePart[]): Promise<string> {
		return this.saveBundle((await this.buildBundle(name, skins, parts)).bundle);
	}

	/**
	 * 고른 탭·고른 것으로 묶음 만들기 (사람은 keepPerson이 있으면 고른 사람만). 기본 프로필 사진·사람 사진은 그림째,
	 * 글꼴 파일을 고르면 겉모양이 쓰는 글꼴도 파일째 담음 (못 담은 글꼴 이름은 missing)
	 */
	async buildBundle(name: string, skins: Skin[], parts: BundlePart[], keepPerson?: (p: Person) => boolean): Promise<{ bundle: Bundle; missing: string[] }> {
		const b = emptyBundle(name);
		const missing: string[] = [];
		const want = new Set(parts);
		for (const s of skins) {
			const k = this.settings.skins[s];
			if (want.has("looks")) {
				const l = { ...k.look };
				if (l.avatar && !l.avatar.startsWith("data:")) l.avatar = (await this.dataUrl(l.avatar)) ?? "";
				b.looks[s] = l;
			}
			if (want.has("people") && hasPeople(s)) {
				const list: Person[] = [];
				for (const p of this.people.list(s)) {
					if (keepPerson && !keepPerson(p)) continue;
					const image = p.image.trim() && !p.image.startsWith("data:") ? (await this.dataUrl(p.image)) ?? "" : p.image;
					list.push({ ...p, image });
				}
				if (list.length) b.people[s] = list;
			}
			if (want.has("templates") && k.template.trim()) b.templates[s] = k.template;
			if (want.has("clocks") && (s === "kakao" || s === "memo")) b.clocks[s] = k.clock;
		}
		if (want.has("memoScope") && skins.includes("memo") && this.settings.memoScope.length) b.memoScope = [...this.settings.memoScope];
		if (want.has("fonts") && want.has("looks")) {
			for (const v of new Set(Object.values(b.looks).map((l) => l!.font))) {
				if (!v || v === "@mimic") continue;
				const f = await this.fontForBundle(v);
				if (f) b.fonts[v] = f;
				else missing.push(v.replace(/^(file|name):/, "").replace(/^.*\//, ""));
			}
		}
		return { bundle: b, missing };
	}

	bundleFileName(b: Bundle): string {
		return `${safeName(b.name, "테마")}.json`;
	}

	/** 내보낸 묶음을 내보내기 폴더에 저장 (같은 이름이면 번호). 테마 폴더 바로 안이 아니라 테마 목록에 겹쳐 나오지 않음 */
	async saveBundle(b: Bundle): Promise<string> {
		const safe = safeName(b.name, "테마");
		await this.ensureFolder(EXPORT_FOLDER);
		let path = normalizePath(`${EXPORT_FOLDER}/${safe}.json`);
		for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${EXPORT_FOLDER}/${safe} ${n}.json`);
		await this.app.vault.create(path, bundleText(b));
		return path;
	}

	/**
	 * 공유: 기기의 공유 창 → (컴퓨터판) 내려받기 → (공유 창이 없는 폰) 볼트에 저장하고 글꼴 뺀 내용을 클립보드에
	 */
	async shareBundle(b: Bundle): Promise<{ how: "shared" | "cancelled" | "downloaded" | "saved"; path?: string; copied?: boolean }> {
		const name = this.bundleFileName(b);
		const text = bundleText(b);
		const nav: any = typeof navigator !== "undefined" ? navigator : null;
		if (typeof File !== "undefined" && nav?.share) {
			const file = new File([text], name, { type: "application/json" });
			if (!nav.canShare || nav.canShare({ files: [file] })) {
				try {
					await nav.share({ files: [file], title: b.name });
					return { how: "shared" };
				} catch (e: any) {
					if (e?.name === "AbortError") return { how: "cancelled" };
					console.error("[미믹] 공유 창을 못 엶", e);
				}
			}
		}
		if (Platform.isDesktopApp && typeof document !== "undefined" && typeof Blob !== "undefined") {
			const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
			const a = document.createElement("a");
			a.href = url;
			a.download = name;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 10000);
			return { how: "downloaded" };
		}
		const path = await this.saveBundle(b);
		let copied = false;
		try {
			await nav?.clipboard?.writeText(bundleText({ ...b, fonts: {} }));
			copied = !!nav?.clipboard?.writeText;
		} catch (e) {
			console.error("[미믹] 클립보드에 못 넣음", e);
		}
		return { how: "saved", path, copied };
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

/** 사람 목록이 있는 탭 */
export const hasPeople = (s: Skin) => s !== "dc";

/** 추가 CSS 칸 예시 */
const CSS_HINT: Record<Skin, string> = {
	kakao: '[data-name="민지"] .mimic-kakao-bubble { border-radius: 0; }',
	twitter: '[data-handle="yupi"] .mimic-tw-name { color: hotpink; }',
	memo: '[data-name="민지"] .mimic-memo-bubble { border-radius: 4px; }',
	eta: ".mimic-person { color: pink; }",
	dc: ".mimic-dc-nick { color: pink; }",
};

/** 기기의 파일 고르기 창 (컴퓨터·폰 모두). 고르지 않고 닫으면 끝나지 않음 */
export function pickFile(accept: string): Promise<File | null> {
	return pickFiles(accept, false).then((list) => list[0] ?? null);
}

/**
 * 여러 개를 한 번에 고를 수 있는 파일 고르기 창.
 * 컴퓨터는 옵시디언(Electron) 자체 열기 창을 씀: 페이지의 <input type=file> 창이 어떤 PC에서는 로딩만 돌고 안 열려서.
 * 그 창을 못 쓰면(폰 등) <input type=file>
 */
export async function pickFiles(accept: string, multiple = true): Promise<File[]> {
	const native = await pickNative(accept, multiple);
	if (native) return native;
	return new Promise((resolve) => {
		if (typeof document === "undefined" || !document.createElement) return resolve([]);
		const input = document.createElement("input");
		input.type = "file";
		input.accept = accept;
		input.multiple = multiple;
		input.onchange = () => resolve(Array.from(input.files ?? []));
		input.click();
	});
}

const IMAGE_PICK_EXT = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg"];
const MIME_BY_EXT: Record<string, string> = {
	json: "application/json", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
	webp: "image/webp", avif: "image/avif", bmp: "image/bmp", svg: "image/svg+xml",
};

/** 컴퓨터 앱의 열기 창으로 고르고 파일로 읽음. 그 창을 쓸 수 없으면 null, 취소하면 [] */
async function pickNative(accept: string, multiple: boolean): Promise<File[] | null> {
	if (!Platform.isDesktopApp) return null;
	let remote: any, fs: any, path: any;
	try {
		const req = (window as any).require;
		remote = req("@electron/remote");
		fs = req("fs");
		path = req("path");
	} catch {
		return null;
	}
	if (!remote?.dialog?.showOpenDialog || !fs?.promises) return null;
	const image = accept.startsWith("image/");
	const exts = image ? IMAGE_PICK_EXT : accept.split(",").map((x) => x.trim()).filter((x) => x.startsWith(".")).map((x) => x.slice(1));
	const filters = [
		...(exts.length ? [{ name: image ? "사진" : exts.map((x) => "." + x).join(", "), extensions: exts }] : []),
		{ name: "모든 파일", extensions: ["*"] },
	];
	let res: { canceled: boolean; filePaths: string[] };
	try {
		// 지금 보고 있는 창(따로 뜬 설정 창 등)에 붙여야 닫은 뒤 그 창이 앞에 남음
		const owner = remote.BrowserWindow?.getFocusedWindow?.() ?? remote.getCurrentWindow();
		res = await remote.dialog.showOpenDialog(owner, {
			properties: multiple ? ["openFile", "multiSelections"] : ["openFile"],
			filters,
		});
	} catch {
		return null;
	}
	if (res.canceled || !res.filePaths?.length) return [];
	const out: File[] = [];
	for (const p of res.filePaths) {
		const buf: Uint8Array = await fs.promises.readFile(p);
		const name: string = path.basename(p);
		const ext = name.split(".").pop()?.toLowerCase() ?? "";
		out.push(new File([buf as BlobPart], name, { type: MIME_BY_EXT[ext] ?? "" }));
	}
	return out;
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
	private snippetsRead = false; // 이번에 설정 화면을 연 동안 스니펫 글꼴을 읽었는지

	constructor(app: App, private plugin: Mimic) {
		super(app, plugin);
	}

	private save = () => this.plugin.saveSettings();

	hide() {
		this.snippetsRead = false;
	}

	display(): void {
		if (!this.snippetsRead) {
			this.snippetsRead = true;
			void this.plugin.loadSnippetFonts().then((list) => { if (list.length) this.display(); });
		}
		const { containerEl } = this;
		containerEl.addClass("mimic-settings");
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

	/** 너비·배율 (여러 탭이면 값이 다를 때 '탭마다 다름') */
	private sizeSettings(el: HTMLElement, skins: Skin[]) {
		const pl = this.plugin;
		const looks = skins.map((x) => pl.settings.skins[x].look);
		const ws = looks.map((l) => l.width);
		const sameW = ws.every((v) => v === ws[0]);
		new Setting(el)
			.setName("너비")
			.setDesc("짤이 넓어질 수 있는 최대 너비입니다.")
			.addDropdown((d) => {
				for (const w of WIDTHS) d.addOption(w, w === "" ? "기본 (400px)" : w === "full" ? "꽉 차게" : `${w}px`);
				if (!sameW) d.addOption("@mixed", "탭마다 다름");
				if (sameW && !WIDTHS.includes(ws[0])) d.addOption(ws[0], `${ws[0]}px`);
				d.setValue(sameW ? ws[0] : "@mixed").onChange(async (v) => {
					if (v !== "@mixed") await this.set(skins, "width", v, skins.length > 1);
				});
			});
		const ss = looks.map((l) => String(l.scale));
		const sameS = ss.every((v) => v === ss[0]);
		new Setting(el)
			.setName("배율")
			.setDesc("글자·사진·여백을 같은 비율로 키우거나 줄입니다.")
			.addDropdown((d) => {
				for (const n of SCALES) d.addOption(String(n), n === 100 ? "100% (기본)" : `${n}%`);
				if (!sameS) d.addOption("@mixed", "탭마다 다름");
				if (sameS && !SCALES.includes(Number(ss[0]))) d.addOption(ss[0], `${ss[0]}%`);
				d.setValue(sameS ? ss[0] : "@mixed").onChange(async (v) => {
					if (v !== "@mixed") await this.set(skins, "scale", Number(v), skins.length > 1);
				});
			});
	}

	/** 테마 칸: 시스템·라이트·다크·저장한 테마·사용자 설정 */
	private themeSetting(el: HTMLElement, skins: Skin[]) {
		const pl = this.plugin;
		const themes = skins.length === 1 ? pl.themesFor(skins[0]) : pl.themes.filter((t) => skins.some((x) => t.skins[x]));
		// 쓰던 테마 파일이 (아직 동기화 전이라) 목록에 없으면 '사용자 설정'으로 보임
		const shown = (v: string) => (isPreset(v) || v === "custom" || themes.some((t) => t.id === v) ? v : "custom");
		const values = skins.map((x) => shown(pl.settings.skins[x].theme));
		const same = values.every((v) => v === values[0]);
		const row = new Setting(el).setName("테마").addDropdown((d) => {
			for (const p of PRESETS) d.addOption(p.id, p.label);
			for (const t of themes) d.addOption(t.id, themeLabel(t, themes));
			d.addOption("custom", "사용자 설정");
			if (!same) d.addOption("@mixed", "탭마다 다름");
			d.setValue(same ? values[0] : "@mixed").onChange(async (v) => {
				if (v === "@mixed") return;
				for (const x of skins) await pl.applyTheme(x, v);
				this.typingFont = false;
				await this.save();
				this.display();
			});
		});
		if (skins.length === 1) {
			const skin = skins[0];
			const k = pl.settings.skins[skin];
			row.addExtraButton((b) => b.setIcon("save").setTooltip("테마 저장").onClick(() => {
				const cur = pl.themes.find((t) => t.id === k.theme);
				const canPeople = hasPeople(skin) && pl.people.list(skin).length > 0;
				new NameModal(this.app, "테마 저장", cur?.name ?? "", async (name, withPeople) => {
					await pl.saveTheme(skin, name, withPeople);
					await this.save();
					this.display();
				}, canPeople ? { toggle: "사람 목록도 함께 저장", toggleDesc: "이 테마를 고르면 담아 둔 사람들이 테마 이름의 그룹으로 더해집니다.", toggleValue: !!cur?.people?.[skin] } : {}).open();
			}));
			const t = pl.themes.find((x) => x.id === k.theme);
			if (t) {
				row.addExtraButton((b) => b.setIcon("trash").setTooltip("이 탭에서 테마 삭제").onClick(async () => {
					await pl.deleteTheme(skin, t.id);
					await this.save();
					this.display();
				}));
			}
		}
		// 설명이 길어서 버튼은 설명 아래 줄에
		const buttons = new Setting(el)
			.setClass("mimic-below")
			.setClass("mimic-theme-buttons")
			.setDesc(`테마는 ${THEME_FOLDER} 폴더의 .json 파일입니다. 가져오기는 .json 파일을 골라(여러 개도 됩니다) 그 폴더에 테마로 넣고, 내보내기는 ${EXPORT_FOLDER} 폴더에 저장합니다. 테마 삭제는 테마 파일을 휴지통으로 보냅니다.`)
			.addButton((b) => b.setButtonText("가져오기").onClick(() => new ImportModal(this.app, pl, () => this.display()).open()))
			.addButton((b) => b.setButtonText("내보내기").onClick(() => new ExportModal(this.app, pl, skins.length === 1 ? skins[0] : null).open()))
			.addButton((b) => b.setButtonText("테마 삭제").onClick(() => new ThemeDeleteModal(this.app, pl, () => {
				this.typingFont = false;
				this.display();
			}).open()));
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
		el.createEl("p", { cls: "setting-item-description", text: "여기서 바꾸면 다섯 탭이 모두 바뀝니다. 자세한 설명은 사용법 노트에 있습니다." });
		this.themeSetting(el, all);

		const folder = new Setting(el).setName("사진 폴더");
		const folderState = () => {
			const d = pl.imageDir();
			if (!d) return "정해 두면 사진 칸에 파일 이름만 써도 됩니다.";
			return pl.app.vault.getAbstractFileByPath(d) ? "사진 칸에 파일 이름만 써도 이 폴더에서 찾습니다." : "아직 없는 폴더입니다. 사진을 가져오면 만들어집니다.";
		};
		folder.setDesc(folderState());
		folder.addText((t) => t.setPlaceholder("예: 사진/프로필").setValue(pl.settings.imageFolder).onChange(async (v) => {
			pl.settings.imageFolder = v.trim().replace(/^\/+|\/+$/g, "");
			folder.setDesc(folderState());
			await this.save();
		}));

		new Setting(el)
			.setName("탐색기에서 테마 폴더 숨기기")
			.setDesc(`파일 탐색기에서 ${THEME_FOLDER} 폴더를 감춥니다. 파일은 그대로 있습니다.`)
			.addToggle((t) => t.setValue(pl.settings.hideThemeFolder).onChange(async (v) => {
				pl.settings.hideThemeFolder = v;
				await this.save();
			}));
		new Setting(el)
			.setName("탐색기에서 글꼴 폴더 숨기기")
			.setDesc(`파일 탐색기에서 ${FONT_FOLDER} 폴더를 감춥니다. 파일은 그대로 있습니다.`)
			.addToggle((t) => t.setValue(pl.settings.hideFontFolder).onChange(async (v) => {
				pl.settings.hideFontFolder = v;
				await this.save();
			}));
		new Setting(el)
			.setName("탐색기에서 사람 폴더 숨기기")
			.setDesc(`파일 탐색기에서 ${PEOPLE_FOLDER} 폴더를 감춥니다. 파일은 그대로 있습니다.`)
			.addToggle((t) => t.setValue(pl.settings.hidePeopleFolder).onChange(async (v) => {
				pl.settings.hidePeopleFolder = v;
				await this.save();
			}));
		new Setting(el)
			.setName("탐색기에서 미믹 사진 폴더 숨기기")
			.setDesc(`파일 탐색기에서 ${IMAGE_FALLBACK_FOLDER} 폴더를 감춥니다. 사진 폴더를 정하지 않았을 때 가져온 사진이 들어가는 곳입니다. 직접 정한 사진 폴더는 그대로 보입니다.`)
			.addToggle((t) => t.setValue(pl.settings.hideImageFolder).onChange(async (v) => {
				pl.settings.hideImageFolder = v;
				await this.save();
			}));
		new Setting(el)
			.setName("테마를 고를 때 담긴 사람도 더하기")
			.setDesc("사람이 담긴 테마를 고르면 그 사람들이 테마 이름의 그룹으로 사람 목록에 더해집니다. 끄면 겉모양만 바뀝니다.")
			.addToggle((t) => t.setValue(pl.settings.themePeople).onChange(async (v) => {
				pl.settings.themePeople = v;
				await this.save();
			}));

		new Setting(el).setName("모양").setHeading();
		this.fontSetting(el, all);
		new Setting(el)
			.setName("글꼴 지우기")
			.setDesc(`${FONT_FOLDER} 폴더의 글꼴 파일을 골라 휴지통으로 보냅니다. 테마와 같이 들어온 글꼴도 여기서 지웁니다.`)
			.addButton((b) => b.setButtonText("고르기").onClick(() => new FontDeleteModal(this.app, pl, () => {
				this.typingFont = false;
				this.display();
			}).open()));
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
		this.sizeSettings(el, all);
		new Setting(el).setName("사용법").setHeading();
		new Setting(el)
			.setName("사용법 노트 만들기")
			.setDesc("쓰는 법과 설정 설명이 든 노트를 만들고 엽니다.")
			.addButton((b) => b.setButtonText("만들기").onClick(() => void pl.makeGuide()));
		new Setting(el)
			.setName("테마 파일 틀 만들기")
			.setDesc(`칸마다 설명을 단 테마 파일을 ${THEME_FOLDER} 폴더에 라이트·다크 두 개 만듭니다. 바로 테마 목록에 나오고, 고쳐 저장하면 그대로 바뀝니다.`)
			.addButton((b) => b.setButtonText("만들기").onClick(() => void pl.makeThemeTemplate()));
		new Setting(el).setName("고마운 분들").setDesc(THANKS).setHeading();
	}

	private skinTab(el: HTMLElement, skin: Skin) {
		const pl = this.plugin;
		const k = pl.settings.skins[skin];
		const l = k.look;
		const one = [skin];

		el.createEl("p", { cls: "setting-item-description", text: "자세한 설명은 사용법 노트에 있습니다." });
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
		this.sizeSettings(el, one);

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
			const st = new Setting(el).setName("기본 프로필 사진").setClass("mimic-below");
			const status = () => (!l.avatar ? "사람 모양" : l.avatar.startsWith("data:") ? "테마에 담긴 그림" : pl.imageFile(l.avatar) ? "직접 선택" : "파일을 찾을 수 없음");
			st.setDesc(status());
			this.imageInput(st, l.avatar.startsWith("data:") ? "" : l.avatar, pl.imageDir() ? "기본" : "사진/기본.png", () => "기본", async (v) => {
				await this.set(one, "avatar", v);
				st.setDesc(status());
			}, () => this.set(one, "avatar", "", true));
		}
		const css = new Setting(el).setName("추가 CSS").setClass("mimic-template");
		const cssState = () => (pl.updateCss().includes(skin)
			? "괄호가 맞지 않아 적용하지 않았습니다."
			: hasPeople(skin) ? "이 탭 짤 안에만 적용됩니다. 사람마다 꾸미는 법은 사용법 노트에 있습니다." : "이 탭 짤 안에만 적용됩니다.");
		css.setDesc(cssState());
		css.addTextArea((t) => {
			t.setPlaceholder(CSS_HINT[skin]).setValue(l.css).onChange(async (v) => {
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
			.setDesc("틀 넣기 명령으로 들어가는 글입니다. {날짜} {시간} 같은 칸은 사용법 노트에 있습니다.")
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
		if (hasPeople(skin)) this.peopleSection(el, skin);
	}

	/** 열려 있는 그룹 (닫으면 그룹 이름 줄만 보임). 기기마다 따로라 설정에 안 남김 */
	private closedGroups = new Set<string>();

	/** 다른 기기에서 사람 파일이 바뀌어 들어오면, 설정 화면이 열려 있을 때만 다시 그림 */
	refreshIfOpen() {
		const el: any = this.containerEl;
		if (el?.isConnected === false) return;
		if (el?.isConnected === undefined && !el?.children?.length) return;
		this.display();
	}

	/** 사람: 그룹(폴더)마다 묶어서. 그룹 하나가 사람 폴더의 파일 하나 */
	private peopleSection(el: HTMLElement, skin: Skin) {
		const pl = this.plugin;
		const k = pl.settings.skins[skin];
		const store = pl.people;
		new Setting(el)
			.setName(skin === "memo" ? "사람" : "프로필 사진")
			.setDesc(skin === "twitter" ? "이름·아이디와 사진을 짝지어 둡니다. 짤에 한쪽만 써도 나머지가 채워집니다."
				: skin === "eta" ? "익명, 익명1처럼 짤에 보이는 이름과 사진을 짝지어 둡니다. 글쓴이는 '글쓴이'로 적습니다."
				: skin === "memo" ? "이름마다 말풍선 색과 사진을 정합니다."
				: "이름과 사진을 짝지어 둡니다.")
			.setHeading()
			.setClass("mimic-below")
			// 그룹 추가는 사람 제목 줄에 (그룹마다 있는 '이 그룹에 추가'와 붙어 보이지 않게)
			.addButton((b) => b.setButtonText("그룹 추가").onClick(() => {
				new NameModal(this.app, "그룹 추가", "", async (name) => {
					const g = await store.addGroup(name);
					this.closedGroups.delete(g.path);
					redraw();
				}, { desc: "작품이나 모임별로 사람을 나눠 둡니다. 예: 학교, 회사", button: "만들기" }).open();
			}));
		const redraw = () => this.display();
		for (const g of store.groups) {
			const list = (g.people[skin] ??= []);
			const open = !this.closedGroups.has(g.path);
			// 그룹 하나(제목·사람들·추가 버튼)를 카드 하나로 묶음. 옵시디언 1.11 이상은 SettingGroup, 아니면 div
			const SG = (obsidian as any).SettingGroup;
			const group: any = SG ? new SG(el).addClass("mimic-people-group") : null;
			const box = group ? null : el.createDiv({ cls: "mimic-people-group mimic-people-box" });
			const add = (): Setting => {
				let made!: Setting;
				if (group) group.addSetting((x: Setting) => (made = x));
				else made = new Setting(box!);
				return made;
			};
			const head = add().setName(g.name).setDesc(`${list.length}명`).setClass("mimic-group");
			head.addExtraButton((b) => b.setIcon(open ? "chevron-up" : "chevron-down").setTooltip(open ? "접기" : "펼치기").onClick(() => {
				if (open) this.closedGroups.add(g.path);
				else this.closedGroups.delete(g.path);
				redraw();
			}));
			head.addExtraButton((b) => b.setIcon("pencil").setTooltip("그룹 이름 바꾸기").onClick(() => {
				new NameModal(this.app, "그룹 이름 바꾸기", g.name, async (name) => {
					if (!(await store.renameGroup(g, name))) new Notice(`이미 있는 그룹 이름입니다: ${name}`);
					redraw();
				}).open();
			}));
			head.addExtraButton((b) => b.setIcon("trash").setTooltip("그룹 삭제").onClick(() => {
				const all = Object.values(g.people).reduce((n, l) => n + (l?.length ?? 0), 0);
				new ConfirmModal(this.app, "그룹 삭제", `${g.name} 그룹을 지웁니다. 다른 탭의 사람까지 ${all}명이 함께 지워집니다. 파일은 휴지통으로 갑니다.`, "삭제", async () => {
					await store.removeGroup(g);
					pl.rerender();
					redraw();
				}).open();
			}));
			if (!open) continue;
			list.forEach((p, i) => {
				const row = add().setClass("mimic-group-person");
				const status = () => {
					const by = store.shadowed(skin, g, p);
					if (by) return `${by.name} 그룹의 ${skin === "twitter" ? "같은 사람" : "같은 이름"}이 먼저 쓰입니다`;
					return !p.image.trim() || p.image.startsWith("data:") ? "" : pl.imageFile(p.image) ? "" : "사진 파일을 찾을 수 없음";
				};
				const save = async () => {
					row.setDesc(status());
					await store.save(g);
					pl.rerender();
				};
				row.setDesc(status());
				row.addText((t) => t.setPlaceholder(skin === "eta" ? "익명1" : "이름").setValue(p.name).onChange(async (v) => { p.name = v; await save(); }));
				if (skin === "twitter") {
					row.addText((t) => t.setPlaceholder("@아이디").setValue(p.handle ? "@" + p.handle : "").onChange(async (v) => { p.handle = v.trim().replace(/^@/, ""); await save(); }));
				}
				if (skin === "memo") {
					row.addColorPicker((c) => c.setValue(p.color || defaultColor("memo", "other", k.look.mode)).onChange(async (v) => { p.color = v; await save(); }));
				}
				const field = this.imageInput(row, p.image.startsWith("data:") ? "" : p.image, pl.imageDir() ? "민지" : "사진/민지.png", () => (p.handle || p.name).trim().replace(/^@/, ""), async (v) => { p.image = v; await save(); });
				row.addExtraButton((b) => {
					// 사진 칸과 삭제 버튼은 한 줄에 붙여 둠 (폭이 모자라면 같이 다음 줄로)
					const line: HTMLElement | undefined = field && (row as any).controlEl?.createDiv?.({ cls: "mimic-photo-line" });
					if (line && field) line.append(field, (b as any).extraSettingsEl);
					b.setIcon("trash").setTooltip("삭제").onClick(async () => {
						list.splice(i, 1);
						await store.save(g);
						pl.rerender();
						redraw();
					});
				});
			});
			add().setClass("mimic-group-person").setClass("mimic-group-add").addButton((b) => b.setButtonText("이 그룹에 추가").onClick(async () => {
				list.push({ name: "", image: "", color: "" });
				await store.save(g);
				redraw();
			}));
		}
		// 그룹이 하나도 없을 때만: 바로 '기본' 그룹을 만들고 사람 한 명 칸을 엶
		if (!store.groups.length) {
			new Setting(el)
				.setName("아직 등록한 사람이 없습니다")
				.setDesc(`추가를 누르면 '${DEFAULT_GROUP}' 그룹이 생기고 사람 칸이 하나 열립니다. 그룹을 먼저 나누려면 위의 그룹 추가를 누릅니다.`)
				.addButton((b) => b.setButtonText("추가").setCta().onClick(async () => {
				const g = await store.ensureGroup(DEFAULT_GROUP);
				(g.people[skin] ??= []).push({ name: "", image: "", color: "" });
				await store.save(g);
				redraw();
			}));
		}
	}

	/**
	 * 사진 칸: 미리보기 + 직접 쓰기 + 가져오기 버튼(+ 되돌리기)을 한 덩어리로 붙여 둠.
	 * 끌어다 놓기도 됨 (기기 파일은 이름을 물어서 사진 폴더에 저장)
	 */
	private imageInput(row: Setting, value: string, placeholder: string, hint: () => string, set: (v: string) => Promise<void>, reset?: () => Promise<void>): HTMLElement | undefined {
		let text: TextComponent | null = null;
		const field: HTMLElement | undefined = (row as any).controlEl?.createDiv?.({ cls: "mimic-image-field" });
		const thumb: HTMLElement | undefined = field?.createDiv({ cls: "mimic-image-thumb" });
		const preview = (v: string) => {
			if (!thumb) return;
			thumb.empty();
			const url = this.plugin.imageUrl(v);
			if (url) thumb.createEl("img", { attr: { src: url, alt: "" } });
			thumb.toggleClass("is-empty", !url);
		};
		preview(value);
		const update = async (v: string) => {
			preview(v);
			await set(v);
		};
		const put = async (v: string) => {
			text?.setValue(v);
			await update(v);
		};
		/** 방금 controlEl 끝에 붙은 요소를 묶음 안으로 옮김 */
		const adopt = (e: HTMLElement | undefined) => {
			if (field && e) field.appendChild(e);
		};
		row.addText((t) => {
			text = t;
			adopt(t.inputEl);
			t.setPlaceholder(placeholder).setValue(value).onChange((v) => update(v.trim()));
			const input: any = t.inputEl;
			input?.addEventListener?.("dragover", (e: DragEvent) => e.preventDefault());
			input?.addEventListener?.("drop", (e: DragEvent) => {
				const f = e.dataTransfer?.files?.[0];
				if (f) {
					e.preventDefault();
					this.takeImage(f, hint(), put);
					return;
				}
				// 옵시디언 파일 목록에서 끌어 온 볼트 안 그림
				const dragged = (this.app as any).dragManager?.draggable?.file;
				if (dragged instanceof TFile && IMAGE_EXT.test(dragged.name)) {
					e.preventDefault();
					void put(this.plugin.imageValue(dragged));
				}
			});
		});
		row.addExtraButton((b) => {
			adopt((b as any).extraSettingsEl);
			b.setIcon("image-plus").setTooltip("사진 가져오기").onClick(async () => {
				const f = await pickFile("image/*");
				if (f) this.takeImage(f, hint(), put);
			});
		});
		if (reset) {
			row.addExtraButton((b) => {
				adopt((b as any).extraSettingsEl);
				b.setIcon("rotate-ccw").setTooltip("되돌리기").onClick(() => void reset());
			});
		}
		return field;
	}

	/** 기기에서 고른 그림: 이름을 물어서 사진 폴더에 저장하고 칸을 채움 */
	private takeImage(file: File, hint: string, put: (v: string) => Promise<void>) {
		const ext = (/\.([a-z0-9]+)$/i.exec(file.name)?.[1] ?? file.type.replace(/^image\//, "").replace("jpeg", "jpg").replace("svg+xml", "svg")).toLowerCase();
		if (!IMAGE_EXT.test("." + ext)) {
			new Notice("그림 파일이 아닙니다.");
			return;
		}
		const base = file.name.replace(/\.[^.]+$/, "");
		new NameModal(this.app, "사진 이름", hint || base, async (name) => {
			const saved = await this.plugin.saveImage(name, ext, new Uint8Array(await file.arrayBuffer()));
			await put(saved.value);
			new Notice(`사진을 저장했습니다: ${saved.path}`);
		}, { desc: `${this.plugin.imageDir() || IMAGE_FALLBACK_FOLDER} 폴더에 이 이름으로 저장합니다. 확장자(.${ext})는 알아서 붙습니다.`, button: "저장" }).open();
	}

	private fontSetting(el: HTMLElement, skins: Skin[]) {
		const pl = this.plugin;
		const values = skins.map((x) => pl.settings.skins[x].look.font);
		const same = values.every((v) => v === values[0]);
		const cur = same ? values[0] : "@mixed";
		const files = pl.fontFiles();
		const snips = pl.snippetFontList.filter((f) => !pl.installedFonts.includes(f.family));
		const known = new Set(["", "@mimic", ...files.map((f) => "file:" + f.path), ...snips.map((f) => "name:" + f.family), ...pl.installedFonts.map((n) => "name:" + n)]);
		const hasFolder = !!pl.app.vault.getAbstractFileByPath(FONT_FOLDER);
		const st = new Setting(el)
			.setName("글꼴")
			.setDesc(hasFolder
				? `${FONT_FOLDER} 폴더의 글꼴과 스니펫 글꼴도 목록에 나옵니다.`
				: `볼트 맨 위에 ${FONT_FOLDER} 폴더를 만들고 글꼴 파일을 넣으면 목록에 나옵니다.`)
			.addDropdown((d) => {
				d.addOption("", "시스템");
				d.addOption("@mimic", "미믹 고딕");
				for (const f of files) d.addOption("file:" + f.path, f.basename);
				for (const f of snips) {
					const on = pl.snippetOn(f.file);
					d.addOption("name:" + f.family, `${f.family} (스니펫${on === false ? "·꺼짐" : ""})`);
				}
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
		if (!hasFolder) {
			st.addExtraButton((b) => b.setIcon("folder-plus").setTooltip(`${FONT_FOLDER} 폴더 만들기`).onClick(async () => {
				await pl.ensureFolder(FONT_FOLDER);
				new Notice(`${FONT_FOLDER} 폴더를 만들었습니다. 글꼴 파일을 넣으면 목록에 나옵니다.`);
				this.display();
			}));
		}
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

interface NameOpts {
	desc?: string;
	button?: string;
	toggle?: string; // 있으면 아래에 켜고 끄는 칸 하나
	toggleDesc?: string;
	toggleValue?: boolean;
}

class NameModal extends Modal {
	constructor(app: App, private title: string, private value: string, private done: (name: string, toggled: boolean) => void, private opts: NameOpts = {}) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText(this.title);
		let v = this.value;
		let on = !!this.opts.toggleValue;
		const go = () => {
			if (!v.trim()) return;
			this.close();
			this.done(v.trim(), on);
		};
		const name = new Setting(this.contentEl).setName("이름").addText((t) => {
			t.setValue(v).onChange((x) => (v = x));
			t.inputEl.focus();
			(t.inputEl as any).addEventListener?.("keydown", (e: KeyboardEvent) => { if (e.key === "Enter" && !e.isComposing) go(); });
		});
		if (this.opts.desc) name.setDesc(this.opts.desc);
		if (this.opts.toggle) {
			const row = new Setting(this.contentEl).setName(this.opts.toggle).addToggle((t) => t.setValue(on).onChange((x) => (on = x)));
			if (this.opts.toggleDesc) row.setDesc(this.opts.toggleDesc);
		}
		new Setting(this.contentEl).addButton((b) => b.setButtonText(this.opts.button ?? "저장").setCta().onClick(go));
	}

	onClose() {
		this.contentEl.empty();
	}
}

/** 지우기 전에 한 번 묻는 창 */
class ConfirmModal extends Modal {
	constructor(app: App, private title: string, private message: string, private button: string, private done: () => void | Promise<void>) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText(this.title);
		this.contentEl.createEl("p", { text: this.message });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("취소").onClick(() => this.close()))
			.addButton((b) => b.setButtonText(this.button).setWarning().onClick(async () => {
				this.close();
				await this.done();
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

/** 저장·가져온 테마를 체크박스로 골라 모든 탭의 목록에서 뺌 (볼트의 테마 파일도 휴지통으로) */
/** 글꼴 폴더의 글꼴 파일을 체크박스로 골라 휴지통으로 */
class FontDeleteModal extends Modal {
	constructor(app: App, private plugin: Mimic, private after: () => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("글꼴 지우기");
		const { contentEl } = this;
		const pl = this.plugin;
		const files = pl.fontFiles();
		if (!files.length) {
			contentEl.createEl("p", { cls: "setting-item-description", text: `${FONT_FOLDER} 폴더에 글꼴 파일이 없습니다. 기기에 깔린 글꼴과 스니펫 글꼴은 여기서 지울 수 없습니다.` });
			return;
		}
		contentEl.createEl("p", {
			cls: "setting-item-description",
			text: "고른 글꼴 파일을 휴지통으로 보냅니다. 그 글꼴을 쓰던 탭은 기본 글꼴이 되고, 그 글꼴을 담은 테마는 고르면 글꼴만 기본으로 보입니다.",
		});
		const pick = new Set<TFile>();
		let go: any;
		const list = contentEl.createDiv({ cls: "mimic-checks mimic-file-list" });
		for (const f of files) {
			const use = pl.fontUsers(f.path);
			const size = f.stat?.size ? `${(f.stat.size / 1024 / 1024).toFixed(1)}MB` : "";
			const where = [use.tabs.length ? `쓰는 탭: ${use.tabs.join(", ")}` : "", use.themes.length ? `담은 테마: ${use.themes.join(", ")}` : ""].filter(Boolean);
			checkRow(list, f.path.slice(FONT_FOLDER.length + 1), false, (v) => {
				v ? pick.add(f) : pick.delete(f);
				go?.setDisabled(!pick.size);
			}, [size, ...(where.length ? where : ["쓰는 곳 없음"])].filter(Boolean).join(" · "));
		}
		new Setting(contentEl)
			.addButton((b) => b.setButtonText("취소").onClick(() => this.close()))
			.addButton((b) => {
				go = b;
				b.setButtonText("삭제").setWarning().setDisabled(true).onClick(async () => {
					if (!pick.size) return;
					const n = await pl.removeFontFiles(files.filter((f) => pick.has(f)));
					await pl.saveSettings();
					this.close();
					this.after();
					new Notice(`글꼴 ${n}개를 휴지통으로 보냈습니다.`);
				});
			});
	}

	onClose() {
		this.contentEl.empty();
	}
}

class ThemeDeleteModal extends Modal {
	constructor(app: App, private plugin: Mimic, private after: () => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("테마 삭제");
		const { contentEl } = this;
		const pl = this.plugin;
		const themes = pl.themes;
		if (!themes.length) {
			contentEl.createEl("p", { cls: "setting-item-description", text: `${THEME_FOLDER} 폴더에 테마 파일이 없습니다. 시스템·라이트·다크는 지울 수 없습니다.` });
			return;
		}
		contentEl.createEl("p", {
			cls: "setting-item-description",
			text: "고른 테마의 파일을 휴지통으로 보냅니다. 그 테마를 쓰던 탭은 지금 모양 그대로 '사용자 설정'이 됩니다. 테마에 쓰인 글꼴·사진 파일은 남습니다.",
		});
		const pick = new Set<Theme>();
		let go: any;
		const list = contentEl.createDiv({ cls: "mimic-checks mimic-file-list" });
		for (const t of themes) {
			const tabs = SKINS.filter(({ id }) => t.skins[id]).map(({ label }) => label).join(", ");
			checkRow(list, t.name, false, (v) => {
				v ? pick.add(t) : pick.delete(t);
				go?.setDisabled(!pick.size);
			}, [tabs, t.file].filter(Boolean).join(" · "));
		}
		new Setting(contentEl)
			.addButton((b) => b.setButtonText("취소").onClick(() => this.close()))
			.addButton((b) => {
				go = b;
				b.setButtonText("삭제").setWarning().setDisabled(true).onClick(async () => {
					if (!pick.size) return;
					const n = await pl.removeThemes(themes.filter((t) => pick.has(t)).map((t) => t.id));
					await pl.saveSettings();
					this.close();
					this.after();
					new Notice(`테마 ${n}개를 지웠습니다. 파일은 휴지통에 있습니다.`);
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

/** 체크박스 한 줄 */
function checkRow(parent: HTMLElement, label: string, on: boolean, change: (v: boolean) => void, desc = ""): HTMLInputElement {
	const row = parent.createEl("label", { cls: "mimic-check" });
	const cb = row.createEl("input", { type: "checkbox" }) as HTMLInputElement;
	cb.checked = on;
	row.createSpan({ text: label });
	if (desc) row.createSpan({ cls: "mimic-check-desc", text: desc });
	cb.onchange = () => change(cb.checked);
	return cb;
}

class ExportModal extends Modal {
	constructor(app: App, private plugin: Mimic, private skin: Skin | null) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("내보내기");
		const { contentEl } = this;
		const pick = new Set<Skin>(this.skin ? [this.skin] : SKINS.map((x) => x.id));
		const parts = new Set<BundlePart>(["looks"]);
		let name = "";
		new Setting(contentEl).setName("이름").addText((t) => t.onChange((x) => (name = x)));
		contentEl.createEl("p", { cls: "setting-item-description", text: "담을 탭" });
		const tabs = contentEl.createDiv({ cls: "mimic-checks" });
		for (const { id, label } of SKINS) checkRow(tabs, label, pick.has(id), (v) => {
			if (v) pick.add(id);
			else pick.delete(id);
			drawPeople();
		});
		contentEl.createEl("p", { cls: "setting-item-description", text: "담을 것 (사진은 파일 안에 그림째 들어갑니다)" });
		const what = contentEl.createDiv({ cls: "mimic-checks" });
		const hint: Record<BundlePart, string> = {
			looks: "",
			fonts: "겉모양에 쓴 글꼴을 파일째 담습니다. 한글 글꼴은 수 MB라 파일이 커지고, 남에게 줄 땐 글꼴 라이선스를 확인해 주십시오.",
			people: "카톡·에타·트위터·메모장",
			templates: "",
			clocks: "카톡·메모장",
			memoScope: "메모장",
		};
		// 사람 목록을 켜면 그 아래에 그룹·사람별로 고르는 칸
		const store = this.plugin.people;
		const chosen = new Set<Person>(SKINS.flatMap(({ id }) => (hasPeople(id) ? store.list(id) : [])));
		let peopleBox: HTMLElement | null = null;
		const drawPeople = () => {
			if (!peopleBox) return;
			peopleBox.empty();
			peopleBox.style.display = parts.has("people") ? "" : "none";
			if (!parts.has("people")) return;
			let any = false;
			for (const g of store.groups) {
				// 이 그룹에서 고른 탭에 쓰이는 사람 (앞 그룹에 같은 이름이 있어 안 쓰이는 사람은 뺌)
				const rows = SKINS.filter(({ id }) => pick.has(id) && hasPeople(id)).flatMap(({ id, label }) => {
					const used = new Set(store.list(id));
					return (g.people[id] ?? []).filter((p) => used.has(p)).map((p) => ({ p, label }));
				});
				if (!rows.length) continue;
				any = true;
				const on = rows.filter((r) => chosen.has(r.p)).length;
				const box = peopleBox;
				const head = checkRow(box, g.name, on === rows.length, (v) => {
					for (const r of rows) v ? chosen.add(r.p) : chosen.delete(r.p);
					drawPeople();
				}, `${on}/${rows.length}명`);
				head.indeterminate = on > 0 && on < rows.length;
				const inner = box.createDiv({ cls: "mimic-checks mimic-export-group" });
				for (const r of rows) {
					checkRow(inner, [r.p.name.trim(), r.p.handle ? "@" + r.p.handle : ""].filter(Boolean).join(" ") || "(이름 없음)", chosen.has(r.p), (v) => {
						v ? chosen.add(r.p) : chosen.delete(r.p);
						drawPeople();
					}, r.label);
				}
			}
			if (!any) peopleBox.createDiv({ cls: "mimic-check-desc", text: "고른 탭에 등록한 사람이 없습니다." });
		};
		for (const { id, label } of BUNDLE_PARTS) {
			checkRow(what, label, parts.has(id), (v) => {
				if (v) parts.add(id);
				else parts.delete(id);
				if (id === "people") drawPeople();
			}, hint[id]);
			if (id === "people") peopleBox = what.createDiv({ cls: "mimic-checks mimic-export-people" });
		}
		drawPeople();
		const build = async () => {
			if (!name.trim() || !pick.size || !parts.size) {
				new Notice("이름, 담을 탭, 담을 것을 골라 주십시오.");
				return null;
			}
			if (parts.has("fonts") && !parts.has("looks")) new Notice("글꼴 파일은 겉모양과 함께 담을 때만 들어갑니다.");
			if (parts.has("people") && !chosen.size) new Notice("고른 사람이 없어서 사람 목록은 담지 않습니다.");
			const r = await this.plugin.buildBundle(name.trim(), SKINS.map((x) => x.id).filter((x) => pick.has(x)), BUNDLE_PARTS.map((x) => x.id).filter((x) => parts.has(x)), (p) => chosen.has(p));
			if (r.missing.length) new Notice(`담지 못한 글꼴: ${r.missing.join(", ")} (받는 쪽에 같은 글꼴이 있어야 보입니다)`, 8000);
			return r.bundle;
		};
		new Setting(contentEl)
			.setDesc("공유하기는 기기의 공유 창을 엽니다. 컴퓨터는 파일로 내려받고, 공유 창이 없는 폰은 볼트에 저장하고 글꼴 뺀 내용을 클립보드에 복사합니다.")
			.addButton((b) => b.setButtonText("볼트에 저장").onClick(async () => {
				const bundle = await build();
				if (!bundle) return;
				const path = await this.plugin.saveBundle(bundle);
				this.close();
				new Notice(`저장했습니다: ${path}`);
			}))
			.addButton((b) => b.setButtonText("공유하기").setCta().onClick(async () => {
				const bundle = await build();
				if (!bundle) return;
				const r = await this.plugin.shareBundle(bundle);
				if (r.how === "cancelled") return;
				this.close();
				if (r.how === "downloaded") new Notice(`내려받았습니다: ${this.plugin.bundleFileName(bundle)}`);
				if (r.how === "saved") {
					new Notice(`이 기기에서는 공유 창을 열 수 없어 볼트에 저장했습니다: ${r.path}${r.copied ? "\n글꼴을 뺀 내용은 클립보드에도 복사했습니다. 메신저에 붙여 넣으면 받는 쪽에서 '붙여넣기로 가져오기'로 쓸 수 있습니다." : ""}`, 12000);
				}
			}));
	}

	onClose() {
		this.contentEl.empty();
	}
}

/** 가져오기: 파일 고르기(볼트 안·기기) → 든 것 중 가져올 것 고르기 */
class ImportModal extends Modal {
	constructor(app: App, private plugin: Mimic, private after: () => void) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText("가져오기");
		this.chooseFile();
	}

	private chooseFile() {
		const { contentEl } = this;
		contentEl.empty();
		new Setting(contentEl)
			.setName("기기에서 고르기")
			.setDesc(`폰·컴퓨터에 받아 둔 .json 파일을 바로 고릅니다. 여러 개를 한 번에 골라도 됩니다. 테마는 ${THEME_FOLDER} 폴더에 파일로 들어갑니다.`)
			.addButton((b) => b.setButtonText("파일 고르기").setCta().onClick(async () => {
				const list = await pickFiles(".json,application/json");
				if (list.length === 1) this.open_(await list[0].text(), list[0].name);
				else if (list.length > 1) await this.importMany(await Promise.all(list.map(async (f) => ({ text: await f.text(), name: f.name }))));
			}));
		let pasted = "";
		const paste = new Setting(contentEl)
			.setName("붙여넣기로 가져오기")
			.setDesc("메신저 등으로 받은 내용을 붙여 넣습니다.")
			.setClass("mimic-template")
			.setClass("mimic-paste");
		paste.addTextArea((t) => t.setPlaceholder('{"type": "mimic-theme", ...}').onChange((v) => (pasted = v)));
		paste.addButton((b) => b.setButtonText("읽기").onClick(() => {
			if (pasted.trim()) this.open_(pasted, "붙여넣기");
		}));
		const files = this.app.vault.getFiles()
			.filter((f) => f.extension.toLowerCase() === "json")
			.sort((a, b) => Number(b.path.startsWith(THEME_FOLDER + "/")) - Number(a.path.startsWith(THEME_FOLDER + "/")) || a.path.localeCompare(b.path));
		new Setting(contentEl).setName("볼트 안 파일").setHeading();
		if (!files.length) {
			contentEl.createEl("p", { cls: "setting-item-description", text: "볼트에 .json 파일이 없습니다." });
			return;
		}
		contentEl.createEl("p", { cls: "setting-item-description", text: "체크한 파일을 한 번에 가져오거나 지웁니다. 여러 개는 겉모양·글꼴·사람만 가져오고, 하나만 고르면 틀·시간 형식까지 골라 가져올 수 있습니다." });
		const pick = new Set<TFile>();
		const list = contentEl.createDiv({ cls: "mimic-checks mimic-file-list" });
		let all: HTMLInputElement | null = null;
		let go: any, del: any;
		const sync = () => {
			go?.setDisabled(!pick.size);
			del?.setDisabled(!pick.size);
			if (all) {
				all.checked = pick.size === files.length;
				all.indeterminate = pick.size > 0 && pick.size < files.length;
			}
		};
		const boxes: HTMLInputElement[] = [];
		if (files.length > 1) {
			all = checkRow(list, "모두", false, (v) => {
				for (const f of files) v ? pick.add(f) : pick.delete(f);
				for (const cb of boxes) cb.checked = v;
				sync();
			});
		}
		for (const f of files) {
			const dir = f.parent?.path && f.parent.path !== "/" ? f.parent.path : "";
			boxes.push(checkRow(list, f.name, false, (v) => {
				v ? pick.add(f) : pick.delete(f);
				sync();
			}, dir));
		}
		new Setting(contentEl)
			.addButton((b) => {
				del = b;
				b.setButtonText("삭제").setWarning().setDisabled(true).onClick(() => {
					const chosen = files.filter((f) => pick.has(f));
					if (!chosen.length) return;
					const names = chosen.map((f) => f.name);
					new ConfirmModal(this.app, "파일 삭제", `${names.slice(0, 5).join(", ")}${names.length > 5 ? ` 외 ${names.length - 5}개` : ""}를 휴지통으로 옮깁니다. ${THEME_FOLDER} 폴더의 테마 파일이면 테마 목록에서도 빠지고, 그 테마를 쓰던 탭은 지금 모양 그대로 '사용자 설정'이 됩니다.`, "삭제", async () => {
						const gone = chosen.filter((f) => this.plugin.themes.some((t) => t.id === f.path)).map((f) => f.path);
						for (const f of chosen) await this.plugin.trashFile(f);
						await this.plugin.syncThemes({ gone });
						const themes = gone.length;
						await this.plugin.saveSettings();
						this.after();
						new Notice(`파일 ${chosen.length}개를 지웠습니다.${themes ? ` 테마 목록에서도 ${themes}개를 뺐습니다.` : ""}`);
						this.chooseFile();
					}).open();
				});
			})
			.addButton((b) => {
				go = b;
				b.setButtonText("가져오기").setCta().setDisabled(true).onClick(async () => {
					const chosen = files.filter((f) => pick.has(f));
					if (chosen.length === 1) this.open_(await this.app.vault.read(chosen[0]), chosen[0].name, chosen[0].path);
					else if (chosen.length > 1) await this.importMany(await Promise.all(chosen.map(async (f) => ({ text: await this.app.vault.read(f), name: f.name, path: f.path }))));
				});
			});
	}

	/** 여러 파일을 한 번에: 파일마다 든 것을 다 가져옴. path는 볼트 안 파일일 때 */
	private async importMany(list: { text: string; name: string; path?: string }[]) {
		const themes: string[] = [];
		const bad: string[] = [];
		let people = 0, fonts = 0;
		for (const { text, name, path } of list) {
			const b = this.plugin.readBundleText(text, name);
			if (!b) {
				bad.push(name);
				continue;
			}
			// 여러 개를 한 번에 가져올 땐 겉모양·글꼴·사람만 (틀·시간 형식·적용할 곳은 지금 것을 바꾸므로 하나씩 가져올 때 고름)
			const r = await this.plugin.importBundle(b, { name, path }, bundleParts(b).filter((p) => p === "looks" || p === "fonts" || p === "people"));
			if (r.theme) themes.push(r.theme.name);
			people += r.people;
			fonts += r.fonts;
		}
		await this.plugin.saveSettings();
		this.close();
		this.after();
		const done: string[] = [];
		if (themes.length) done.push(`테마 ${themes.length}개`);
		if (fonts) done.push(`글꼴 ${fonts}개`);
		if (people) done.push(`사람 ${people}명`);
		if (themes.length) done.push(`테마 파일은 ${THEME_FOLDER} 폴더에`);
		new Notice(`${done.length ? `가져왔습니다: ${done.join(", ")}` : "가져온 것이 없습니다."}${bad.length ? `
미믹 파일이 아니라 건너뜀: ${bad.join(", ")}` : ""}`, bad.length ? 8000 : 4000);
	}

	/** 파일에 든 것을 보여 주고 고르게 함. path는 볼트 안 파일일 때 */
	open_(text: string, fileName: string, path?: string) {
		const b = this.plugin.readBundleText(text, fileName);
		if (!b) {
			new Notice("미믹 파일이 아니거나 든 것이 없습니다.");
			return;
		}
		const { contentEl } = this;
		contentEl.empty();
		const has = bundleParts(b);
		// 지금 것을 바꾸는 틀·시간 형식은 처음엔 꺼 둠
		const parts = new Set<BundlePart>(has.filter((p) => p !== "templates" && p !== "clocks"));
		contentEl.createEl("p", { text: `${b.name} (${fileName})` });
		contentEl.createEl("p", { cls: "setting-item-description", text: "가져올 것을 고릅니다. 끄면 그것은 가져오지 않습니다." });
		const list = contentEl.createDiv({ cls: "mimic-checks" });
		const tabsOf = (o: Partial<Record<Skin, unknown>>) => SKINS.filter(({ id }) => o[id] !== undefined).map(({ label }) => label).join(", ");
		const who = SKINS.flatMap(({ id }) => b.people[id] ?? []).map((p) => p.name);
		const desc: Record<BundlePart, string> = {
			looks: `${tabsOf(b.looks)} · ${THEME_FOLDER} 폴더에 테마 파일로 들어갑니다. 담긴 글꼴·사진은 각 폴더에 따로 풀고 테마에는 그 경로만 적습니다`,
			fonts: `${Object.values(b.fonts).map((f) => f.name).join(", ")} · ${FONT_FOLDER} 폴더에 풀고 테마가 그 글꼴을 씁니다 (겉모양과 함께일 때만)`,
			people: `${[...new Set(who)].slice(0, 6).join(", ")}${new Set(who).size > 6 ? " 외" : ""} · 이름이 같은 사람은 바뀝니다`,
			templates: `${tabsOf(b.templates)} · 켜면 지금 틀을 이것으로 바꿉니다`,
			clocks: `${tabsOf(b.clocks)} · 켜면 지금 형식을 이것으로 바꿉니다`,
			memoScope: `${b.memoScope?.length ?? 0}곳 · 지금 목록에 더해집니다`,
		};
		for (const { id, label } of BUNDLE_PARTS) if (has.includes(id)) checkRow(list, label, parts.has(id), (v) => (v ? parts.add(id) : parts.delete(id)), desc[id]);
		if (has.includes("looks") && has.includes("people")) {
			contentEl.createEl("p", { cls: "setting-item-description", text: "겉모양과 사람을 함께 가져오면 사람은 테마에 붙어서, 그 테마를 고를 때 사람 목록에 더해집니다. 사람만 가져오면 바로 이 파일 이름의 그룹으로 들어갑니다." });
		}
		new Setting(contentEl)
			.addButton((x) => x.setButtonText("뒤로").onClick(() => this.chooseFile()))
			.addButton((x) => x.setButtonText("가져오기").setCta().onClick(async () => {
				if (!parts.size) {
					new Notice("가져올 것을 골라 주십시오.");
					return;
				}
				const r = await this.plugin.importBundle(b, { name: fileName, path }, [...parts]);
				await this.plugin.saveSettings();
				this.close();
				this.after();
				const done: string[] = [];
				if (r.theme) done.push(`테마 ${r.theme.name} (${r.theme.file})`);
				if (r.fonts) done.push(`글꼴 ${r.fonts}개`);
				if (r.people) done.push(`사람 ${r.people}명`);
				for (const p of ["templates", "clocks", "memoScope"] as const) if (parts.has(p)) done.push(BUNDLE_PARTS.find((x) => x.id === p)!.label);
				new Notice(`가져왔습니다: ${done.join(", ")}`);
			}));
	}

	onClose() {
		this.contentEl.empty();
	}
}

Mimic.SettingTabForTest = MimicSettingTab;
