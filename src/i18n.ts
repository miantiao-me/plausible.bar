import { signal } from "@preact/signals";

export type Locale = "en" | "zh-Hans" | "zh-Hant" | "ja" | "ko";

const STRINGS: Record<Exclude<Locale, "en">, Record<string, string>> = {
  "zh-Hans": {
    "Nothing in this range": "此时间范围内没有数据",
    Metrics: "指标",
    Above: "高于",
    "Above {threshold} on {site}.": "{site} 超过 {threshold}。",
    "Add the API base URL, site ID and a Stats API key in this dashboard's inputs.":
      "请在此看板的输入项中填写 API 基础 URL、站点 ID 和 Stats API 密钥。",
    "Bounce rate": "跳出率",
    "Connect to Plausible": "连接 Plausible",
    "Could not reach the server.": "无法连接服务器。",
    "Couldn't load stats": "无法加载统计数据",
    Countries: "国家/地区",
    "Enter a non-negative whole number.": "请输入非负整数。",
    "Invalid API base URL.": "API 基础 URL 无效。",
    "Invalid Plausible response.": "Plausible 响应无效。",
    "Live visitor alerts": "实时访客提醒",
    "Loading Plausible…": "正在加载 Plausible…",
    "Loading statistics…": "正在加载统计数据…",
    Notifications: "通知",
    "Notify once when live visitors rise above the threshold": "实时访客超过阈值时通知一次",
    "Auto-expand Notch on spike": "流量激增时自动展开刘海",
    "Count + 24h sparkline": "人数 + 24h 趋势",
    "Count only": "仅人数",
    "Menu Bar": "菜单栏",
    "Menu bar style": "菜单栏样式",
    "Notch spike alert": "刘海流量激增提醒",
    "Open Plausible": "打开 Plausible",
    "Open Settings": "打开设置",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "实时访客超过阈值时在刘海显示活动提示",
    "Traffic spike": "流量激增",
    "Open Plausible to configure your account.": "打开 Plausible 看板以配置账户。",
    "Open in Plausible": "在 Plausible 中打开",
    Pages: "页面",
    "Plausible API not found. Check the API base URL.":
      "找不到 Plausible API，请检查 API 基础 URL。",
    "Plausible rate limit reached. Try again later.": "已达到 Plausible 速率限制，请稍后重试。",
    "Plausible request failed: HTTP {status}": "Plausible 请求失败：HTTP {status}",
    Range: "时间范围",
    Refresh: "刷新",
    Save: "保存",
    Settings: "设置",
    Sources: "来源",
    "The API key was rejected.": "API 密钥被拒绝。",
    "The request timed out.": "请求超时。",
    "This Plausible plan has no Stats API access.": "当前 Plausible 套餐不支持 Stats API。",
    "Top pages": "热门页面",
    "Try again": "重试",
    Unknown: "未知",
    Views: "浏览量",
    "Views per visit": "每次访问浏览量",
    "Visit duration": "访问时长",
    "Visitor threshold": "访客阈值",
    Visitors: "访客",
    "Visitors and views by day": "按天统计的访客和浏览量",
    "Visitors and views by hour": "按小时统计的访客和浏览量",
    "Visitors · {range}": "访客 · {range}",
    Visits: "访问",
    "down {p}": "下降 {p}",
    new: "新增",
    "previous 24 hours": "过去 24 小时",
    "previous 30 days": "过去 30 天",
    "previous 7 days": "过去 7 天",
    "previous 90 days": "过去 90 天",
    "up {p}": "上升 {p}",
    "{n} online": "{n} 人在线",
    "{n} visitor in the last 5 minutes": "过去 5 分钟内 {n} 位访客",
    "{n} visitor online": "{n} 位访客在线",
    "{n} visitors in the last 5 minutes": "过去 5 分钟内 {n} 位访客",
    "{n} visitors online": "{n} 位访客在线",
  },
  "zh-Hant": {
    "Nothing in this range": "此時間範圍內沒有資料",
    Metrics: "指標",
    Above: "高於",
    "Above {threshold} on {site}.": "{site} 超過 {threshold}。",
    "Add the API base URL, site ID and a Stats API key in this dashboard's inputs.":
      "請在此看板的輸入項中填寫 API 基礎 URL、網站 ID 和 Stats API 金鑰。",
    "Bounce rate": "跳出率",
    "Connect to Plausible": "連接 Plausible",
    "Could not reach the server.": "無法連線至伺服器。",
    "Couldn't load stats": "無法載入統計資料",
    Countries: "國家/地區",
    "Enter a non-negative whole number.": "請輸入非負整數。",
    "Invalid API base URL.": "API 基礎 URL 無效。",
    "Invalid Plausible response.": "Plausible 回應無效。",
    "Live visitor alerts": "即時訪客提醒",
    "Loading Plausible…": "正在載入 Plausible…",
    "Loading statistics…": "正在載入統計資料…",
    Notifications: "通知",
    "Notify once when live visitors rise above the threshold": "即時訪客超過門檻時通知一次",
    "Auto-expand Notch on spike": "流量激增時自動展開瀏海",
    "Count + 24h sparkline": "人數 + 24h 趨勢",
    "Count only": "僅人數",
    "Menu Bar": "選單列",
    "Menu bar style": "選單列樣式",
    "Notch spike alert": "瀏海流量激增提醒",
    "Open Plausible": "開啟 Plausible",
    "Open Settings": "開啟設定",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "即時訪客超過門檻時在瀏海顯示活動提示",
    "Traffic spike": "流量激增",
    "Open Plausible to configure your account.": "開啟 Plausible 看板以設定帳號。",
    "Open in Plausible": "在 Plausible 中開啟",
    Pages: "頁面",
    "Plausible API not found. Check the API base URL.":
      "找不到 Plausible API，請檢查 API 基礎 URL。",
    "Plausible rate limit reached. Try again later.": "已達到 Plausible 速率限制，請稍後再試。",
    "Plausible request failed: HTTP {status}": "Plausible 請求失敗：HTTP {status}",
    Range: "時間範圍",
    Refresh: "重新整理",
    Save: "儲存",
    Settings: "設定",
    Sources: "來源",
    "The API key was rejected.": "API 金鑰遭拒。",
    "The request timed out.": "請求逾時。",
    "This Plausible plan has no Stats API access.": "目前 Plausible 方案不支援 Stats API。",
    "Top pages": "熱門頁面",
    "Try again": "重試",
    Unknown: "未知",
    Views: "瀏覽量",
    "Views per visit": "每次造訪瀏覽量",
    "Visit duration": "造訪時間",
    "Visitor threshold": "訪客門檻",
    Visitors: "訪客",
    "Visitors and views by day": "按天統計的訪客和瀏覽量",
    "Visitors and views by hour": "按小時統計的訪客和瀏覽量",
    "Visitors · {range}": "訪客 · {range}",
    Visits: "造訪",
    "down {p}": "下降 {p}",
    new: "新增",
    "previous 24 hours": "過去 24 小時",
    "previous 30 days": "過去 30 天",
    "previous 7 days": "過去 7 天",
    "previous 90 days": "過去 90 天",
    "up {p}": "上升 {p}",
    "{n} online": "{n} 人在線",
    "{n} visitor in the last 5 minutes": "過去 5 分鐘內 {n} 位訪客",
    "{n} visitor online": "{n} 位訪客在線",
    "{n} visitors in the last 5 minutes": "過去 5 分鐘內 {n} 位訪客",
    "{n} visitors online": "{n} 位訪客在線",
  },
  ja: {
    "Nothing in this range": "この期間にはデータがありません",
    Metrics: "指標",
    Above: "しきい値",
    "Above {threshold} on {site}.": "{site} で {threshold} を超えました。",
    "Add the API base URL, site ID and a Stats API key in this dashboard's inputs.":
      "このダッシュボードの入力項目に API のベース URL、サイト ID、Stats API キーを追加してください。",
    "Bounce rate": "直帰率",
    "Connect to Plausible": "Plausible に接続",
    "Could not reach the server.": "サーバーに接続できません。",
    "Couldn't load stats": "統計を読み込めません",
    Countries: "国/地域",
    "Enter a non-negative whole number.": "0 以上の整数を入力してください。",
    "Invalid API base URL.": "API ベース URL が無効です。",
    "Invalid Plausible response.": "Plausible の応答が無効です。",
    "Live visitor alerts": "リアルタイム訪問者の通知",
    "Loading Plausible…": "Plausible を読み込み中…",
    "Loading statistics…": "統計を読み込み中…",
    Notifications: "通知",
    "Notify once when live visitors rise above the threshold":
      "リアルタイム訪問者がしきい値を超えたら一度通知",
    "Auto-expand Notch on spike": "急増時にノッチを自動展開",
    "Count + 24h sparkline": "人数 + 24時間推移",
    "Count only": "人数のみ",
    "Menu Bar": "メニューバー",
    "Menu bar style": "メニューバースタイル",
    "Notch spike alert": "ノッチ急増アラート",
    "Open Plausible": "Plausible を開く",
    "Open Settings": "設定を開く",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "リアルタイム訪問者がしきい値を超えたらノッチにアクティビティを表示",
    "Traffic spike": "トラフィック急増",
    "Open Plausible to configure your account.": "Plausible を開いてアカウントを設定してください。",
    "Open in Plausible": "Plausible で開く",
    Pages: "ページ",
    "Plausible API not found. Check the API base URL.":
      "Plausible API が見つかりません。API のベース URL を確認してください。",
    "Plausible rate limit reached. Try again later.":
      "Plausible のレート制限に達しました。しばらくしてから再試行してください。",
    "Plausible request failed: HTTP {status}":
      "Plausible のリクエストに失敗しました：HTTP {status}",
    Range: "期間",
    Refresh: "更新",
    Save: "保存",
    Settings: "設定",
    Sources: "参照元",
    "The API key was rejected.": "API キーが拒否されました。",
    "The request timed out.": "リクエストがタイムアウトしました。",
    "This Plausible plan has no Stats API access.":
      "この Plausible プランでは Stats API を利用できません。",
    "Top pages": "上位のページ",
    "Try again": "再試行",
    Unknown: "不明",
    Views: "表示回数",
    "Views per visit": "訪問あたりの表示回数",
    "Visit duration": "滞在時間",
    "Visitor threshold": "訪問者のしきい値",
    Visitors: "訪問者",
    "Visitors and views by day": "日ごとの訪問者と表示回数",
    "Visitors and views by hour": "時間ごとの訪問者と表示回数",
    "Visitors · {range}": "訪問者 · {range}",
    Visits: "訪問",
    "down {p}": "{p} 減少",
    new: "新規",
    "previous 24 hours": "過去 24 時間",
    "previous 30 days": "過去 30 日間",
    "previous 7 days": "過去 7 日間",
    "previous 90 days": "過去 90 日間",
    "up {p}": "{p} 増加",
    "{n} online": "{n} 人がオンライン",
    "{n} visitor in the last 5 minutes": "過去 5 分間に {n} 人の訪問者",
    "{n} visitor online": "{n} 人の訪問者がオンライン",
    "{n} visitors in the last 5 minutes": "過去 5 分間に {n} 人の訪問者",
    "{n} visitors online": "{n} 人の訪問者がオンライン",
  },
  ko: {
    "Nothing in this range": "이 기간에는 데이터가 없습니다",
    Metrics: "지표",
    Above: "기준",
    "Above {threshold} on {site}.": "{site}에서 {threshold}을(를) 넘었습니다.",
    "Add the API base URL, site ID and a Stats API key in this dashboard's inputs.":
      "이 대시보드의 입력 항목에 API 기본 URL, 사이트 ID, Stats API 키를 추가하세요.",
    "Bounce rate": "이탈률",
    "Connect to Plausible": "Plausible 연결",
    "Could not reach the server.": "서버에 연결할 수 없습니다.",
    "Couldn't load stats": "통계를 불러올 수 없습니다",
    Countries: "국가/지역",
    "Enter a non-negative whole number.": "0 이상의 정수를 입력하세요.",
    "Invalid API base URL.": "API 기본 URL이 올바르지 않습니다.",
    "Invalid Plausible response.": "Plausible 응답이 올바르지 않습니다.",
    "Live visitor alerts": "실시간 방문자 알림",
    "Loading Plausible…": "Plausible을 불러오는 중…",
    "Loading statistics…": "통계를 불러오는 중…",
    Notifications: "알림",
    "Notify once when live visitors rise above the threshold":
      "실시간 방문자가 기준을 넘으면 한 번 알림",
    "Auto-expand Notch on spike": "급증 시 노치 자동 확장",
    "Count + 24h sparkline": "인원 + 24시간 추세",
    "Count only": "인원만",
    "Menu Bar": "메뉴 막대",
    "Menu bar style": "메뉴 막대 스타일",
    "Notch spike alert": "노치 트래픽 급증 알림",
    "Open Plausible": "Plausible 열기",
    "Open Settings": "설정 열기",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "실시간 방문자가 기준을 넘으면 노치에 활동 표시",
    "Traffic spike": "트래픽 급증",
    "Open Plausible to configure your account.": "Plausible을 열어 계정을 설정하세요.",
    "Open in Plausible": "Plausible에서 열기",
    Pages: "페이지",
    "Plausible API not found. Check the API base URL.":
      "Plausible API를 찾을 수 없습니다. API 기본 URL을 확인하세요.",
    "Plausible rate limit reached. Try again later.":
      "Plausible 요청 한도에 도달했습니다. 나중에 다시 시도하세요.",
    "Plausible request failed: HTTP {status}": "Plausible 요청 실패: HTTP {status}",
    Range: "기간",
    Refresh: "새로 고침",
    Save: "저장",
    Settings: "설정",
    Sources: "소스",
    "The API key was rejected.": "API 키가 거부되었습니다.",
    "The request timed out.": "요청 시간이 초과되었습니다.",
    "This Plausible plan has no Stats API access.":
      "이 Plausible 요금제에서는 Stats API를 사용할 수 없습니다.",
    "Top pages": "인기 페이지",
    "Try again": "다시 시도",
    Unknown: "알 수 없음",
    Views: "조회수",
    "Views per visit": "방문당 조회수",
    "Visit duration": "방문 시간",
    "Visitor threshold": "방문자 기준",
    Visitors: "방문자",
    "Visitors and views by day": "일별 방문자 및 조회수",
    "Visitors and views by hour": "시간별 방문자 및 조회수",
    "Visitors · {range}": "방문자 · {range}",
    Visits: "방문",
    "down {p}": "{p} 감소",
    new: "신규",
    "previous 24 hours": "지난 24시간",
    "previous 30 days": "지난 30일",
    "previous 7 days": "지난 7일",
    "previous 90 days": "지난 90일",
    "up {p}": "{p} 증가",
    "{n} online": "{n}명 온라인",
    "{n} visitor in the last 5 minutes": "최근 5분 동안 방문자 {n}명",
    "{n} visitor online": "방문자 {n}명 온라인",
    "{n} visitors in the last 5 minutes": "최근 5분 동안 방문자 {n}명",
    "{n} visitors online": "방문자 {n}명 온라인",
  },
};

