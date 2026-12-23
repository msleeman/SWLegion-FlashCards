"""Browser tests for the play view: state you can mark, keyword popovers and
the command card. Uses a list imported through the real Tabletop Admiral JSON path."""
import json

import pytest
from playwright.sync_api import expect

ARMY = {
    "listname": "Play Test", "points": 1000, "armyFaction": "mercenary",
    "commandCards": ["Ambush", "Push", "Assault"],
    "units": [
        {"name": "Bo-Katan Kryze Savior of Mandalore", "upgrades": ["Jetpack Rockets"]},
        {"name": "Mandalorian Warriors", "upgrades": ["Concussion Grenades"]},
        {"name": "Mandalorian Warriors", "upgrades": ["Concussion Grenades"]},
        {"name": "The Armorer Forging the Future", "upgrades": ["Smoke Grenades"]},
    ],
}


def open_play(page, page_url, army):
    page.goto(page_url)
    page.evaluate("() => localStorage.setItem('swlegion_data_owner','guest')")
    page.click("text=Play as Guest")
    page.wait_for_selector("#lists-screen.on", timeout=8000)
    page.fill("#list-url-input", json.dumps(army))
    page.click("#list-create-panel >> text=Parse")
    page.click("#list-parse-result >> text=Save List")
    page.wait_for_selector("#list-screen.on")
    page.click("#ld-play")
    page.wait_for_selector("#play-screen.on")


@pytest.fixture()
def play(page, page_url):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    open_play(page, page_url, ARMY)
    yield page
    assert errors == []


def reopen(page):
    page.reload()
    page.click("text=Play as Guest")
    page.wait_for_selector("#lists-screen.on", timeout=8000)
    page.click(".lcard >> text=Resume game")
    page.wait_for_selector("#play-screen.on")


def kp(page):
    return int(page.inner_text("#pv-kp"))


def cost(unit):
    return int(unit.locator(".pv-cost").inner_text().split()[0])


def test_every_copy_is_its_own_unit_with_card_and_keywords(play):
    units = play.locator(".pv-unit")
    assert units.count() == 4
    for i in range(4):
        assert units.nth(i).locator(".pv-card img").count() == 1
        assert units.nth(i).locator("[data-kw]").count() > 0
        assert units.nth(i).locator(".pv-upg").count() == 1
    assert play.locator("#play-screen .pw-table").count() == 0


def test_kill_points_count_dead_units_with_upgrades(play):
    a, b = play.locator(".pv-unit").nth(0), play.locator(".pv-unit").nth(1)
    ca, cb = cost(a), cost(b)
    a.locator(".pv-dead-btn").click()
    assert kp(play) == ca
    b.locator(".pv-dead-btn").click()
    assert kp(play) == ca + cb
    expect(play.locator("#pv-alive")).to_have_text("2/4")
    a.locator(".pv-dead-btn").click()
    assert kp(play) == cb


def test_state_survives_reload_and_new_game_clears_it(play):
    play.locator(".pv-unit").nth(1).locator(".pv-dead-btn").click()
    play.locator(".pv-expend").first.click()
    play.click("#pv-cmd-btn")
    play.locator(".pv-hand-card").first.click()
    before = kp(play)
    reopen(play)
    assert kp(play) == before > 0
    assert play.locator(".pv-upg.used").count() == 1
    assert play.locator(".pv-cmd-big").count() == 1
    play.on("dialog", lambda d: d.accept())
    play.click("text=New game")
    assert kp(play) == 0
    assert play.locator(".pv-upg.used, .pv-unit.dead, .pv-cmd-big").count() == 0
    assert play.locator(".pv-hand").count() == 3


def test_hover_shows_summary_then_official_rule_on_click(play):
    chip = play.locator("#pv-units [data-kw]", has_text="Charge").first
    chip.hover()
    pop = play.locator("#kw-pop")
    expect(pop).to_be_visible()
    expect(pop.locator(".kwp-sum")).to_be_visible()
    expect(pop.locator(".kwp-rule")).to_have_count(0)
    # Moving onto the popover must not close it.
    pop.locator(".kwp-more").click()
    expect(pop.locator(".kwp-rule")).to_be_visible()
    play.keyboard.press("Escape")
    expect(pop).to_be_hidden()


def test_hover_popover_closes_when_mouse_leaves(play):
    play.locator("#pv-units [data-kw]").first.hover()
    expect(play.locator("#kw-pop")).to_be_visible()
    play.mouse.move(5, 5)
    expect(play.locator("#kw-pop")).to_be_hidden()


def test_command_card_picked_from_the_full_set(play):
    play.click("#pv-cmd-btn")
    play.click("#pv-side >> text=+ Add")
    play.locator(".pv-pick", has_text="We Are Mandalorians").click()
    play.click("#pv-pick-bg >> text=Done")
    expect(play.locator(".pv-hand")).to_have_count(4)
    play.locator(".pv-hand-card[title='We Are Mandalorians']").click()
    expect(play.locator(".pv-cmd-big img")).to_have_attribute("alt", "We Are Mandalorians")
    play.locator(".pv-hand-x").first.click()
    expect(play.locator(".pv-hand.used")).to_have_count(1)


