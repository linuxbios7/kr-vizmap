"""정규장 시간 판단 (휴장일은 고려하지 않는다)."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")
OPEN, CLOSE = time(9, 0), time(15, 30)


def now_kst() -> datetime:
    return datetime.now(KST).replace(tzinfo=None)


def is_market_open(now: datetime) -> bool:
    return now.weekday() < 5 and OPEN <= now.time() <= CLOSE


def _prev_trading_close(day: date) -> datetime:
    """day 직전 평일의 장 마감 시각."""
    d = day - timedelta(days=1)
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return datetime.combine(d, CLOSE)


def stale_threshold(now: datetime, max_lag: timedelta) -> datetime:
    """이 시각보다 오래된 수집이면 지연.

    - 장중·장 마감 후: 오늘 장중의 마지막 시점(min(지금, 15:30))에서 max_lag를 뺀 시각
    - 장 시작 직후(max_lag 이내)·장 시작 전·주말: 직전 거래일 마감에서 max_lag를 뺀 시각
    날짜가 아니라 시각으로 비교하므로, 장 시작 전(새벽)에 받은 데이터는 그날 시세로 치지 않는다.
    """
    if now.weekday() < 5 and now.time() >= OPEN:
        t = min(now, datetime.combine(now.date(), CLOSE)) - max_lag
        if t >= datetime.combine(now.date(), OPEN):
            return t
    return _prev_trading_close(now.date()) - max_lag


def is_stale(last: datetime | None, now: datetime, max_lag: timedelta) -> bool:
    """시세 지연 여부 (휴장일은 고려하지 않는다)."""
    return last is None or last < stale_threshold(now, max_lag)
