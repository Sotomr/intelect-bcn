from unittest.mock import patch
from scripts import public_discovery as pub


def mk(id="x"):
    return {"id": id, "name": id, "url": f"https://{id}.example.org/",
            "adapter": "html_crosslinks", "provenance": "first party"}


def test_canonicalize_meetup_ticketing_and_luma():
    url = pub.clean_link("https://x.example.org/", "https://meetup.com/es-es/socrates-cafe-barcelona/events/12345/?utm_foo=1")
    assert url.url == "https://www.meetup.com/socrates-cafe-barcelona/events/12345/"
    assert url.kind == "candidate_event"
    assert pub.clean_link("https://x.example.org/", "https://luma.com/blue-cat?tracking=1").kind == "candidate_platform_page"
    assert pub.clean_link("https://x.example.org/", "https://luma.com/blue-cat", declared_event=True).kind == "candidate_event"
    assert pub.clean_link("https://x.example.org/", "https://ticketing.cat/begudes/session").kind == "candidate_event"


def test_reject_invites_non_https_and_credentialed_urls():
    for href in ["https://t.me/+token", "https://t.me/joinchat/token", "https://t.me/c/4464/12",
                 "https://chat.whatsapp.com/token", "https://user@instagram.com/example", "http://luma.com/example",
                 "https://instagram.com/p/ABCDEF/", "https://luma.com:444/foo", "https://luma.com/help",
                 "https://meetup.com/es-ES/find/", "https://meetup.com/apps/", "https://instagram.com/meetup/"]:
        assert pub.clean_link("https://x.example.org/", href) is None
    assert pub.clean_link("https://x.example.org/", "https://t.me/s/PublicGroup/12?z=true").kind == "public_post_lead"
    assert pub.clean_link("https://x.example.org/", "https://www.instagram.com/example/").kind == "manual_channel_only"


def test_offers_preferred_over_anchor_record_keep_provenance():
    html = '''<a href="https://luma.com/public-talk?x=5">Tickets</a>
    <script type="application/ld+json">{"@graph":[{"@type":"Event",
    "startDate":"2027-01-02","offers":{"url":"https://luma.com/public-talk"}}]}</script>'''
    with patch.object(pub, "allows", return_value=True), patch.object(pub, "get", return_value=html):
        [row] = pub.read_seed(mk())
    assert row[0].kind == "candidate_event"
    assert row[1].source_url == "https://x.example.org/"
    assert row[1].evidence == "organizer JSON-LD event offer"


def test_blocked_seed_never_fetches_and_challenge_never_parses():
    with patch.object(pub, "allows", return_value=False), patch.object(pub, "get") as get:
        result = pub.collect({"sources": [mk()]})
    get.assert_not_called()
    assert result["sources"][0]["state"] == "restricted"
    html = '<head><meta http-equiv="refresh" content="0;/.well-known/sgcaptcha/"></head>'
    with patch.object(pub, "allows", return_value=True), patch.object(pub, "get", return_value=html):
        result = pub.collect({"sources": [mk()]})
    assert result["sources"][0]["state"] == "restricted"
    assert result["leads"] == []


def test_collect_keeps_separate_labels_and_candidate_never_verified():
    rows = '''<a href="https://luma.com/public-talk">Learn more</a>'''
    watch = {**mk("watch"), "url": "https://www.instagram.com/clubest/", "adapter": "manual_watch"}
    with patch.object(pub, "allows", return_value=True), patch.object(pub, "get", return_value=rows) as get:
        result = pub.collect({"sources": [mk("one"), mk("two"), watch]})
    assert get.call_count == 2  # no fetch of discovered ticket links, Instagram, or recursive links.
    [lead] = result["leads"]
    assert lead["state"] == "lead_only"
    assert {r["seed_id"] for r in lead["provenance"]} == {"one", "two"}
    assert "starts_at" not in lead
    assert result["sources"][-1]["state"] == "manual_watch"


def test_vetted_telegram_excludes_non_post_links():
    html = '''<a href="https://luma.com/other">unrelated</a>
    <div class="tgme_widget_message" data-post="ExampleClub/22">
    <a class="tgme_widget_message_owner_name" href="https://t.me/individual">name</a>
    <div class="tgme_widget_message_text"><a href="https://luma.com/talk123">Event URL</a></div>
    </div>'''
    seed = {**mk("tg"), "url": "https://t.me/s/ExampleClub", "adapter": "telegram_public"}
    with patch.object(pub, "allows", return_value=True), patch.object(pub, "get", return_value=html):
        result = pub.collect({"sources": [seed]})
    assert {x["url"] for x in result["leads"]} == {"https://luma.com/talk123", "https://t.me/s/ExampleClub/22"}
