// 사람 그룹: 볼트의 사람 폴더에 그룹마다 .json 파일 하나.
// 노트처럼 볼트 파일이라 기기끼리 동기화됨. 사람을 읽고 쓰는 길은 여기 하나로 모음
import type { Skin } from "./parse";
import { Person, cleanPeople, personId } from "./themes";

export const PEOPLE_FOLDER = "mimic-people";
export const PEOPLE_MARK = "mimic-people";
/** 그룹이 하나도 없을 때 사람을 넣는 그룹 (옛 설정 속 사람도 여기로 옮김) */
export const DEFAULT_GROUP = "기본";
export const PEOPLE_SKINS: Skin[] = ["kakao", "eta", "twitter", "memo"];

export interface PeopleGroup {
	name: string; // 파일 이름 (확장자 빼고). 탐색기에서 파일 이름을 바꾸면 그룹 이름도 바뀜
	path: string;
	people: Partial<Record<Skin, Person[]>>;
}

/** 같은 사람인지 볼 때 쓰는 이름 (트위터 @는 있든 없든 같은 사람) */
export const personKey = (name: string) => name.trim().replace(/^@/, "");

export function groupPath(name: string): string {
	return `${PEOPLE_FOLDER}/${name}.json`;
}

export function isPeoplePath(path: string): boolean {
	return path.startsWith(PEOPLE_FOLDER + "/") && /\.json$/i.test(path) && !path.slice(PEOPLE_FOLDER.length + 1).includes("/");
}

