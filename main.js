"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  DEFAULT_COLORS: () => DEFAULT_COLORS,
  FONT_FOLDER: () => FONT_FOLDER,
  ICON_ID: () => ICON_ID,
  ICON_SVG: () => ICON_SVG,
  PRESETS: () => PRESETS,
  THANKS: () => THANKS,
  THEME_FOLDER: () => THEME_FOLDER,
  default: () => Mimic,
  defaultColor: () => defaultColor,
  defaults: () => defaults,
  insertText: () => insertText,
  isMimicData: () => isMimicData,
  loadSettings: () => loadSettings,
  looksDark: () => looksDark,
  scopeSummary: () => scopeSummary,
  toggleScope: () => toggleScope
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");

// src/parse.ts
var KEYWORDS = {
  \uC88B\uC544\uC694: "like",
  \uACF5\uAC10: "like",
  \uCD94\uCC9C: "like",
  \uD558\uD2B8: "like",
  \uB9C8\uC74C: "like",
  \uB313\uAE00: "comment",
  \uB2F5\uAE00: "comment",
  \uB2F5\uC7A5: "comment",
  \uC778\uC6A9: "quote",
  \uB9AC\uD2B8\uC717: "repost",
  \uB9AC\uD3EC\uC2A4\uD2B8: "repost",
  \uC7AC\uAC8C\uC2DC: "repost",
  \uC54C\uD2F0: "repost",
  \uC2A4\uD06C\uB7A9: "scrap",
  \uC870\uD68C: "view",
  \uC870\uD68C\uC218: "view",
  \uBE44\uCD94: "dislike",
  \uBE44\uCD94\uCC9C: "dislike",
  \uBD81\uB9C8\uD06C: "bookmark",
  \uC800\uC7A5: "bookmark"
};
function parseCounts(line) {
  const m = /^\+(.*)$/.exec(line.trim());
  if (!m) return null;
  const words = m[1].trim().split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const kind = KEYWORDS[w];
    const next = words[i + 1];
    const nextIsValue = next !== void 0 && !(next in KEYWORDS);
    if (kind) {
      if (nextIsValue) {
        out.push({ key: w, kind, value: next });
        i++;
      }
    } else if (nextIsValue) {
      out.push({ key: w, kind: "text", value: next });
      i++;
    }
  }
  return out;
}
var DIVIDER = /^-{1,3}$/;
var BRACKET = /^\[(.+)\]$/;
var TIME_TAIL = /\s*\(((?:오전|오후|AM|PM|am|pm)?\s*\d{1,2}:\d{2})\)\s*$/;
var SPEAKER = /^([^:]{1,20}?)\s*:(?:\s(.*)|)$/;
function takeTime(s) {
  const m = TIME_TAIL.exec(s);
  return m ? { text: s.slice(0, m.index), time: m[1].trim() } : { text: s, time: "" };
}
function parseKakao(src) {
  const out = [];
  let last = null;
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
      last = { kind: "msg", name, mine: name === "\uB098", lines: [text], time };
      out.push(last);
      continue;
    }
    if (last) {
      const { text, time } = takeTime(t);
      last.lines.push(text);
      if (time) last.time = time;
      continue;
    }
    out.push({ kind: "notice", text: t });
  }
  return out;
}
var WRITER = /^글쓴이\s*:\s?/;
function boardComment(s) {
  const writer = WRITER.test(s);
  return { text: writer ? s.replace(WRITER, "") : s, writer, counts: [], replies: [] };
}
function parseBoard(src) {
  const post = { title: "", body: [], counts: [], comments: [] };
  const lines = src.split("\n").map((l) => l.replace(/\r$/, ""));
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const t = BRACKET.exec(lines[i]?.trim() ?? "");
  if (t) {
    post.title = t[1].trim();
    i++;
  }
  let inComments = false;
  let lastItem = post;
  let lastTop = null;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const tr = line.trim();
    if (!inComments) {
      if (DIVIDER.test(tr)) {
        inComments = true;
        continue;
      }
      const c2 = parseCounts(tr);
      if (c2) {
        post.counts = c2;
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
      else post.comments.push(lastTop = r);
      lastItem = r;
      continue;
    }
    lastTop = boardComment(tr);
    post.comments.push(lastTop);
    lastItem = lastTop;
  }
  while (post.body.length && !post.body[0].trim()) post.body.shift();
  while (post.body.length && !post.body[post.body.length - 1].trim()) post.body.pop();
  return post;
}
function parseWho(s) {
  const m = /^(.*?)\s*@(\S+)$/.exec(s.trim());
  if (m) return { name: m[1].trim() || m[2], handle: m[2] };
  return { name: s.trim(), handle: "" };
}
function parseTwitter(src) {
  const th = { main: null, replies: [] };
  let cur = null;
  let inReplies = false;
  const start = (who) => {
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
      const tw = cur;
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
      cur.counts = c;
      continue;
    }
    if (!cur) {
      if (!tr) continue;
      start({ name: "", handle: "" });
    }
    cur.body.push(line);
  }
  const trim = (a) => {
    while (a.length && !a[0].trim()) a.shift();
    while (a.length && !a[a.length - 1].trim()) a.pop();
  };
  for (const tw of [th.main, ...th.replies]) if (tw) {
    trim(tw.body);
    if (tw.quote) trim(tw.quote.body);
  }
  return th;
}
function bodyStart(lines) {
  if (lines[0]?.trim() !== "---") return 0;
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === "---") return i + 1;
  return 0;
}
function parseMemo(lines) {
  const out = [];
  for (let i = bodyStart(lines); i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    const q = /^>\s?(.*)$/.exec(t);
    if (q) {
      const start = i;
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        body.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      i--;
      let name2 = null;
      const sp2 = SPEAKER.exec(body[0] ?? "");
      if (sp2) {
        name2 = sp2[1].trim();
        body[0] = sp2[2] ?? "";
      }
      while (body.length && !body[0].trim()) body.shift();
      while (body.length && !body[body.length - 1].trim()) body.pop();
      out.push({ kind: "memo", name: name2 === "\uB098" ? null : name2, lines: body, line: start, end: i });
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
    out.push({ kind: "msg", name: name === "\uB098" ? null : name, text, time, line: i });
  }
  return out;
}
var BLOCK_SKINS = [
  { id: "kakao", label: "\uCE74\uD1A1" },
  { id: "eta", label: "\uC5D0\uD0C0" },
  { id: "dc", label: "\uB514\uC528" },
  { id: "twitter", label: "\uD2B8\uC704\uD130" }
];
var SKINS = [...BLOCK_SKINS, { id: "memo", label: "\uC0AC\uACFC\uC758 \uBA54\uBAA8\uC7A5" }];
var TEMPLATES = {
  kakao: "[{\uB0A0\uC9DC}]\n\uC774\uB984: \uB0B4\uC6A9 ({\uC2DC\uAC04})\n\uB098: \uB0B4\uC6A9 ({\uC2DC\uAC04})",
  eta: "[\uC81C\uBAA9]\n\uBCF8\uBB38\n+ \uACF5\uAC10  \uB313\uAE00  \uC2A4\uD06C\uB7A9 \n-\n\uB313\uAE00\n+ \uACF5\uAC10 \n\u3134\uB300\uB313\uAE00\n\uB313\uAE00",
  dc: "[\uC81C\uBAA9]\n\uBCF8\uBB38\n+ \uCD94\uCC9C  \uBE44\uCD94  \uC870\uD68C \n-\n\uB313\uAE00\n\u3134\uB300\uB313\uAE00\n\uB313\uAE00",
  twitter: "[\uC774\uB984 @\uC544\uC774\uB514]\n\uBCF8\uBB38\n> [\uC774\uB984 @\uC544\uC774\uB514]\n> \uC778\uC6A9\uB0B4\uC6A9\n+ \uB313\uAE00  \uC778\uC6A9  \uC88B\uC544\uC694 \n-\n[\uC774\uB984 @\uC544\uC774\uB514]\n\uB313\uAE00\n+ \uC88B\uC544\uC694 ",
  memo: "[{\uB0A0\uC9DC}]\n\uB108: \uB0B4\uC6A9\n\uB0B4\uC6A9\n> \uBA54\uBAA8 \uB0B4\uC6A9"
};
var blockName = (s) => `mimic-${s}`;
var DAYS = ["\uC77C\uC694\uC77C", "\uC6D4\uC694\uC77C", "\uD654\uC694\uC77C", "\uC218\uC694\uC77C", "\uBAA9\uC694\uC77C", "\uAE08\uC694\uC77C", "\uD1A0\uC694\uC77C"];
function formatDate(d) {
  return `${d.getFullYear()}\uB144 ${d.getMonth() + 1}\uC6D4 ${d.getDate()}\uC77C ${DAYS[d.getDay()]}`;
}
function formatTime(d, clock) {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  if (clock === "24") return `${String(h).padStart(2, "0")}:${m}`;
  return `${h < 12 ? "\uC624\uC804" : "\uC624\uD6C4"} ${h % 12 === 0 ? 12 : h % 12}:${m}`;
}
function fillTemplate(t, now, clock) {
  return t.split("{\uB0A0\uC9DC}").join(formatDate(now)).split("{\uC2DC\uAC04}").join(formatTime(now, clock));
}
function templateInsert(s, own, now, clock) {
  const body = fillTemplate(own.replace(/\s+$/, "") || TEMPLATES[s], now, clock);
  return s === "memo" ? body + "\n" : "```" + blockName(s) + "\n" + body + "\n```\n";
}
function findBlockLine(lines, name, source) {
  const want = source.replace(/\s+$/, "");
  let firstByName = null;
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(`{3,}|~{3,})\s*(\S+)\s*$/.exec(lines[i]);
    if (!m || m[2] !== name) continue;
    if (firstByName === null) firstByName = i;
    const body = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim().startsWith(m[1])) break;
      body.push(lines[j]);
    }
    if (body.join("\n").replace(/\s+$/, "") === want) return i;
  }
  return firstByName;
}

// src/render.ts
function el(parent, tag, cls = "", text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== void 0) e.textContent = text;
  parent?.appendChild(e);
  return e;
}
var SVG_NS = "http://www.w3.org/2000/svg";
function svg(parent, cls, inner, fill = false) {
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
var ICONS = {
  like: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  comment: '<path d="M4 5h16v11H9l-5 4z"/>',
  quote: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  repost: '<path d="M7 7h10l-3-3M17 17H7l3 3"/><path d="M17 7v5M7 17v-5"/>',
  scrap: '<path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z"/>',
  view: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  dislike: '<path d="M7 4h9l3 8h-6l1 6-2 2-5-8V4z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>'
};
var THUMB_UP = '<path d="M7 11v9H3.5v-9z"/><path d="M7 11l3.6-7c1.5 0 2.6 1.1 2.3 2.6L12.4 10h6a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 17.2 20H7"/>';
var PERSON = '<circle cx="12" cy="9.2" r="4.2"/><path d="M3.6 22.5c.6-5 4.1-8 8.4-8s7.8 3 8.4 8z"/>';
function avatar(parent, cls, url) {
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
function textBlock(parent, cls, lines) {
  return el(parent, "div", cls, lines.join("\n"));
}
function countRow(parent, cls, counts, icons = {}) {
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
function renderKakao(items, ctx) {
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
    const showTime = !!it.time && !(sameAsNext && next.kind === "msg" && (next.time === it.time || !next.time));
    const row = el(root, "div", `mimic-kakao-row ${it.mine ? "is-mine" : "is-other"}${sameAsPrev ? " is-cont" : " is-first"}`);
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
function fakeIp(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `${1 + h % 223}.${(h >>> 8) % 256}`;
}
function etaComment(parent, c, label, reply, ctx) {
  const box = el(parent, "div", `mimic-eta-comment${reply ? " is-reply" : ""}`);
  if (reply) svg(box, "mimic-eta-reply-arrow", '<path d="M6 4v8h12M14 8l4 4-4 4"/>');
  const inner = el(box, "div", "mimic-eta-comment-inner");
  const head = el(inner, "div", "mimic-eta-comment-head");
  avatar(head, "mimic-eta-avatar is-small", ctx.avatar(label));
  el(head, "span", `mimic-eta-name${c.writer ? " is-writer" : ""}`, label);
  textBlock(inner, "mimic-eta-comment-text", [c.text]);
  countRow(inner, "mimic-eta-counts is-small", c.counts, { like: THUMB_UP });
}
function renderEta(p, ctx) {
  const root = el(null, "div", "mimic mimic-eta");
  const head = el(root, "div", "mimic-eta-head");
  avatar(head, "mimic-eta-avatar", ctx.avatar("\uC775\uBA85"));
  el(head, "span", "mimic-eta-name", "\uC775\uBA85");
  if (p.title) el(root, "div", "mimic-eta-title", p.title);
  if (p.body.length) textBlock(root, "mimic-eta-body", p.body);
  countRow(root, "mimic-eta-counts", p.counts, { like: THUMB_UP });
  if (p.comments.length) {
    const list = el(root, "div", "mimic-eta-comments");
    let n = 0;
    const label = (c) => c.writer ? "\uC775\uBA85(\uAE00\uC4F4\uC774)" : `\uC775\uBA85${++n}`;
    for (const c of p.comments) {
      etaComment(list, c, label(c), false, ctx);
      for (const r of c.replies) etaComment(list, r, label(r), true, ctx);
    }
  }
  return root;
}
function dcComment(parent, c, reply) {
  const box = el(parent, "div", `mimic-dc-comment${reply ? " is-reply" : ""}`);
  const head = el(box, "div", "mimic-dc-comment-head");
  el(head, "span", "mimic-dc-nick", "\u3147\u3147");
  el(head, "span", "mimic-dc-ip", `(${fakeIp(c.text)})`);
  if (c.writer) el(head, "span", "mimic-dc-writer", "\uAE00\uC4F4\uC774");
  textBlock(box, "mimic-dc-comment-text", [c.text]);
  countRow(box, "mimic-dc-counts is-small", c.counts);
}
function renderDc(p, _ctx) {
  const root = el(null, "div", "mimic mimic-dc");
  const top = el(root, "div", "mimic-dc-top");
  el(top, "div", "mimic-dc-title", p.title || " ");
  const meta = el(top, "div", "mimic-dc-meta");
  el(meta, "span", "mimic-dc-nick", "\u3147\u3147");
  el(meta, "span", "mimic-dc-ip", `(${fakeIp(p.title + p.body.join(""))})`);
  const view = p.counts.find((c) => c.kind === "view");
  if (view) el(meta, "span", "mimic-dc-view", `\uC870\uD68C ${view.value}`);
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
    el(list, "div", "mimic-dc-comments-head", `\uC804\uCCB4 \uB313\uAE00 ${total}\uAC1C`);
    for (const c of p.comments) {
      dcComment(list, c, false);
      for (const r of c.replies) dcComment(list, r, true);
    }
  }
  return root;
}
function whoAvatar(who, ctx) {
  return who.handle && ctx.avatar("@" + who.handle) || who.handle && ctx.avatar(who.handle) || who.name && ctx.avatar(who.name) || null;
}
function whoLine(parent, who) {
  const line = el(parent, "div", "mimic-tw-who");
  if (who.name) el(line, "span", "mimic-tw-name", who.name);
  if (who.handle) el(line, "span", "mimic-tw-handle", "@" + who.handle);
}
function tweet(parent, tw, main, ctx) {
  const box = el(parent, "div", `mimic-tw-tweet${main ? " is-main" : " is-reply"}`);
  avatar(box, "mimic-tw-avatar", whoAvatar(tw.who, ctx));
  const col = el(box, "div", "mimic-tw-col");
  whoLine(col, tw.who);
  if (tw.body.length) textBlock(col, "mimic-tw-body", tw.body);
  if (tw.quote) {
    const q = el(col, "div", "mimic-tw-quote");
    if (tw.quote.who) {
      const qh = el(q, "div", "mimic-tw-quote-head");
      avatar(qh, "mimic-tw-avatar is-tiny", whoAvatar(tw.quote.who, ctx));
      whoLine(qh, tw.quote.who);
    }
    if (tw.quote.body.length) textBlock(q, "mimic-tw-quote-body", tw.quote.body);
  }
  countRow(col, "mimic-tw-counts", tw.counts);
}
function renderTwitter(th, ctx) {
  const root = el(null, "div", "mimic mimic-twitter");
  if (th.main) tweet(root, th.main, true, ctx);
  for (const r of th.replies) tweet(root, r, false, ctx);
  return root;
}
function renderMemo(items, prev, ctx, look) {
  const root = el(null, "div", "mimic mimic-memo");
  const who = (it) => it && it.kind !== "date" ? it.name ?? "\0\uB098" : null;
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
    if (!mine && look.showOthers) {
      if (first) avatar(row, "mimic-memo-avatar", ctx.avatar(it.name));
      else el(row, "div", "mimic-memo-avatar-space");
    }
    const col = el(row, "div", "mimic-memo-col");
    if (!mine && look.showOthers && first) el(col, "div", "mimic-memo-name", it.name);
    if (it.kind === "memo") {
      const box = el(col, "div", "mimic-memo-note");
      textBlock(box, "mimic-memo-note-text", it.lines);
      el(col, "div", "mimic-memo-shared", "\uAE00\uC774 \uACF5\uC720\uB418\uC5C8\uC2B5\uB2C8\uB2E4");
    } else {
      const line = el(col, "div", "mimic-memo-line");
      const b = textBlock(line, "mimic-memo-bubble", [it.text]);
      const color = !mine ? look.people?.[it.name] : void 0;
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
function textOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#111111";
  const n = parseInt(m[1], 16);
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin(n >> 8 & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? "#111111" : "#ffffff";
}
function frame(skin, card, look) {
  const wrap = el(null, "div", `mimic-block mimic-block-${skin}`);
  if (look.mode === "light") wrap.classList.add("is-light");
  if (look.mode === "dark") wrap.classList.add("is-dark");
  if (look.transparent) wrap.classList.add("is-transparent");
  if (skin === "kakao" && look.bubble === "outline") wrap.classList.add("is-outline");
  if (skin === "memo") wrap.classList.add(`is-${look.bubble || "round"}`);
  if (look.bg) card.style.setProperty("--mimic-bg-user", look.bg);
  if (look.font) card.style.setProperty("--mimic-font", look.font);
  const pre = skin === "kakao" ? "--mk" : skin === "memo" ? "--mm" : "";
  if (pre && look.mine) {
    card.style.setProperty(`${pre}-mine`, look.mine);
    card.style.setProperty(`${pre}-mine-text`, textOn(look.mine));
    card.style.setProperty(`${pre}-mine-line`, look.mine);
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
  if (skin === "memo" && look.rule) card.style.setProperty("--mm-rule", look.rule);
  else if (skin === "memo" && look.memo) {
    const toward = textOn(look.memo) === "#111111" ? "#000000" : "#ffffff";
    card.style.setProperty("--mm-rule", `color-mix(in srgb, ${look.memo} 82%, ${toward})`);
  }
  wrap.appendChild(card);
  return wrap;
}
function renderBlock(skin, source, ctx, look = {}) {
  const wrap = frame(skin, render(skin, source, ctx), look);
  el(wrap, "pre", "mimic-raw", source.replace(/\n$/, ""));
  return wrap;
}
function renderMemoSection(items, prev, ctx, look = {}) {
  return frame("memo", renderMemo(items, prev, ctx, look), look);
}
function render(skin, source, ctx) {
  switch (skin) {
    case "kakao":
      return renderKakao(parseKakao(source), ctx);
    case "eta":
      return renderEta(parseBoard(source), ctx);
    case "dc":
      return renderDc(parseBoard(source), ctx);
    case "twitter":
      return renderTwitter(parseTwitter(source), ctx);
  }
}

// src/themes.ts
function defaultLook(skin) {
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
    showOthers: false
  };
}
var STR = ["font", "bg", "css", "avatar", "bubble", "mine", "other", "memo", "rule"];
function cleanLook(skin, raw) {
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
function themeLabel(t) {
  return t.file ? `${t.name} (${t.file})` : t.name;
}
var THEME_MARK = "mimic-theme";
function themeFileText(name, skins) {
  return JSON.stringify({ type: THEME_MARK, version: 1, name, skins }, null, 2);
}
function readThemeFile(text, fileName, skins, id) {
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!o || o.type !== THEME_MARK || typeof o.skins !== "object" || !o.skins) return null;
  const t = { id, name: typeof o.name === "string" && o.name.trim() ? o.name.trim() : fileName.replace(/\.json$/i, ""), file: fileName, skins: {} };
  for (const s of skins) if (o.skins[s]) t.skins[s] = cleanLook(s, o.skins[s]);
  return Object.keys(t.skins).length ? t : null;
}
var MIMIC_GOTHIC = `"Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", sans-serif`;
function fileFamily(path) {
  let h = 2166136261;
  for (const ch of path) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `mimic-f-${h.toString(36)}`;
}
var quote = (name) => `"${name.replace(/["\\\n;{}]/g, "")}"`;
function fontCss(font) {
  if (!font) return "";
  if (font === "@mimic") return MIMIC_GOTHIC;
  if (font.startsWith("file:")) return `"${fileFamily(font.slice(5))}", var(--font-text, sans-serif)`;
  if (font.startsWith("name:")) return `${quote(font.slice(5))}, var(--font-text, sans-serif)`;
  return "";
}
var FONT_EXT = /\.(ttf|otf|woff2?)$/i;
function scopeCss(skin, css) {
  const body = css.replace(/<\/?style/gi, "");
  if (!body.trim()) return "";
  let depth = 0;
  for (const ch of body.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "")) {
    if (ch === "{") depth++;
    else if (ch === "}" && --depth < 0) return null;
  }
  if (depth !== 0 || /@import/i.test(body)) return null;
  return `.mimic-block.mimic-block-${skin} {
${body}
}`;
}

