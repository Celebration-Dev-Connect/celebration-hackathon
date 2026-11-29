"""The whole app: one FastAPI server that serves both pages and JSON from one container."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from app.theme import THEME

templates = Jinja2Templates(directory=Path(__file__).parent / "templates")


def create_app() -> FastAPI:
    app = FastAPI(title=THEME["event_name"])

    @app.get("/", response_class=HTMLResponse)
    def home(request: Request):
        return templates.TemplateResponse(request, "index.html", {"theme": THEME})

    # A tiny JSON endpoint to build on.
    @app.get("/api/hello")
    def hello():
        return {"message": THEME["greeting"]}

    return app


app = create_app()
