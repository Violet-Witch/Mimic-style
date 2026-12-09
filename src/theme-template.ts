// 테마 파일 틀: 손으로 고쳐 쓰라고 칸마다 주석을 단 파일 (미믹은 주석·끝 쉼표가 있어도 읽음)
// 라이트·다크를 따로 만들게 두 파일로 나눔. {MODE} {BRIGHT} {OTHER} 자리를 채워서 씀
// String.raw라서 JSON 안의 \n 은 글자 그대로 들어감

export const THEME_TEMPLATE_NAME = "테마 틀";

export type TemplateMode = "light" | "dark";
const BRIGHT: Record<TemplateMode, string> = { light: "라이트", dark: "다크" };

/** 그 밝기의 틀 파일 이름 (확장자 빼고): "테마 틀 라이트" / "테마 틀 다크" */
export function themeTemplateName(mode: TemplateMode): string {
	return `${THEME_TEMPLATE_NAME} ${BRIGHT[mode]}`;
}

/** 그 밝기로 정해 둔 틀 글 */
export function themeTemplate(mode: TemplateMode): string {
	const other: TemplateMode = mode === "light" ? "dark" : "light";
	return BASE.split("{MODE}").join(mode).split("{BRIGHT}").join(BRIGHT[mode]).split("{OTHER}").join(BRIGHT[other]);
}