// src/main.ts
var THEME_FOLDER = "mimic-themes";
var ICON_ID = "mimic-box";
var ICON_SVG = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13V8.5A3 3 0 0 1 6 5.5h12a3 3 0 0 1 3 3V13"/><path d="M3 13h18v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M6.9 13l1.3 2.2 1.3-2.2M14.5 13l1.3 2.2 1.3-2.2"/><rect x="8" y="9.3" width="1.8" height="1.8" fill="currentColor" stroke="none"/><rect x="14.2" y="9.3" width="1.8" height="1.8" fill="currentColor" stroke="none"/><path d="M12 5.5c0-1.3.4-2.4 1.3-3.3"/></g>`;
var THANKS = "\uC288\uD06C\uB9BC / \uC288\uC96C / \uB0B4 3\uBC88 \uC790\uC544 / \uBCF4\uB77C\uAD34\uBB3C";
var FONT_FOLDER = "fonts";
var skinDefaults = (skin) => ({ look: defaultLook(skin), theme: "system", template: "", clock: "12", people: [] });
var PRESETS = [
  { id: "system", label: "\uC2DC\uC2A4\uD15C" },
  { id: "light", label: "\uB77C\uC774\uD2B8" },
  { id: "dark", label: "\uB2E4\uD06C" }
];
var isPreset = (id) => id === "system" || id === "light" || id === "dark";
var COLOR_KEYS = ["bg", "mine", "other", "memo", "rule"];
var noColors = (l) => COLOR_KEYS.every((k) => !l[k]);
var presetOf = (l) => noColors(l) ? l.mode : "custom";
function defaults() {
  const skins = {};
  for (const { id } of SKINS) skins[id] = skinDefaults(id);
  return { tab: "kakao", skins, themes: [], memoScope: [] };
}
var people = (raw) => Array.isArray(raw) ? raw.filter((p) => p && typeof p === "object").map((p) => ({ name: String(p.name ?? ""), image: String(p.image ?? ""), color: String(p.color ?? "") })) : [];
function loadSettings(saved) {
  const s = defaults();
  if (!saved || typeof saved !== "object") return s;
  if (saved.tab === "all" || SKINS.some(({ id }) => id === saved.tab)) s.tab = saved.tab;
  if (Array.isArray(saved.memoScope)) s.memoScope = saved.memoScope.filter((x) => typeof x === "string");
  if (Array.isArray(saved.themes)) {
    for (const t of saved.themes) {
      if (!t || typeof t.id !== "string" || typeof t.name !== "string") continue;
      const skins = {};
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
      if (k.theme === "") k.theme = presetOf(k.look);
      else if (!isPreset(k.theme) && k.theme !== "custom" && !s.themes.some((t) => t.id === k.theme && t.skins[id])) k.theme = "custom";
      k.template = typeof old.template === "string" ? old.template : "";
      k.clock = old.clock === "24" ? "24" : "12";
      k.people = people(old.people);
      continue;
    }
    const l = k.look;
    if (saved.mode === "light" || saved.mode === "dark") l.mode = saved.mode;
    if (typeof old.bg === "string") l.bg = old.bg;
    else if (typeof saved.bg?.[id] === "string") l.bg = saved.bg[id];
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
function isMimicData(o) {
  if (!o || typeof o !== "object") return false;
  if (o.skins && typeof o.skins === "object" && ["kakao", "eta", "dc", "twitter"].some((k) => k in o.skins)) return true;
  return "kakaoBubble" in o || "profiles" in o && "bg" in o;
}
function toggleScope(list, path, on) {
  const rest = list.filter((x) => x.replace(/\/$/, "") !== path);
  return on ? [...rest, path] : rest;
}
function scopeSummary(list) {
  const files = list.filter((x) => /\.md$/i.test(x.trim())).length;
  const folders = list.filter((x) => x.trim() && !/\.md$/i.test(x.trim())).length;
  const parts = [];
  if (folders) parts.push(`\uD3F4\uB354 ${folders}\uAC1C`);
  if (files) parts.push(`\uD30C\uC77C ${files}\uAC1C`);
  return parts.length ? parts.join(", ") : "\uACE0\uB978 \uACF3 \uC5C6\uC74C";
}
var newId = () => Math.random().toString(36).slice(2, 10);
var Mimic = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.installedFonts = [];
    // 컴퓨터에 설치된 글꼴 (불러왔을 때만)
    this.styleEl = null;
    this.loadedFonts = /* @__PURE__ */ new Set();
    this.memoCache = null;
  }
  async onload() {
    this.settings = loadSettings(await this.loadData() ?? await this.oldData());
    this.addSettingTab(new MimicSettingTab(this.app, this));
    (0, import_obsidian.addIcon)(ICON_ID, ICON_SVG);
    this.addRibbonIcon(ICON_ID, "\uBBF8\uBBF9 \uC124\uC815", () => this.openSettings());
    if (typeof document !== "undefined" && document.head) {
      this.styleEl = document.createElement("style");
      this.styleEl.id = "mimic-user-css";
      document.head.appendChild(this.styleEl);
    }
    this.updateCss();
    void this.loadFonts();
    for (const { id, label } of BLOCK_SKINS) {
      this.registerMarkdownCodeBlockProcessor(blockName(id), (source, el2, ctx) => {
        const block = renderBlock(id, source, { avatar: (key) => this.avatarUrl(id, key, ctx.sourcePath) }, this.look(id));
        block.querySelector(".mimic-raw")?.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.editBlock(el2, ctx, id, source);
        });
        el2.appendChild(block);
      });
      this.addCommand({
        id: `insert-${id}`,
        name: `${label} \uD2C0 \uB123\uAE30`,
        editorCallback: (editor) => insertText(editor, this.template(id))
      });
    }
    this.registerMarkdownPostProcessor((el2, ctx) => this.memoSection(el2, ctx));
    this.addCommand({
      id: "insert-memo",
      name: "\uC0AC\uACFC\uC758 \uBA54\uBAA8\uC7A5 \uD2C0 \uB123\uAE30",
      editorCallback: (editor) => insertText(editor, this.template("memo"))
    });
  }
  openSettings() {
    const setting = this.app.setting;
    setting?.open();
    setting?.openTabById(this.manifest?.id ?? "mimic-style");
  }
  /**
   * 1.4.0까지는 id가 mimic이라 설정이 plugins/mimic/data.json에 있었음. 새 폴더에 설정이 없을 때 한 번 읽어 옴.
   * 같은 id를 쓰는 남의 플러그인 설정일 수 있어서, 미믹 설정 모양일 때만 씀
   */
  async oldData() {
    try {
      const vault = this.app.vault;
      const path = (0, import_obsidian.normalizePath)(`${vault.configDir ?? ".obsidian"}/plugins/mimic/data.json`);
      if (!await vault.adapter?.exists(path)) return null;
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
  template(skin, now = /* @__PURE__ */ new Date()) {
    const k = this.settings.skins[skin];
    return templateInsert(skin, k.template, now, k.clock);
  }
  look(skin) {
    const k = this.settings.skins[skin];
    const l = k.look;
    const people2 = {};
    for (const p of k.people) if (p.name.trim() && p.color) people2[p.name.trim()] = p.color;
    return {
      mode: l.mode,
      font: fontCss(l.font),
      bg: l.bg,
      transparent: l.transparent,
      bubble: l.bubble,
      mine: l.mine,
      other: l.other,
      memo: l.memo,
      rule: l.rule,
      showOthers: l.showOthers,
      people: people2
    };
  }
  inMemoScope(path) {
    return this.settings.memoScope.some((raw) => {
      const p = (0, import_obsidian.normalizePath)(raw.trim()).replace(/\/$/, "");
      if (!p || p === "/") return false;
      return path === p || path === p + ".md" || path.startsWith(p + "/");
    });
  }
  memoItems(text) {
    if (this.memoCache?.text !== text) this.memoCache = { text, items: parseMemo(text.split("\n")) };
    return this.memoCache.items;
  }
  memoSection(el2, ctx) {
    if (!this.inMemoScope(ctx.sourcePath)) return;
    const info = ctx.getSectionInfo(el2);
    if (!info) return;
    const items = this.memoItems(info.text);
    const mine = items.filter((it) => it.line >= info.lineStart && it.line <= info.lineEnd);
    if (!mine.length) return;
    let prev = null;
    for (const it of items) if (it.line < info.lineStart) prev = it;
    el2.empty();
    el2.appendChild(renderMemoSection(mine, prev, { avatar: (key) => this.avatarUrl("memo", key, ctx.sourcePath) }, this.look("memo")));
  }
  /** 블록이 들어 있는 편집 화면을 찾아 블록 첫 줄(``` 다음 줄)로 커서 */
  editBlock(el2, ctx, skin, source) {
    const view = this.app.workspace.getLeavesOfType("markdown").map((l) => l.view).find((v) => v instanceof import_obsidian.MarkdownView && v.containerEl.contains(el2));
    if (!view || view.getMode() !== "source") return;
    const editor = view.editor;
    let start = ctx.getSectionInfo(el2)?.lineStart ?? null;
    if (start === null) start = findBlockLine(editor.getValue().split("\n"), blockName(skin), source);
    if (start === null) return;
    const line = Math.min(start + 1, editor.lineCount() - 1);
    editor.setCursor({ line, ch: 0 });
    editor.focus();
  }
  /** 사진 주소: 그 탭에 등록한 사람(트위터는 @ 있든 없든) → 없으면 그 탭의 기본 프로필 사진 → 없으면 null(사람 모양) */
  avatarUrl(skin, key, sourcePath) {
    const k = this.settings.skins[skin];
    const norm = (s) => s.trim().replace(/^@/, "");
    const want = norm(key);
    const own = want && skin !== "eta" ? k.people.find((p) => norm(p.name) === want)?.image ?? "" : "";
    return own && this.imageUrl(own, sourcePath) || this.imageUrl(k.look.avatar, sourcePath);
  }
  imageUrl(raw, sourcePath = "") {
    if (!raw.trim()) return null;
    if (raw.startsWith("data:")) return raw;
    const file = this.imageFile(raw, sourcePath);
    return file ? this.app.vault.getResourcePath(file) : null;
  }
  imageFile(raw, sourcePath = "") {
    const link = raw.trim().replace(/^!?\[\[/, "").replace(/\]\]$/, "").split("|")[0].trim();
    if (!link) return null;
    const direct = this.app.vault.getAbstractFileByPath(link);
    if (direct instanceof import_obsidian.TFile) return direct;
    return this.app.metadataCache.getFirstLinkpathDest(link, sourcePath);
  }
  // ── 추가 CSS·글꼴 ───────────────────────────────────
  /** 탭마다 추가 CSS를 그 탭 짤 안으로 감싸서 한 군데에. 괄호가 안 맞는 것은 뺌 */
  updateCss() {
    const bad = [];
    const parts = [];
    for (const { id } of SKINS) {
      const css = scopeCss(id, this.settings.skins[id].look.css);
      if (css === null) bad.push(id);
      else if (css) parts.push(css);
    }
    if (this.styleEl) this.styleEl.textContent = parts.join("\n");
    return bad;
  }
  fontFiles() {
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(FONT_FOLDER + "/") && FONT_EXT.test(f.name)).sort((a, b) => a.path.localeCompare(b.path));
  }
  /** 탭에서 고른 볼트 글꼴 파일을 읽어 둠 (한 번만) */
  async loadFonts() {
    for (const { id } of SKINS) {
      const f = this.settings.skins[id].look.font;
      if (!f.startsWith("file:")) continue;
      const path = f.slice(5);
      if (this.loadedFonts.has(path)) continue;
      const file = this.app.vault.getAbstractFileByPath(path);
      if (!(file instanceof import_obsidian.TFile)) continue;
      try {
        const face = new FontFace(fileFamily(path), await this.app.vault.readBinary(file));
        await face.load();
        document.fonts.add(face);
        this.loadedFonts.add(path);
      } catch (e) {
        console.error("[\uBBF8\uBBF9] \uAE00\uAF34\uC744 \uC77D\uC9C0 \uBABB\uD568", path, e);
      }
    }
  }
  /** 컴퓨터에 설치된 글꼴 목록 (컴퓨터판만. 처음 한 번 권한을 물음) */
  async loadInstalledFonts() {
    const q = window.queryLocalFonts;
    if (typeof q !== "function") return false;
    try {
      const list = await q.call(window);
      this.installedFonts = [...new Set(list.map((f) => f.family))].sort((a, b) => a.localeCompare(b, "ko"));
      return true;
    } catch (e) {
      console.error("[\uBBF8\uBBF9] \uC124\uCE58\uB41C \uAE00\uAF34 \uBAA9\uB85D\uC744 \uBABB \uBC1B\uC74C", e);
      return false;
    }
  }
  // ── 테마 ───────────────────────────────────────────
  themesFor(skin) {
    const list = this.settings.themes.filter((t) => t.skins[skin]);
    return [...list.filter((t) => !t.file), ...list.filter((t) => t.file)];
  }
  /**
   * 겉모양 값 하나 바꾸기. 색을 바꾸면 '사용자 설정'.
   * 글꼴·모양 같은 건 시스템·라이트·다크면 그대로 두고, 저장한 테마를 쓰던 중이면 '사용자 설정'
   */
  setLook(skin, key, value) {
    const k = this.settings.skins[skin];
    if (k.look[key] === value) return;
    k.look[key] = value;
    if (COLOR_KEYS.includes(key)) {
      k.theme = presetOf(k.look) !== "custom" && (isPreset(k.theme) || k.theme === "custom") ? k.look.mode : "custom";
    } else if (!isPreset(k.theme)) k.theme = "custom";
  }
  /** 시스템·라이트·다크: 그 밝기의 기본색으로(직접 고른 색만 지움) / 저장한 테마: 그 모양 그대로 */
  applyTheme(skin, id) {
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
    k.look = { ...t.skins[skin] };
    k.theme = id;
  }
  /** 탭 초기화: 모양·색·글꼴·추가 CSS·틀·시간 형식. 사람 목록·적용할 곳·저장한 테마는 남김 */
  resetSkin(skin) {
    const k = this.settings.skins[skin];
    k.look = defaultLook(skin);
    k.theme = "system";
    k.template = "";
    k.clock = "12";
  }
  /** 지금 탭 모양을 이름 붙여 저장. 같은 이름의 내 테마가 있으면 그 테마에 이 탭 모양을 넣거나 바꿈 */
  saveTheme(skin, name) {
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
  deleteTheme(skin, id) {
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
  importThemeText(text, fileName) {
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
  async importThemeFile(file) {
    return this.importThemeText(await this.app.vault.read(file), file.name);
  }
  /** 고른 탭들의 지금 모양을 파일 하나로. 기본 프로필 사진은 파일 안에 그림째 담음 */
  async exportTheme(name, skins) {
    const out = {};
    for (const s of skins) {
      const l = { ...this.settings.skins[s].look };
      if (l.avatar && !l.avatar.startsWith("data:")) l.avatar = await this.dataUrl(l.avatar) ?? "";
      out[s] = l;
    }
    const safe = name.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "\uD14C\uB9C8";
    if (!this.app.vault.getAbstractFileByPath(THEME_FOLDER)) await this.app.vault.createFolder(THEME_FOLDER);
    let path = (0, import_obsidian.normalizePath)(`${THEME_FOLDER}/${safe}.json`);
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = (0, import_obsidian.normalizePath)(`${THEME_FOLDER}/${safe} ${n}.json`);
    await this.app.vault.create(path, themeFileText(name, out));
    return path;
  }
  async dataUrl(raw) {
    const file = this.imageFile(raw);
    if (!file) return null;
    const bytes = new Uint8Array(await this.app.vault.readBinary(file));
    let bin = "";
    for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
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
      if (v instanceof import_obsidian.MarkdownView) v.previewMode?.rerender(true);
    }
  }
};
function insertText(editor, text) {
  const cur = editor.getCursor();
  const before = editor.getLine(cur.line).slice(0, cur.ch);
  editor.replaceSelection((before.trim() ? "\n" : "") + text);
}
var DEFAULT_COLORS = {
  light: {
    kakao: { bg: "#bacee0", mine: "#fee500", other: "#ffffff" },
    eta: { bg: "#ffffff" },
    dc: { bg: "#ffffff" },
    twitter: { bg: "#ffffff" },
    memo: { bg: "#f4f1ea", mine: "#ffd84d", other: "#ffffff", memo: "#fff6bf", rule: "#e2d383" }
  },
  dark: {
    kakao: { bg: "#2a2d31", mine: "#fee500", other: "#3b3f45" },
    eta: { bg: "#1c1c1e" },
    dc: { bg: "#1e1f22" },
    twitter: { bg: "#000000" },
    memo: { bg: "#1f1f1f", mine: "#ffd84d", other: "#333335", memo: "#3d3826", rule: "#6b6349" }
  }
};
function looksDark(mode) {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return typeof document !== "undefined" && !!document.body?.classList?.contains("theme-dark");
}
function defaultColor(skin, key, mode) {
  return DEFAULT_COLORS[looksDark(mode) ? "dark" : "light"][skin][key] ?? "#ffffff";
}
var MimicSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.typingFont = false;
    this.save = () => this.plugin.saveSettings();
  }
  display() {
    const { containerEl } = this;
    const s = this.plugin.settings;
    const top = containerEl.scrollTop;
    containerEl.empty();
    const bar = containerEl.createDiv({ cls: "mimic-tabs" });
    for (const { id, label } of [{ id: "all", label: "\uC804\uCCB4" }, ...SKINS]) {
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
  async set(skins, key, value, redraw = false) {
    const before = skins.map((x) => this.plugin.settings.skins[x].theme).join();
    for (const x of skins) this.plugin.setLook(x, key, value);
    await this.save();
    if (redraw || before !== skins.map((x) => this.plugin.settings.skins[x].theme).join()) this.display();
  }
  /** 테마 칸: 시스템·라이트·다크·저장한 테마·사용자 설정 */
  themeSetting(el2, skins) {
    const pl = this.plugin;
    const values = skins.map((x) => pl.settings.skins[x].theme);
    const same = values.every((v) => v === values[0]);
    const themes = skins.length === 1 ? pl.themesFor(skins[0]) : pl.settings.themes.filter((t) => skins.some((x) => t.skins[x]));
    const row = new import_obsidian.Setting(el2).setName("\uD14C\uB9C8").addDropdown((d) => {
      for (const p of PRESETS) d.addOption(p.id, p.label);
      for (const t of themes) d.addOption(t.id, themeLabel(t));
      d.addOption("custom", "\uC0AC\uC6A9\uC790 \uC124\uC815");
      if (!same) d.addOption("@mixed", "\uD0ED\uB9C8\uB2E4 \uB2E4\uB984");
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
      row.addExtraButton((b) => b.setIcon("save").setTooltip("\uD14C\uB9C8 \uC800\uC7A5").onClick(() => {
        const cur = pl.settings.themes.find((t2) => t2.id === k.theme && !t2.file);
        new NameModal(this.app, "\uD14C\uB9C8 \uC800\uC7A5", cur?.name ?? "", async (name) => {
          pl.saveTheme(skin, name);
          await this.save();
          this.display();
        }).open();
      }));
      const t = pl.settings.themes.find((x) => x.id === k.theme);
      if (t) {
        row.addExtraButton((b) => b.setIcon("trash").setTooltip("\uC774 \uD0ED\uC5D0\uC11C \uD14C\uB9C8 \uC0AD\uC81C").onClick(async () => {
          pl.deleteTheme(skin, t.id);
          await this.save();
          this.display();
        }));
      }
    }
    const buttons = new import_obsidian.Setting(el2).setDesc(`\uAC00\uC838\uC624\uAE30\uB294 \uBCFC\uD2B8 \uC548 .json \uD14C\uB9C8 \uD30C\uC77C\uC744 \uACE0\uB985\uB2C8\uB2E4. \uB0B4\uBCF4\uB0B4\uAE30\uB294 ${THEME_FOLDER} \uD3F4\uB354\uC5D0 \uC800\uC7A5\uD569\uB2C8\uB2E4.`).addButton((b) => b.setButtonText("\uAC00\uC838\uC624\uAE30").onClick(() => new ImportModal(this.app, pl, () => this.display()).open())).addButton((b) => b.setButtonText("\uB0B4\uBCF4\uB0B4\uAE30").onClick(() => new ExportModal(this.app, pl, skins.length === 1 ? skins[0] : null).open()));
    if (skins.length > 1) {
      buttons.addButton((b) => b.setButtonText("\uCD08\uAE30\uD654").setWarning().onClick(() => new ResetModal(this.app, pl, async () => {
        this.typingFont = false;
        await this.save();
        this.display();
      }).open()));
    }
  }
  allTab(el2) {
    const pl = this.plugin;
    const all = SKINS.map((x) => x.id);
    el2.createEl("p", { cls: "setting-item-description", text: "\uC5EC\uAE30\uC11C \uBC14\uAFB8\uBA74 \uB2E4\uC12F \uD0ED\uC774 \uBAA8\uB450 \uAC19\uC740 \uAC12\uC73C\uB85C \uBC14\uB01D\uB2C8\uB2E4. \uADF8 \uB4A4\uC5D0 \uD0ED\uB9C8\uB2E4 \uB530\uB85C \uBC14\uAFC0 \uC218 \uC788\uC2B5\uB2C8\uB2E4." });
    this.themeSetting(el2, all);
    new import_obsidian.Setting(el2).setName("\uBAA8\uC591").setHeading();
    this.fontSetting(el2, all);
    const tr = all.map((x) => pl.settings.skins[x].look.transparent);
    new import_obsidian.Setting(el2).setName("\uBC30\uACBD \uC5C6\uC74C").addDropdown((d) => {
      d.addOption("off", "\uB054").addOption("on", "\uCF2C");
      if (!tr.every((v) => v === tr[0])) d.addOption("@mixed", "\uD0ED\uB9C8\uB2E4 \uB2E4\uB984");
      d.setValue(tr.every((v) => v === tr[0]) ? tr[0] ? "on" : "off" : "@mixed").onChange(async (v) => {
        if (v === "@mixed") return;
        await this.set(all, "transparent", v === "on", true);
      });
    });
    new import_obsidian.Setting(el2).setName("\uACE0\uB9C8\uC6B4 \uBD84\uB4E4").setDesc(THANKS).setHeading();
  }
  skinTab(el2, skin) {
    const pl = this.plugin;
    const k = pl.settings.skins[skin];
    const l = k.look;
    const one = [skin];
    this.themeSetting(el2, one);
    if (skin === "memo") {
      new import_obsidian.Setting(el2).setName("\uC801\uC6A9\uD560 \uACF3").setDesc(scopeSummary(pl.settings.memoScope)).addButton((b) => b.setButtonText("\uACE0\uB974\uAE30").onClick(() => new ScopeModal(this.app, pl, () => this.display()).open()));
    }
    new import_obsidian.Setting(el2).setName("\uBAA8\uC591").setHeading();
    this.fontSetting(el2, one);
    this.color(el2, skin, "\uBC30\uACBD\uC0C9", "bg");
    new import_obsidian.Setting(el2).setName("\uBC30\uACBD \uC5C6\uC74C").addToggle((t) => t.setValue(l.transparent).onChange((v) => this.set(one, "transparent", v)));
    if (skin === "kakao") {
      new import_obsidian.Setting(el2).setName("\uB9D0\uD48D\uC120 \uBAA8\uC591").addDropdown((d) => d.addOption("fill", "\uCC44\uC6C0").addOption("outline", "\uD14C\uB450\uB9AC\uB9CC").setValue(l.bubble).onChange((v) => this.set(one, "bubble", v)));
      this.color(el2, skin, "\uB0B4 \uB9D0\uD48D\uC120 \uC0C9", "mine");
      this.color(el2, skin, "\uC0C1\uB300 \uB9D0\uD48D\uC120 \uC0C9", "other");
    }
    if (skin === "memo") {
      new import_obsidian.Setting(el2).setName("\uB9D0\uD48D\uC120 \uBAA8\uC591").setDesc("\uBA54\uBAA8\uC7A5 \uC0C1\uC790\uB3C4 \uAC19\uC740 \uBAA8\uC591\uC744 \uB530\uB985\uB2C8\uB2E4.").addDropdown((d) => d.addOption("round", "\uAE30\uBCF8").addOption("outline", "\uD14C\uB450\uB9AC").addOption("folded", "\uC811\uD78C \uB124\uBAA8").setValue(l.bubble).onChange((v) => this.set(one, "bubble", v)));
      this.color(el2, skin, "\uB0B4 \uB9D0\uD48D\uC120 \uC0C9", "mine");
      this.color(el2, skin, "\uC0C1\uB300 \uB9D0\uD48D\uC120 \uAE30\uBCF8\uC0C9", "other");
      this.color(el2, skin, "\uBA54\uBAA8\uC7A5 \uC0C9", "memo");
      this.color(el2, skin, "\uBA54\uBAA8\uC7A5 \uC904 \uC0C9", "rule");
      new import_obsidian.Setting(el2).setName("\uC0C1\uB300 \uD504\uB85C\uD544\xB7\uC774\uB984 \uBCF4\uC774\uAE30").addToggle((t) => t.setValue(l.showOthers).onChange((v) => this.set(one, "showOthers", v)));
    }
    if (skin !== "dc") {
      const st = new import_obsidian.Setting(el2).setName("\uAE30\uBCF8 \uD504\uB85C\uD544 \uC0AC\uC9C4");
      const status = () => !l.avatar ? "\uC0AC\uB78C \uBAA8\uC591" : l.avatar.startsWith("data:") ? "\uD14C\uB9C8\uC5D0 \uB2F4\uAE34 \uADF8\uB9BC" : pl.imageFile(l.avatar) ? "\uC9C1\uC811 \uC120\uD0DD" : "\uD30C\uC77C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC74C";
      st.setDesc(status());
      st.addText((t) => t.setPlaceholder("\uC0AC\uC9C4/\uAE30\uBCF8.png").setValue(l.avatar.startsWith("data:") ? "" : l.avatar).onChange(async (v) => {
        await this.set(one, "avatar", v.trim());
        st.setDesc(status());
      }));
      st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("\uB418\uB3CC\uB9AC\uAE30").onClick(() => this.set(one, "avatar", "", true)));
    }
    const css = new import_obsidian.Setting(el2).setName("\uCD94\uAC00 CSS").setClass("mimic-template");
    const cssState = () => pl.updateCss().includes(skin) ? "\uAD04\uD638\uAC00 \uB9DE\uC9C0 \uC54A\uC544 \uC801\uC6A9\uD558\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4." : "\uC774 \uD0ED \uC9E4 \uC548\uC5D0\uB9CC \uC801\uC6A9\uB429\uB2C8\uB2E4.";
    css.setDesc(cssState());
    css.addTextArea((t) => {
      t.setPlaceholder(".mimic-person { color: pink; }").setValue(l.css).onChange(async (v) => {
        await this.set(one, "css", v);
        css.setDesc(cssState());
      });
    });
    new import_obsidian.Setting(el2).setName("\uD2C0").setHeading();
    if (skin === "kakao" || skin === "memo") {
      new import_obsidian.Setting(el2).setName("\uC2DC\uAC04 \uD615\uC2DD").addDropdown((d) => d.addOption("12", "12\uC2DC\uAC04 (\uC624\uD6C4 3:12)").addOption("24", "24\uC2DC\uAC04 (15:12)").setValue(k.clock).onChange(async (v) => {
        k.clock = v;
        await this.save();
      }));
    }
    const tpl = new import_obsidian.Setting(el2).setName("\uB0B4 \uD2C0").setDesc("{\uB0A0\uC9DC}, {\uC2DC\uAC04}\uC740 \uB123\uB294 \uC21C\uAC04\uC758 \uB0A0\uC9DC\uC640 \uC2DC\uAC04\uC73C\uB85C \uBC14\uB01D\uB2C8\uB2E4.").setClass("mimic-template");
    tpl.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("\uB418\uB3CC\uB9AC\uAE30").onClick(async () => {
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
    if (skin === "kakao" || skin === "twitter" || skin === "memo") {
      new import_obsidian.Setting(el2).setName(skin === "memo" ? "\uC0AC\uB78C" : "\uD504\uB85C\uD544 \uC0AC\uC9C4").setDesc(skin === "twitter" ? "\uC544\uC774\uB514(\uB610\uB294 \uC774\uB984)\uC640 \uBCFC\uD2B8 \uC548 \uC774\uBBF8\uC9C0 \uD30C\uC77C\uC744 \uC9DD\uC9C0\uC5B4 \uB461\uB2C8\uB2E4." : skin === "memo" ? "\uC774\uB984\uB9C8\uB2E4 \uB9D0\uD48D\uC120 \uC0C9\uACFC \uD504\uB85C\uD544 \uC0AC\uC9C4\uC744 \uC815\uD569\uB2C8\uB2E4." : "\uC774\uB984\uACFC \uBCFC\uD2B8 \uC548 \uC774\uBBF8\uC9C0 \uD30C\uC77C\uC744 \uC9DD\uC9C0\uC5B4 \uB461\uB2C8\uB2E4.").setHeading();
      k.people.forEach((p, i) => {
        const row = new import_obsidian.Setting(el2);
        const status = () => !p.image.trim() ? "" : pl.imageFile(p.image) ? "" : "\uC0AC\uC9C4 \uD30C\uC77C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC74C";
        row.setDesc(status());
        row.addText((t) => t.setPlaceholder(skin === "twitter" ? "@\uC544\uC774\uB514" : "\uC774\uB984").setValue(p.name).onChange(async (v) => {
          p.name = v;
          await this.save();
        }));
        if (skin === "memo") {
          row.addColorPicker((c) => c.setValue(p.color || defaultColor("memo", "other", k.look.mode)).onChange(async (v) => {
            p.color = v;
            await this.save();
          }));
        }
        row.addText((t) => t.setPlaceholder("\uC0AC\uC9C4/\uBBFC\uC9C0.png").setValue(p.image).onChange(async (v) => {
          p.image = v;
          row.setDesc(status());
          await this.save();
        }));
        row.addExtraButton((b) => b.setIcon("trash").setTooltip("\uC0AD\uC81C").onClick(async () => {
          k.people.splice(i, 1);
          await this.save();
          this.display();
        }));
      });
      new import_obsidian.Setting(el2).addButton((b) => b.setButtonText("\uCD94\uAC00").setCta().onClick(async () => {
        k.people.push({ name: "", image: "", color: "" });
        await this.save();
        this.display();
      }));
    }
  }
  fontSetting(el2, skins) {
    const pl = this.plugin;
    const values = skins.map((x) => pl.settings.skins[x].look.font);
    const same = values.every((v) => v === values[0]);
    const cur = same ? values[0] : "@mixed";
    const files = pl.fontFiles();
    const known = /* @__PURE__ */ new Set(["", "@mimic", ...files.map((f) => "file:" + f.path), ...pl.installedFonts.map((n) => "name:" + n)]);
    const st = new import_obsidian.Setting(el2).setName("\uAE00\uAF34").setDesc(`\uBCFC\uD2B8\uC758 ${FONT_FOLDER} \uD3F4\uB354\uC5D0 \uB123\uC740 \uAE00\uAF34 \uD30C\uC77C\uB3C4 \uBAA9\uB85D\uC5D0 \uB098\uC635\uB2C8\uB2E4.`).addDropdown((d) => {
      d.addOption("", "\uC2DC\uC2A4\uD15C");
      d.addOption("@mimic", "\uBBF8\uBBF9 \uACE0\uB515");
      for (const f of files) d.addOption("file:" + f.path, f.basename);
      for (const n of pl.installedFonts) d.addOption("name:" + n, n);
      for (const v of new Set(values)) if (!known.has(v)) d.addOption(v, v.replace(/^(name|file):/, ""));
      if (!same) d.addOption("@mixed", "\uD0ED\uB9C8\uB2E4 \uB2E4\uB984");
      d.addOption("@type", "\uC9C1\uC811 \uC785\uB825");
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
      st.addExtraButton((b) => b.setIcon("download").setTooltip("\uC124\uCE58\uB41C \uAE00\uAF34 \uBD88\uB7EC\uC624\uAE30").onClick(async () => {
        if (await pl.loadInstalledFonts()) this.display();
        else new import_obsidian.Notice("\uC124\uCE58\uB41C \uAE00\uAF34 \uBAA9\uB85D\uC744 \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.");
      }));
    }
    if (this.typingFont) {
      new import_obsidian.Setting(el2).setName("\uAE00\uAF34 \uC774\uB984").addText((t) => t.setPlaceholder("\uC608: Nanum Gothic").setValue(same && cur.startsWith("name:") ? cur.slice(5) : "").onChange(async (v) => {
        for (const x of skins) pl.setLook(x, "font", v.trim() ? "name:" + v.trim() : "");
        await this.save();
      }));
    }
  }
  /** 색 고르기 + 되돌리기 */
  color(el2, skin, name, key) {
    const l = this.plugin.settings.skins[skin].look;
    const fallback = defaultColor(skin, key, l.mode);
    const st = new import_obsidian.Setting(el2).setName(name).setDesc(l[key] ? "\uC9C1\uC811 \uC120\uD0DD" : "\uAE30\uBCF8");
    st.addColorPicker((c) => c.setValue(l[key] || fallback).onChange(async (v) => {
      st.setDesc("\uC9C1\uC811 \uC120\uD0DD");
      await this.set([skin], key, v);
    }));
    st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("\uB418\uB3CC\uB9AC\uAE30").onClick(() => this.set([skin], key, "", true)));
  }
};
var NameModal = class extends import_obsidian.Modal {
  constructor(app, title, value, done) {
    super(app);
    this.title = title;
    this.value = value;
    this.done = done;
  }
  onOpen() {
    this.titleEl.setText(this.title);
    let v = this.value;
    new import_obsidian.Setting(this.contentEl).setName("\uC774\uB984").addText((t) => {
      t.setValue(v).onChange((x) => v = x);
      t.inputEl.focus();
    });
    new import_obsidian.Setting(this.contentEl).addButton((b) => b.setButtonText("\uC800\uC7A5").setCta().onClick(() => {
      if (!v.trim()) return;
      this.close();
      this.done(v.trim());
    }));
  }
  onClose() {
    this.contentEl.empty();
  }
};
var ResetModal = class extends import_obsidian.Modal {
  constructor(app, plugin, after) {
    super(app);
    this.plugin = plugin;
    this.after = after;
  }
  onOpen() {
    this.titleEl.setText("\uCD08\uAE30\uD654");
    const { contentEl } = this;
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "\uACE0\uB978 \uD0ED\uC758 \uBAA8\uC591, \uC0C9, \uAE00\uAF34, \uCD94\uAC00 CSS, \uD2C0, \uC2DC\uAC04 \uD615\uC2DD\uC744 \uCC98\uC74C \uC0C1\uD0DC\uB85C \uB418\uB3CC\uB9BD\uB2C8\uB2E4. \uD504\uB85C\uD544 \uC0AC\uC9C4\xB7\uC0AC\uB78C \uBAA9\uB85D, \uC801\uC6A9\uD560 \uACF3, \uC800\uC7A5\uD55C \uD14C\uB9C8\uB294 \uB0A8\uC2B5\uB2C8\uB2E4."
    });
    const pick = /* @__PURE__ */ new Set();
    const list = contentEl.createDiv({ cls: "mimic-checks" });
    let go;
    for (const { id, label } of SKINS) {
      const row = list.createEl("label", { cls: "mimic-check" });
      const cb = row.createEl("input", { type: "checkbox" });
      row.createSpan({ text: label });
      cb.onchange = () => {
        if (cb.checked) pick.add(id);
        else pick.delete(id);
        go?.setDisabled(pick.size === 0);
      };
    }
    new import_obsidian.Setting(contentEl).addButton((b) => b.setButtonText("\uCDE8\uC18C").onClick(() => this.close())).addButton((b) => {
      go = b;
      b.setButtonText("\uCD08\uAE30\uD654").setWarning().setDisabled(true).onClick(() => {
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
};
var ScopeModal = class extends import_obsidian.Modal {
  constructor(app, plugin, after) {
    super(app);
    this.plugin = plugin;
    this.after = after;
    this.open_ = /* @__PURE__ */ new Set();
    this.query = "";
  }
  onOpen() {
    this.titleEl.setText("\uC801\uC6A9\uD560 \uACF3");
    this.modalEl.addClass("mimic-scope-modal");
    const search = this.contentEl.createEl("input", { type: "search", cls: "mimic-scope-search", attr: { placeholder: "\uD3F4\uB354\xB7\uB178\uD2B8 \uC774\uB984 \uCC3E\uAE30" } });
    search.addEventListener("input", () => {
      this.query = search.value.trim().toLowerCase();
      this.render();
    });
    this.listEl = this.contentEl.createDiv({ cls: "mimic-scope-list" });
    for (const p of this.plugin.settings.memoScope) {
      const parts = p.replace(/\/$/, "").split("/");
      for (let i = 1; i < parts.length; i++) this.open_.add(parts.slice(0, i).join("/"));
    }
    this.render();
  }
  kids(f) {
    return f.children.filter((c) => !c.name.startsWith(".") && (c instanceof import_obsidian.TFolder || c instanceof import_obsidian.TFile && c.extension === "md")).sort((a, b) => Number(b instanceof import_obsidian.TFolder) - Number(a instanceof import_obsidian.TFolder) || a.name.localeCompare(b.name, "ko", { numeric: true }));
  }
  chosen(path) {
    return this.plugin.settings.memoScope.some((x) => x.replace(/\/$/, "") === path);
  }
  async set(path, on) {
    const s = this.plugin.settings;
    s.memoScope = toggleScope(s.memoScope, path, on);
    await this.plugin.saveSettings();
    this.render();
  }
  render() {
    this.listEl.empty();
    if (this.query) {
      const hits = this.app.vault.getAllLoadedFiles().filter((f) => f.path !== "/" && !f.path.split("/").some((x) => x.startsWith("."))).filter((f) => f instanceof import_obsidian.TFolder || f instanceof import_obsidian.TFile && f.extension === "md").filter((f) => f.name.toLowerCase().includes(this.query)).sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
      if (!hits.length) this.listEl.createDiv({ cls: "mimic-scope-empty", text: "\uCC3E\uB294 \uD3F4\uB354\xB7\uB178\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." });
      for (const f of hits) this.row(f, 0, true);
      return;
    }
    const top = this.kids(this.app.vault.getRoot());
    if (!top.length) this.listEl.createDiv({ cls: "mimic-scope-empty", text: "\uBCFC\uD2B8\uAC00 \uBE44\uC5B4 \uC788\uC2B5\uB2C8\uB2E4." });
    for (const f of top) this.branch(f, 0);
  }
  branch(f, depth) {
    this.row(f, depth, false);
    if (f instanceof import_obsidian.TFolder && this.open_.has(f.path)) for (const c of this.kids(f)) this.branch(c, depth + 1);
  }
  row(f, depth, flat) {
    const row = this.listEl.createDiv({ cls: "mimic-scope-row" });
    row.style.paddingLeft = `${depth * 18 + 4}px`;
    const arrow = row.createSpan({ cls: "mimic-scope-arrow" });
    if (f instanceof import_obsidian.TFolder && !flat && this.kids(f).length) {
      const open = this.open_.has(f.path);
      arrow.setText(open ? "\u25BE" : "\u25B8");
      arrow.onclick = () => {
        if (open) this.open_.delete(f.path);
        else this.open_.add(f.path);
        this.render();
      };
    }
    const label = row.createEl("label", { cls: "mimic-check" });
    const cb = label.createEl("input", { type: "checkbox" });
    const parts = f.path.split("/");
    const byParent = parts.slice(0, -1).some((_, i) => this.chosen(parts.slice(0, i + 1).join("/")));
    cb.checked = byParent || this.chosen(f.path);
    cb.disabled = byParent;
    cb.onchange = () => this.set(f.path, cb.checked);
    label.createSpan({ text: (f instanceof import_obsidian.TFolder ? "\u{1F4C1} " : "") + (flat ? f.path : f.name.replace(/\.md$/, "")) });
  }
  onClose() {
    this.contentEl.empty();
    this.after();
  }
};
var ExportModal = class extends import_obsidian.Modal {
  constructor(app, plugin, skin) {
    super(app);
    this.plugin = plugin;
    this.skin = skin;
  }
  onOpen() {
    this.titleEl.setText("\uD14C\uB9C8 \uB0B4\uBCF4\uB0B4\uAE30");
    const pick = new Set(this.skin ? [this.skin] : SKINS.map((x) => x.id));
    let name = "";
    new import_obsidian.Setting(this.contentEl).setName("\uC774\uB984").addText((t) => t.onChange((x) => name = x));
    this.contentEl.createEl("p", { cls: "setting-item-description", text: "\uB2F4\uC744 \uD0ED\uC744 \uACE0\uB985\uB2C8\uB2E4. \uAC01 \uD0ED\uC758 \uC9C0\uAE08 \uBAA8\uC591\uC774 \uB4E4\uC5B4\uAC11\uB2C8\uB2E4." });
    for (const { id, label } of SKINS) {
      new import_obsidian.Setting(this.contentEl).setName(label).addToggle((t) => t.setValue(pick.has(id)).onChange((v) => v ? pick.add(id) : pick.delete(id)));
    }
    new import_obsidian.Setting(this.contentEl).addButton((b) => b.setButtonText("\uB0B4\uBCF4\uB0B4\uAE30").setCta().onClick(async () => {
      if (!name.trim() || !pick.size) {
        new import_obsidian.Notice("\uC774\uB984\uACFC \uB2F4\uC744 \uD0ED\uC744 \uACE8\uB77C \uC8FC\uC2ED\uC2DC\uC624.");
        return;
      }
      const path = await this.plugin.exportTheme(name.trim(), SKINS.map((x) => x.id).filter((x) => pick.has(x)));
      this.close();
      new import_obsidian.Notice(`\uD14C\uB9C8\uB97C \uC800\uC7A5\uD588\uC2B5\uB2C8\uB2E4: ${path}`);
    }));
  }
  onClose() {
    this.contentEl.empty();
  }
};
var ImportModal = class extends import_obsidian.Modal {
  constructor(app, plugin, after) {
    super(app);
    this.plugin = plugin;
    this.after = after;
  }
  onOpen() {
    this.titleEl.setText("\uD14C\uB9C8 \uAC00\uC838\uC624\uAE30");
    const files = this.app.vault.getFiles().filter((f) => f.extension.toLowerCase() === "json").sort((a, b) => Number(b.path.startsWith(THEME_FOLDER + "/")) - Number(a.path.startsWith(THEME_FOLDER + "/")) || a.path.localeCompare(b.path));
    if (!files.length) {
      this.contentEl.createEl("p", { text: "\uBCFC\uD2B8\uC5D0 .json \uD30C\uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. \uBC1B\uC740 \uD14C\uB9C8 \uD30C\uC77C\uC744 \uBCFC\uD2B8 \uC548\uC5D0 \uB123\uC5B4 \uC8FC\uC2ED\uC2DC\uC624." });
      return;
    }
    for (const f of files) {
      new import_obsidian.Setting(this.contentEl).setName(f.name).setDesc(f.parent?.path && f.parent.path !== "/" ? f.parent.path : "").addButton((b) => b.setButtonText("\uAC00\uC838\uC624\uAE30").onClick(async () => {
        const t = await this.plugin.importThemeFile(f);
        if (!t) {
          new import_obsidian.Notice("\uBBF8\uBBF9 \uD14C\uB9C8 \uD30C\uC77C\uC774 \uC544\uB2D9\uB2C8\uB2E4.");
          return;
        }
        await this.plugin.saveSettings();
        this.close();
        this.after();
        const where = SKINS.filter(({ id }) => t.skins[id]).map(({ label }) => label).join(", ");
        new import_obsidian.Notice(`\uD14C\uB9C8\uB97C \uAC00\uC838\uC654\uC2B5\uB2C8\uB2E4: ${t.name} (${where})`);
      }));
    }
  }
  onClose() {
    this.contentEl.empty();
  }
};
Mimic.SettingTabForTest = MimicSettingTab;
