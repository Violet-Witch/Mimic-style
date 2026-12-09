// 테스트용 가짜 obsidian 모듈 (화면 없이 플러그인 연결만 봄)
export class TFile {
	name: string;
	basename: string;
	extension: string;
	constructor(public path: string, public data: string | Uint8Array = "") {
		this.name = path.replace(/^.*\//, "");
		this.extension = this.name.includes(".") ? this.name.replace(/^.*\./, "") : "";
		this.basename = this.name.replace(/\.[^.]+$/, "");
	}
}
export class TAbstractFile {}
export class TFolder {}
export class TextComponent {}
export const Platform = { isDesktopApp: true, isMobile: false };
export class Plugin {
	data: any = null;
	processors: Record<string, (source: string, el: any, ctx: any) => void> = {};
	postProcessors: any[] = [];
	commands: any[] = [];
	constructor(public app: any) {}
	async loadData() { return this.data; }
	async saveData(d: any) { this.data = JSON.parse(JSON.stringify(d)); }
	addSettingTab() {}
	registerMarkdownCodeBlockProcessor(lang: string, fn: any) { this.processors[lang] = fn; }
	registerMarkdownPostProcessor(fn: any) { this.postProcessors.push(fn); }
	addCommand(c: any) { this.commands.push(c); }
	ribbon: any[] = [];
	addRibbonIcon(icon: string, title: string, cb: any) { this.ribbon.push({ icon, title, cb }); }
}
export const icons: Record<string, string> = {};
export function addIcon(id: string, svg: string) { icons[id] = svg; }
export const notices: string[] = [];
export class Notice { constructor(m: string) { notices.push(m); } }
/** 설정 화면 흉내: 그려진 이름·설명·드롭다운 값만 적어 둠 */
export class FakeEl {
	children: FakeEl[] = [];
	text = "";
	cls = "";
	onclick: any = null;
	scrollTop = 0;
	constructor(public tag = "div") {}
	empty() { this.children = []; }
	createDiv(o: any = {}) { return this.createEl("div", o); }
	createSpan(o: any = {}) { return this.createEl("span", o); }
	style: any = {};
	checked = false;
	onchange: any = null;
	createEl(tag: string, o: any = {}) { const e = new FakeEl(tag); e.text = o.text ?? ""; e.cls = o.cls ?? ""; this.children.push(e); return e; }
	addClass(c: string) { this.cls += " " + c; }
	setText(t: string) { this.text = t; }
	get all(): FakeEl[] { return [this, ...this.children.flatMap((c) => c.all)]; }
}
export class PluginSettingTab { containerEl = new FakeEl(); constructor(public app: any, public plugin: any) {} }
export const drawn: any[] = [];
const comp = (row: any, kind: string) => {
	const c: any = { kind, options: [] as [string, string][], value: undefined, change: null, click: null };
	const self: any = new Proxy(c, { get: (t, k) => {
		if (k in t) return t[k];
		if (k === "addOption") return (v: string, l: string) => { t.options.push([v, l]); return self; };
		if (k === "setValue") return (v: any) => { t.value = v; return self; };
		if (k === "onChange") return (f: any) => { t.change = f; return self; };
		if (k === "onClick") return (f: any) => { t.click = f; return self; };
		if (k === "setButtonText") return (v: string) => { t.text = v; return self; };
		if (k === "inputEl") return { focus() {} };
		return () => self;
	} });
	row.parts.push(c);
	return self;
};
export class Setting {
	name = ""; desc = ""; parts: any[] = []; heading = false;
	constructor(public el: any) { drawn.push(this); }
	setName(n: string) { this.name = n; return this; }
	setDesc(d: string) { this.desc = d; return this; }
	setHeading() { this.heading = true; return this; }
	setClass() { return this; }
	addDropdown(f: any) { f(comp(this, "dropdown")); return this; }
	addToggle(f: any) { f(comp(this, "toggle")); return this; }
	addText(f: any) { f(comp(this, "text")); return this; }
	addTextArea(f: any) { f(comp(this, "textarea")); return this; }
	addColorPicker(f: any) { f(comp(this, "color")); return this; }
	addButton(f: any) { f(comp(this, "button")); return this; }
	addExtraButton(f: any) { f(comp(this, "extra")); return this; }
}
export const opened: any[] = [];
export class Modal { titleEl = new FakeEl(); contentEl = new FakeEl(); modalEl = new FakeEl(); constructor(public app: any) {} open() { opened.push(this); (this as any).onOpen?.(); } close() {} }
export function normalizePath(p: string) { return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "") || "/"; }
export class MarkdownView {
	cursor: any = null;
	focused = false;
	constructor(public containerEl: any = { contains: () => true }, public mode = "source", public text = "") {}
	getMode() { return this.mode; }
	get editor() {
		const v = this;
		return {
			getValue: () => v.text,
			lineCount: () => v.text.split("\n").length,
			setCursor: (c: any) => { v.cursor = c; },
			focus: () => { v.focused = true; },
		};
	}
}
export type Editor = any;
export type App = any;
export type MarkdownPostProcessorContext = any;

/** 볼트에 파일 몇 개만 있는 척. files: 경로 또는 [경로, 내용] */
export function fakeApp(files: (string | [string, string | Uint8Array])[], views: MarkdownView[] = []) {
	const all = files.map((f) => (typeof f === "string" ? new TFile(f) : new TFile(f[0], f[1])));
	const folders = new Set<string>();
	return {
		files: all,
		vault: {
			configDir: ".obsidian",
			adapter: {
				exists: async (p: string) => all.some((f) => f.path === p || f.path.startsWith(p + "/")),
				read: async (p: string) => String(all.find((f) => f.path === p)?.data ?? ""),
				list: async (dir: string) => ({ files: all.filter((f) => f.path.startsWith(dir + "/") && !f.path.slice(dir.length + 1).includes("/")).map((f) => f.path), folders: [] }),
			},
			getAbstractFileByPath: (p: string) => all.find((f) => f.path === p) ?? (folders.has(p) || all.some((f) => f.path.startsWith(p + "/")) ? { path: p } : null),
			getResourcePath: (f: TFile) => "app://vault/" + f.path,
			getFiles: () => all,
			read: async (f: TFile) => String(f.data),
			readBinary: async (f: TFile) => (typeof f.data === "string" ? new TextEncoder().encode(f.data) : f.data).buffer,
			create: async (p: string, d: string) => { all.push(new TFile(p, d)); },
			createBinary: async (p: string, d: ArrayBuffer) => { all.push(new TFile(p, new Uint8Array(d))); },
			createFolder: async (p: string) => { folders.add(p); },
			modify: async (f: TFile, d: string) => { f.data = d; },
			rename: async (f: TFile, to: string) => { const n = new TFile(to, f.data); all.splice(all.indexOf(f), 1, n); },
			trash: async (f: TFile) => { all.splice(all.indexOf(f), 1); },
		},
		metadataCache: {
			getFirstLinkpathDest: (link: string) =>
				all.find((f) => f.path === link || f.name === link || f.basename === link) ?? null,
		},
		workspace: { getLeavesOfType: () => views.map((view) => ({ view })) },
	};
}

/** 한 줄짜리 가짜 편집기 */
export function fakeEditor(text: string, ch = text.length) {
	let doc = text;
	let cur = ch;
	return {
		getCursor: () => ({ line: 0, ch: cur }),
		getLine: () => doc.split("\n")[0],
		replaceSelection: (s: string) => { doc = doc.slice(0, cur) + s + doc.slice(cur); cur += s.length; },
		get text() { return doc; },
	};
}
