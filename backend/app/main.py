from fastapi import FastAPI

from app.api import (
    ask,
    calendar,
    chat,
    compare,
    explanations,
    live,
    me,
    notifications,
    screener,
    sectors,
    simulate,
    stocks,
    track_record,
)

app = FastAPI(title="InvestIQ API")
app.include_router(sectors.router)
app.include_router(compare.router)
app.include_router(stocks.router)
app.include_router(screener.router)
app.include_router(me.router)
app.include_router(notifications.router)
app.include_router(explanations.router)
app.include_router(ask.router)
app.include_router(chat.router)
app.include_router(simulate.router)
app.include_router(track_record.router)
app.include_router(calendar.router)
app.include_router(live.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