def test_only_expendable_upgrades_get_an_expend_button(play):
    """Jetpack Rockets and Smoke Grenades carry the X icon; Concussion Grenades don't."""
    names = play.locator(".pv-upg.expend .pv-upg-cap span").all_inner_texts()
    assert sorted(n.rsplit(" ", 1)[0] for n in names) == ["Jetpack Rockets", "Smoke Grenades"]
    card = play.locator(".pv-upg.expend").first
    card.locator(".pv-expend").click()
    expect(card).to_have_class("pv-upg expend used")
    expect(card.locator(".pv-expend")).to_have_text("Undo")
    card.locator(".pv-expend").click()
    expect(card).to_have_class("pv-upg expend")


def test_tapping_a_card_zooms_and_never_expends(play):
    for card in (play.locator(".pv-upg.expend img").first, play.locator(".pv-upg:not(.expend) img").first,
                 play.locator(".pv-card img").first):
        shown = card.bounding_box()["width"]
        card.click()
        expect(play.locator("#img-viewer")).to_be_visible()
        assert play.locator("#img-viewer-img").bounding_box()["width"] > shown
        play.locator("#img-viewer").click()
        expect(play.locator("#img-viewer")).to_be_hidden()
    assert play.locator(".pv-upg.used").count() == 0
    # An expended card can still be read.
    play.locator(".pv-expend").first.click()
    play.locator(".pv-upg.used img").first.click()
    expect(play.locator("#img-viewer")).to_be_visible()


def test_jump_buttons_scroll_to_each_unit_type(play):
    jumps = play.locator("#pv-jump button")
    # Only the ranks in the list, in roster order.
    expect(jumps).to_contain_text(["Commander", "Corps"])
    expect(jumps).to_have_count(2)
    jumps.nth(1).click()
    play.wait_for_timeout(900)
    unit = play.locator(".pv-unit[data-rank='2']").first.bounding_box()
    bar = play.locator(".pv-bar").bounding_box()
    assert 0 <= unit["y"] - (bar["y"] + bar["height"]) <= 12


def test_command_panel_takes_space_only_when_open(play):
    units, side = play.locator("#pv-units"), play.locator("#pv-side")
    expect(side).to_be_hidden()
    wide = units.bounding_box()["width"]
    play.click("#pv-cmd-btn")
    expect(side).to_be_visible()
    assert units.bounding_box()["width"] < wide
    play.click("[aria-label='Close command cards']")
    expect(side).to_be_hidden()
    assert units.bounding_box()["width"] == wide


def test_command_card_keywords_are_explained(play):
    play.click("#pv-cmd-btn")
    play.click("#pv-side >> text=+ Add")
    play.locator(".pv-pick", has_text="A Higher Purpose").click()
    play.click("#pv-pick-bg >> text=Done")
    play.locator(".pv-hand-card[title='A Higher Purpose']").click()
    chips = play.locator("#pv-cmd-kws [data-kw]")
    assert chips.all_inner_texts() == ["Barrage", "Relentless", "Pierce 1"]
    chips.first.hover()
    expect(play.locator("#kw-pop .kwp-name")).to_have_text("Barrage")
    play.locator("#kw-pop .kwp-more").click()
    expect(play.locator("#kw-pop .kwp-rule")).to_be_visible()


def test_command_keywords_skip_tokens_and_unit_names(play):
    kws = lambda text: play.evaluate("t=>commandKeywords({d:t}).map(kwDisplay)", text)
    assert kws("The unit leader gains 1 Dodge token and suffers 1 Wound.") == []
    assert kws("When Super Tactical Command Droid is issued an Order, it gains Demoralize 2.") == ["Demoralize 2"]
    assert kws("Sabine Wren gains Detonate 2: Thermal Charge.") == ["Detonate 2: Thermal Charge"]


def test_every_command_card_has_real_text(play):
    assert play.evaluate("COMMANDS.filter(commandTextMissing).map(c=>c.n)") == []


@pytest.mark.parametrize("width", [820, 1180, 1440])
def test_six_upgrades_fit_one_row_under_the_unit_card(page, page_url, width):
    page.set_viewport_size({"width": width, "height": 900})
    names = ["Micro-Grenade Launcher", "Concussion Grenades", "Jetpack Rockets",
             "Full Beskar Armor", "Smoke Grenades", "Whipcord Launcher"]
    open_play(page, page_url, {**ARMY, "units": [{"name": "Mandalorian Warriors", "upgrades": names}]})
    page.click("#pv-cmd-btn")   # the narrowest the units get
    boxes = [u.bounding_box() for u in page.locator(".pv-upg").all()]
    card, info = page.locator(".pv-card").bounding_box(), page.locator(".pv-info").bounding_box()
    assert len(boxes) == 6 and len({round(b["y"]) for b in boxes}) == 1
    assert boxes[0]["y"] >= max(card["y"] + card["height"], info["y"] + info["height"])
    assert info["x"] > card["x"] + card["width"]
