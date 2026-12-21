from datetime import datetime, timedelta, timezone

import pytest

from scripts import leads

NOW = datetime(2027, 1, 10, 9, tzinfo=timezone.utc)

RSS = b"""<?xml version="1.0"?><rss version="2.0"><channel><title>N</title>
<item><title>Seminari: IA i matematiques</title><link>https://www.example.org/n/1</link>
<pubDate>Fri, 08 Jan 2027 10:00:00 +0000</pubDate>
<description><![CDATA[<p>Dijous 21 de gener, 18 h, conferencia de <b>Maria</b>.</p>]]></description></item>
<item><title>Old</title><link>https://www.example.org/n/0</link><pubDate>Fri, 01 Oct 2026 10:00:00 +0000</pubDate></item>
</channel></rss>"""

ATOM = b"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>A</title>
<entry><title>Talk</title><link href="https://blog.example.org/talk"/><updated>2027-01-09T10:00:00Z</updated>
<summary>Quantum talk on 20 Jan</summary></entry></feed>"""

TELEGRAM = """<div class="tgme_widget_message" data-post="bcnai/12">
<div class="tgme_widget_message_text">Xerrada sobre agents d'IA dijous
<a href="https://lu.ma/abc">lu.ma/abc</a></div><time datetime="2027-01-09T18:00:00+00:00"></time></div>"""


def src(kind="rss", **kw):
    return dict({"id": "s1", "kind": kind, "organizer": "Org", "url": "https://www.example.org/feed"}, **kw)


def test_rss_and_atom_items_become_recent_leads(monkeypatch):
    monkeypatch.setattr(leads, "get", lambda url: RSS)
    got = leads.from_source(src(), NOW)
    assert [x["title"] for x in got] == ["Seminari: IA i matematiques"]
    assert "conferencia de Maria" in got[0]["text"] and "<" not in got[0]["text"]
    monkeypatch.setattr(leads, "get", lambda url: ATOM)
    assert leads.from_source(src(), NOW)[0]["url"] == "https://blog.example.org/talk"


def test_telegram_posts_link_to_the_announced_page(monkeypatch):
    monkeypatch.setattr(leads, "get", lambda url: TELEGRAM.encode())
    got = leads.from_source(src("telegram", url="https://t.me/s/bcnai"), NOW)
    assert got[0]["url"] == "https://lu.ma/abc" and got[0]["kind"] == "telegram"


def test_failed_source_keeps_last_leads_and_submissions_persist():
    old_sub = {"id": "a" * 20, "kind": "submission", "source_id": "telegram-bot", "organizer": "Suggeriment del lector",
               "title": "mira", "url": "https://www.example.org/x", "published": (NOW - timedelta(days=3)).isoformat(),
               "text": "mira https://www.example.org/x"}
    old_rss = dict(old_sub, id="b" * 20, kind="rss", source_id="s1", organizer="Org")
    previous = {"schema_version": 1, "generated_at": NOW.isoformat(), "sources": {"s1": "ok"}, "leads": [old_sub, old_rss]}

    def broken(source, now):
        raise OSError("down")

    doc = leads.build(NOW, [src()], broken, previous)
    assert doc["sources"] == {"s1": "failed"}
    assert {x["id"] for x in doc["leads"]} == {"a" * 20, "b" * 20}
    assert doc["leads"][0]["kind"] == "submission"


def test_submissions_only_from_the_readers_chat(monkeypatch):
    payload = {"ok": True, "result": [
        {"message": {"chat": {"id": 42}, "date": int(NOW.timestamp()), "text": "Interessant https://www.crm.cat/talk"}},
        {"message": {"chat": {"id": 7}, "date": int(NOW.timestamp()), "text": "spam https://evil.example/x"}},
    ]}
    import json
    monkeypatch.setattr(leads, "get_api", lambda url: json.dumps(payload).encode())
    got = leads.submissions(NOW, "TOKEN", "42")
    assert [x["url"] for x in got] == ["https://www.crm.cat/talk"]


def test_validate_rejects_markup_and_bad_urls():
    doc = leads.build(NOW, [], None, None)
    lead = {"id": "c" * 20, "kind": "rss", "source_id": "s", "organizer": "O", "title": "<script>",
            "url": "https://www.example.org/", "published": NOW.isoformat(), "text": ""}
    doc["leads"] = [lead]
    with pytest.raises(ValueError):
        leads.validate(doc)
    doc["leads"] = [dict(lead, title="ok", url="http://insecure.example/")]
    with pytest.raises(ValueError):
        leads.validate(doc)


def test_registered_lead_sources_are_valid():
    leads.load_sources()
