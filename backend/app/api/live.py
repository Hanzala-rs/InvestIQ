"""SSE live prices (P5.3): relays the Redis `ticks` stream (mock feed until licensed)."""

import json
import os
from collections.abc import AsyncIterator
from functools import cache
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.api.stocks import SessionDep, _instrument

router = APIRouter(prefix="/api")
TICKS = "ticks"  # same stream as pipeline/live/streams.py
HEARTBEAT_MS = 15_000


@cache
def get_redis() -> Any:
    return Redis.from_url(
        os.environ.get("REDIS_URL", "redis://localhost:6379/0"), decode_responses=True
    )


async def tick_events(
    r: Any, ticker: str, max_events: int | None = None, block_ms: int = HEARTBEAT_MS
) -> AsyncIterator[str]:
    """New ticks for `ticker` as SSE frames; a comment every `block_ms` idle; one
    `unavailable` event and stop if Redis fails."""
    sent = 0
    try:
        last = await r.xrevrange(TICKS, count=1)
        last_id = last[0][0] if last else "0-0"  # like `$`, but no gap between reads
        while max_events is None or sent < max_events:
            batch = await r.xread({TICKS: last_id}, count=100, block=block_ms)
            if not batch:
                yield ": heartbeat\n\n"
                continue
            for msg_id, f in batch[0][1]:
                last_id = msg_id
                if f.get("ticker") != ticker:
                    continue
                data = {
                    "ticker": ticker,
                    "ts": f["ts"],
                    "price": float(f["price"]),
                    "volume": int(f["volume"]),
                    "source": f["source"],
                }
                yield f"event: tick\ndata: {json.dumps(data)}\n\n"
                sent += 1
    except (RedisError, OSError):
        yield "event: unavailable\ndata: {}\n\n"


@router.get(
    "/live/{ticker}",
    summary="Server-sent live ticks for one stock (mock feed)",
    responses={200: {"content": {"text/event-stream": {}}}, 404: {"description": "Unknown ticker"}},
)
def live(
    ticker: str, session: SessionDep, r: Annotated[Any, Depends(get_redis)]
) -> StreamingResponse:
    _instrument(session, ticker)
    # Starlette cancels the generator when the client disconnects.
    return StreamingResponse(
        tick_events(r, ticker),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
