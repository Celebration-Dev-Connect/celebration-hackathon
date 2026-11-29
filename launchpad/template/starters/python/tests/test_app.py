from fastapi.testclient import TestClient

from app.main import create_app
from app.theme import THEME


def test_home_page_is_the_health_check():
    res = TestClient(create_app()).get("/")
    assert res.status_code == 200
    assert "Your app is live!" in res.text
    assert THEME["event_name"] in res.text


def test_hello_json():
    res = TestClient(create_app()).get("/api/hello")
    assert res.status_code == 200
    assert res.json() == {"message": THEME["greeting"]}