export function matchLocale(tag: string): Locale | null {
  const lower = tag.trim().toLowerCase().replaceAll("_", "-");
  if (/^zh-hans(?:-|$)/.test(lower)) return "zh-Hans";
  if (/^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(lower)) return "zh-Hant";
  if (/^zh(?:-|$)/.test(lower)) return "zh-Hans";
  if (/^ja(?:-|$)/.test(lower)) return "ja";
  if (/^ko(?:-|$)/.test(lower)) return "ko";
  if (/^en(?:-|$)/.test(lower)) return "en";
  return null;
}

function detectLanguage(): Locale {
  if (typeof navigator === "undefined") return "en";
  const tags = Array.isArray(navigator.languages)
    ? navigator.languages
    : typeof navigator.language === "string"
      ? [navigator.language]
      : [];
  for (const tag of tags) {
    const matched = matchLocale(String(tag));
    if (matched) return matched;
  }
  return "en";
}

export const currentLocale = signal<Locale>(detectLanguage());

export async function initLocale(): Promise<void> {
  if (typeof $metrix === "undefined") return;
  try {
    if (!(await $metrix.caniuse?.("app.locale"))) return;
    const raw = await $metrix.system?.("app.locale");
    if (!raw || typeof raw !== "string") return;
    const next = matchLocale(raw) ?? "en";
    if (next !== currentLocale.value) {
      currentLocale.value = next;
      $metrix.invalidate();
    }
  } catch {
    // Keep fallback locale when host locale queries fail.
  }
}

export function tr(source: string): string {
  const lang = currentLocale.value;
  if (lang === "en") return source;
  return STRINGS[lang][source] ?? source;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    values[key] === undefined ? "" : String(values[key]),
  );
}
