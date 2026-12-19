from fastapi import FastAPI

from app.api import sectors, stocks

app = FastAPI(title="InvestIQ API")
app.include_router(sectors.router)
app.include_router(stocks.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