const BASE = String.raw`// ─────────────────────────────────────────────────────────────
// 미믹 테마 파일 틀 ({BRIGHT})
//
// 이 파일은 {BRIGHT} 테마 틀입니다. {OTHER} 테마는 같이 생긴 '테마 틀 {OTHER}' 파일을 고칩니다.
// 두 파일을 고친 뒤 가져오기에서 같이 체크해 가져오면 테마 목록에 둘 다 들어가고,
// 테마 칸에서 원하는 쪽을 고르면 됩니다. 한쪽만 써도 됩니다.
//
// 이 파일을 고쳐서 설정 > 미믹 > 가져오기로 고르면 테마 목록에 들어갑니다.
// - // 로 시작하는 줄과 /* */ 사이는 주석이라 미믹이 읽지 않습니다. 지워도 됩니다.
// - 칸은 다 빼도 됩니다. 빠졌거나 형식이 틀린 칸은 기본값이 됩니다.
// - 글자는 늘 "큰따옴표" 안에 씁니다. 줄바꿈은 \n, 큰따옴표는 \", 역슬래시는 \\ 로 씁니다.
// - 색은 "#rrggbb" 모양(예: "#ffd6e0")이고, ""(빈칸)으로 두면 {BRIGHT} 기본색입니다.
// ─────────────────────────────────────────────────────────────
{
  // 꼭 이 값이어야 미믹 파일로 읽습니다. 고치지 마세요.
  "type": "mimic-theme",
  "version": 2,

  // 테마 목록에 보일 이름. 비우면 파일 이름을 씁니다.
  "name": "내 테마 {BRIGHT}",

  // ── 탭마다 겉모양 ─────────────────────────────────────────
  // 탭 이름: kakao(카톡) eta(에타) dc(디씨) twitter(트위터) memo(사과의 메모장)
  // 넣은 탭에만 이 테마가 생깁니다. 안 쓸 탭은 통째로 지우세요.
  "skins": {

    // ── 카톡 ──
    "kakao": {
      // 밝기: 이 틀은 "{MODE}"({BRIGHT})입니다. 아래 색·CSS도 {BRIGHT} 화면에 맞춰 씁니다.
      //      "light"(늘 밝게) "dark"(늘 어둡게) "system"(옵시디언 밝기를 따라감)
      "mode": "{MODE}",

      // 글꼴: ""(시스템) "@mimic"(미믹 고딕)
      //      "name:글꼴이름"(기기에 깔린 글꼴이나 스니펫의 @font-face 이름)
      //      "file:fonts/글꼴.ttf"(볼트의 fonts 폴더 안 글꼴 파일)
      "font": "",

      // 바탕색. ""이면 기본
      "bg": "",
      // true면 바탕을 없앱니다(노트 배경이 비침)
      "transparent": false,

      // 짤 최대 너비: ""(기본 400px) "500" "600" "800" 같은 숫자(px) "full"(꽉 차게)
      "width": "",
      // 배율(%): 50~200. 글자·사진·여백이 같이 커지고 작아집니다
      "scale": 100,

      // 사람 목록에 없는 이름에 쓰는 기본 프로필 사진.
      // 볼트 안 경로(예: "사진/기본.png")나 "data:image/png;base64,..." 그림 주소. ""이면 사람 모양
      "avatar": "",

      // 말풍선 모양: "fill"(채움) "outline"(테두리만)
      "bubble": "fill",
      // 내 말풍선 색 / 상대 말풍선 색
      "mine": "",
      "other": "",

      // 추가 CSS: 이 탭 짤 안에만 적용됩니다. 한 줄로 쓰거나 \n 으로 줄을 나눕니다.
      // 사람마다: [data-name=\"민지\"] .mimic-kakao-bubble { ... }
      // 쓸 수 있는 변수: --mimic-bg --mimic-text --mimic-avatar-bg --mimic-avatar-fg
      // 주요 클래스: .mimic-kakao .mimic-kakao-row(.is-mine/.is-other) .mimic-kakao-bubble
      //            .mimic-kakao-name .mimic-kakao-time .mimic-kakao-date .mimic-kakao-notice .mimic-kakao-avatar
      // 중괄호가 안 맞거나 @import가 있으면 이 탭 CSS는 통째로 적용하지 않습니다.
      "css": ""
    },

    // ── 에타 ──
    "eta": {
      "mode": "{MODE}",
      "font": "",
      "bg": "",
      "transparent": false,
      "width": "",
      "scale": 100,
      // 사람 목록에 없는 익명에게 쓰는 사진
      "avatar": "",
      // 주요 클래스: .mimic-eta .mimic-eta-head .mimic-eta-title .mimic-eta-body .mimic-eta-counts
      //            .mimic-eta-comment(.is-reply) .mimic-eta-name(.is-writer) .mimic-eta-comment-text .mimic-eta-avatar
      // 사람마다: [data-name=\"익명1\"]  글쓴이: [data-name=\"익명(글쓴이)\"]
      "css": ""
    },

    // ── 디씨 ── (프로필 사진·말풍선 칸 없음)
    "dc": {
      "mode": "{MODE}",
      "font": "",
      "bg": "",
      "transparent": false,
      "width": "",
      "scale": 100,
      // 주요 클래스: .mimic-dc .mimic-dc-title .mimic-dc-body .mimic-dc-vote-key .mimic-dc-view .mimic-dc-comments-head
      "css": ""
    },

    // ── 트위터 ──
    "twitter": {
      "mode": "{MODE}",
      "font": "",
      "bg": "",
      "transparent": false,
      "width": "",
      "scale": 100,
      "avatar": "",
      // 주요 클래스: .mimic-tw-tweet(.is-main/.is-reply) .mimic-tw-name .mimic-tw-handle .mimic-tw-body
      //            .mimic-tw-quote .mimic-tw-quote-body .mimic-tw-counts .mimic-tw-avatar
      // 사람마다: [data-handle=\"아이디\"] 또는 [data-name=\"이름\"]  (인용 상자 .mimic-tw-quote 에도 붙음)
      "css": ""
    },

    // ── 사과의 메모장 ──
    "memo": {
      "mode": "{MODE}",
      "font": "",
      "bg": "",
      "transparent": false,
      "width": "",
      "scale": 100,
      "avatar": "",
      // 말풍선 모양: "round"(기본) "outline"(테두리) "folded"(접힌 네모). 메모장 상자도 따라갑니다
      "bubble": "round",
      // 내 말풍선 색 / 상대 말풍선 기본색(사람마다 색은 사람 목록에서)
      "mine": "",
      "other": "",
      // 메모장 상자 색 / 메모장 줄 색
      "memo": "",
      "rule": "",
      // true면 상대 프로필 사진·이름을 보입니다
      "showOthers": false,
      // 주요 클래스: .mimic-memo-row .mimic-memo-bubble .mimic-memo-name .mimic-memo-time
      //            .mimic-memo-date .mimic-memo-note .mimic-memo-note-text .mimic-memo-avatar
      // 내 말: [data-name=\"나\"]
      "css": ""
    }
  }

  // ── 같이 담을 수 있는 것 (쓰려면 앞의 // 를 지우세요) ───────────
  // 지울 때는 위 "skins": { ... } 끝의 } 뒤에 쉼표(,)를 붙여야 합니다.

  // 사람 목록: 탭마다 [ { 이름, 사진, 색 } ... ]
  //   name: 카톡·메모장은 이름, 에타는 "익명1" "글쓴이" 같은 짤 속 이름, 트위터는 표시 이름
  //   handle: 트위터 아이디(@ 빼고). 다른 탭은 안 씀
  //   image: 볼트 안 경로나 "data:image/...;base64,..." 그림 주소
  //   color: 메모장 말풍선 색(다른 탭은 "")
  // 겉모양과 함께 가져오면 이 테마를 고를 때 사람들이 테마 이름의 그룹으로 더해집니다.
  // "people": {
  //   "kakao": [ { "name": "민지", "image": "사진/민지.png", "color": "" } ],
  //   "eta": [ { "name": "글쓴이", "image": "", "color": "" } ],
  //   "twitter": [ { "name": "민지", "handle": "minji", "image": "", "color": "" } ],
  //   "memo": [ { "name": "민지", "image": "", "color": "#ffd6e0" } ]
  // },

  // 내 틀: 틀 넣기 명령으로 들어가는 글. 줄바꿈은 \n
  //   {날짜} {시간} {요일} {date} {time} {day} {YYYY} {YY} {MM} {M} {DD} {D} {HH} {H} {mm}
  // "templates": {
  //   "kakao": "[{날짜}]\n민지: 내용 ({시간})\n나: 내용 ({시간})"
  // },

  // 시간 형식: "12"(오후 3:12) 또는 "24"(15:12). 카톡·메모장만
  // "clocks": { "kakao": "24", "memo": "12" },

  // 메모장으로 볼 폴더·노트 경로. 지금 목록에 더해집니다
  // "memoScope": [ "메모장", "일기/2026" ],

  // 글꼴 파일: 위 font 칸에 쓴 값 → 담긴 글꼴. font에서 쓰는 값만 받아들입니다
  //   name: 풀어 둘 파일 이름(확장자 빼고), data: "data:font/ttf;base64,..."
  // "fonts": {
  //   "file:fonts/내글꼴.ttf": { "name": "내글꼴", "data": "data:font/ttf;base64,..." }
  // }
}
`;