/** 그룹 파일 읽기. 미믹 사람 파일이 아니면 null */
export function readGroupText(text: string, path: string): PeopleGroup | null {
	let o: any;
	try {
		o = JSON.parse(text);
	} catch {
		return null;
	}
	if (!o || o.type !== PEOPLE_MARK) return null;
	const people: PeopleGroup["people"] = {};
	for (const s of PEOPLE_SKINS) {
		const list = cleanPeople(o.people?.[s], s);
		if (list.length) people[s] = list;
	}
	return { name: path.replace(/^.*\//, "").replace(/\.json$/i, ""), path, people };
}

export function groupText(g: PeopleGroup): string {
	const people: PeopleGroup["people"] = {};
	for (const s of PEOPLE_SKINS) if (g.people[s]?.length) people[s] = g.people[s];
	return JSON.stringify({ type: PEOPLE_MARK, version: 1, people }, null, "\t");
}

/** 그룹 순서: 이름 순 (숫자는 크기대로). 같은 이름이 여러 그룹에 있으면 앞 그룹이 쓰임 */
export const groupOrder = (a: PeopleGroup, b: PeopleGroup) => a.name.localeCompare(b.name, "ko", { numeric: true });

/** 플러그인이 볼트에 하는 일 (테스트에서는 가짜로 바꿔 끼움) */
export interface PeopleIO {
	list(): Promise<{ path: string; text: string }[]>;
	write(path: string, text: string): Promise<void>; // 없으면 만들고 있으면 덮어씀
	rename(from: string, to: string): Promise<void>;
	remove(path: string): Promise<void>;
	exists(path: string): boolean;
}

export class PeopleStore {
	groups: PeopleGroup[] = [];
	/** 경로마다 마지막으로 읽거나 쓴 글자. 내가 쓴 파일이 바뀌었다는 알림은 이걸로 걸러 냄 */
	private known = new Map<string, string>();
	private queue: Promise<void> = Promise.resolve();

	constructor(private io: PeopleIO) {}

	async load() {
		const groups: PeopleGroup[] = [];
		this.known.clear();
		for (const f of await this.io.list()) {
			const g = readGroupText(f.text, f.path);
			if (!g) continue;
			groups.push(g);
			this.known.set(f.path, f.text);
		}
		this.groups = groups.sort(groupOrder);
	}

	/** 파일이 바뀌었다는 알림: 내가 쓴 그대로면 무시, 아니면(다른 기기·직접 고침) 다시 읽고 true */
	async changed(path: string, text: string | null): Promise<boolean> {
		if (text !== null && this.known.get(path) === text) return false;
		if (text === null && !this.known.has(path)) return false;
		await this.load();
		return true;
	}

	/** 이 탭에서 쓰는 사람 전부 (같은 이름은 앞 그룹 것만) */
	list(skin: Skin): Person[] {
		const seen = new Set<string>();
		const out: Person[] = [];
		for (const g of this.groups) {
			for (const p of g.people[skin] ?? []) {
				const k = personId(p);
				if (!k || seen.has(k)) continue;
				seen.add(k);
				out.push(p);
			}
		}
		return out;
	}

	/** 이름이나 아이디로 찾기 (트위터는 아이디가 먼저) */
	find(skin: Skin, name: string): Person | undefined {
		const want = personKey(name);
		if (!want) return undefined;
		const list = this.list(skin);
		return list.find((p) => personKey(p.handle ?? "") === want) ?? list.find((p) => personKey(p.name) === want);
	}

	/** 앞 그룹에 같은 이름이 있어서 이 사람은 안 쓰이는지 */
	shadowed(skin: Skin, g: PeopleGroup, p: Person): PeopleGroup | null {
		const k = personId(p);
		if (!k) return null;
		for (const x of this.groups) {
			if (x === g) return null;
			if (x.people[skin]?.some((q) => personId(q) === k)) return x;
		}
		return null;
	}

	group(name: string): PeopleGroup | undefined {
		return this.groups.find((g) => g.name === name);
	}

	/** 그룹 파일에 지금 내용 쓰기 (차례대로) */
	save(g: PeopleGroup): Promise<void> {
		const text = groupText(g);
		const run = async () => {
			if (this.known.get(g.path) === text) return;
			this.known.set(g.path, text);
			await this.io.write(g.path, text);
		};
		this.queue = this.queue.then(run, run);
		return this.queue;
	}

	/** 새 그룹 (이름이 겹치면 번호) */
	async addGroup(name: string): Promise<PeopleGroup> {
		const base = safeGroupName(name);
		let n = base;
		for (let i = 2; this.group(n) || this.io.exists(groupPath(n)); i++) n = `${base} ${i}`;
		const g: PeopleGroup = { name: n, path: groupPath(n), people: {} };
		this.groups.push(g);
		this.groups.sort(groupOrder);
		await this.save(g);
		return g;
	}

	/** 이름 그대로 찾고, 없으면 만듦 */
	async ensureGroup(name: string): Promise<PeopleGroup> {
		return this.group(safeGroupName(name)) ?? this.addGroup(name);
	}

	async renameGroup(g: PeopleGroup, name: string): Promise<boolean> {
		const n = safeGroupName(name);
		if (n === g.name) return true;
		if (this.group(n) || this.io.exists(groupPath(n))) return false;
		await this.queue;
		const from = g.path;
		g.name = n;
		g.path = groupPath(n);
		const text = this.known.get(from);
		this.known.delete(from);
		if (text !== undefined) this.known.set(g.path, text);
		this.groups.sort(groupOrder);
		await this.io.rename(from, g.path);
		return true;
	}

	async removeGroup(g: PeopleGroup) {
		await this.queue;
		this.groups = this.groups.filter((x) => x !== g);
		this.known.delete(g.path);
		await this.io.remove(g.path);
	}

	/**
	 * 사람 들이기: 어느 그룹에든 같은 이름이 있으면 그 자리에서 바꾸고, 없던 사람은 into 그룹 끝에 붙임
	 * (into 그룹이 없으면 만듦)
	 */
	async merge(skin: Skin, add: Person[], into: string) {
		const touched = new Set<PeopleGroup>();
		for (const p of add) {
			const k = personId(p);
			if (!k) continue;
			let done = false;
			for (const g of this.groups) {
				const list = g.people[skin];
				const i = list?.findIndex((q) => personId(q) === k) ?? -1;
				if (i >= 0) {
					list![i] = { ...p };
					touched.add(g);
					done = true;
					break;
				}
			}
			if (done) continue;
			const g = await this.ensureGroup(into);
			(g.people[skin] ??= []).push({ ...p });
			touched.add(g);
		}
		for (const g of touched) await this.save(g);
	}
}

/** 파일 이름으로 못 쓰는 글자를 뺀 그룹 이름 */
export function safeGroupName(name: string): string {
	return name.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || DEFAULT_GROUP;
}
