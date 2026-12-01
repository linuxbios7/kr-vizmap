/**
 * 시세 지연 판단 (backend app/services/market_hours.py와 같은 규칙).
 * 정적 모드에는 서버가 없으므로 브라우저에서 계산한다. 휴장일은 고려하지 않는다.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const OPEN_MIN = 9 * 60;
const CLOSE_MIN = 15 * 60 + 30;

/** Date → KST 벽시계 시각 (UTC 필드로 읽는다) */
function kst(d: Date): Date {
  return new Date(d.getTime() + KST_OFFSET_MS);
}

/** 'YYYY-MM-DDTHH:MM:SS'(KST, 시간대 없음) → 같은 벽시계의 UTC 필드 Date */
function parseKst(s: string): Date {
  return new Date(s.slice(0, 19) + "Z");
}

const minutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();
const weekday = (d: Date) => d.getUTCDay() >= 1 && d.getUTCDay() <= 5;

export function isMarketOpen(nowKst: Date): boolean {
  const m = minutes(nowKst);
  return weekday(nowKst) && m >= OPEN_MIN && m <= CLOSE_MIN;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** KST 벽시계 날짜의 hh:mm 시각 (UTC 필드 Date) */
const atMinutes = (d: Date, m: number) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + m * 60_000);

/** 직전 평일의 장 마감 시각 */
function prevTradingClose(nowKst: Date): Date {
  let d = new Date(atMinutes(nowKst, 0).getTime() - DAY_MS);
  while (!weekday(d)) d = new Date(d.getTime() - DAY_MS);
  return atMinutes(d, CLOSE_MIN);
}

/**
 * 이 시각(KST 벽시계)보다 오래된 수집이면 지연.
 * 장중·장 마감 후는 min(지금, 15:30) - maxLag, 장 시작 직후·장 전·주말은 직전 거래일 마감 - maxLag.
 * 날짜가 아니라 시각으로 비교하므로 장 시작 전(새벽)에 받은 데이터는 그날 시세로 치지 않는다.
 */
export function staleThreshold(nowKst: Date, maxLagMin: number): Date {
  const lag = maxLagMin * 60_000;
  if (weekday(nowKst) && minutes(nowKst) >= OPEN_MIN) {
    const close = atMinutes(nowKst, CLOSE_MIN);
    const t = Math.min(nowKst.getTime(), close.getTime()) - lag;
    if (t >= atMinutes(nowKst, OPEN_MIN).getTime()) return new Date(t);
  }
  return new Date(prevTradingClose(nowKst).getTime() - lag);
}

/** 시세 지연 여부 (휴장일은 고려하지 않는다). lastCollected는 KST 벽시계 문자열 */
export function isStale(lastCollected: string | null, now: Date, maxLagMin: number): boolean {
  if (!lastCollected) return true;
  return parseKst(lastCollected).getTime() < staleThreshold(kst(now), maxLagMin).getTime();
}
