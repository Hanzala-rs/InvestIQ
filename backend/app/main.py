from fastapi import FastAPI

from app.api import compare, me, screener, sectors, stocks

app = FastAPI(title="InvestIQ API")
app.include_router(sectors.router)
app.include_router(compare.router)
app.include_router(stocks.router)
app.include_router(screener.router)
app.include_router(me.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
