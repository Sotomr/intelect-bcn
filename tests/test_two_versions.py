"""The mobile app (/) and the web version (/web/) are one page with different styles."""
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"


def test_both_pages_share_the_same_body():
    app = (WEB / "index.html").read_text()
    web = (WEB / "web" / "index.html").read_text()
    body = lambda html: html[html.index("<body>"):]
    expected = body(app).replace('href="#titular"', 'href="web/#titular"').replace('<a href="./" class="mark"', '<a href="web/" class="mark"')
    assert body(web) == expected
    assert '<base href="../">' in web and 'class="app"' in app and 'class="app"' not in web
