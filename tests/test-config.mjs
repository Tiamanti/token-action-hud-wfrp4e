import { defineWorld } from "foundryvtt-test-framework/world"
import { character, npc } from "foundryvtt-test-framework/wfrp4e"

/** The world all tests run in. Installed and built automatically; see README.md. */
export default defineWorld(import.meta.url, {
    foundry: "14.363",
    world: "tah-wfrp4e-test",
    system: "wfrp4e@10.2.1",
    modules: [
        "warhammer-lib@3.5.2",
        "wfrp4e-core@8.0.2",
        "socketlib@v1.1.4",
        "token-action-hud-core@2.1.2",
        "wfrp4e-up-in-arms@7.2.0",
        // dist/ holds the sources and is what gets released, so it needs no build.
        { id: "token-action-hud-wfrp4e", path: "../dist" },
    ],
    users: ["Player"],
    actors: [
        character("Hero", { owner: "Player", characteristics: { ws: 40 }, skills: { Perception: 45, "Melee (Basic)": 50 }, items: ["Hand Weapon", "Dagger", "Combat Aware"] }),
        character("Porter", { items: ["Backpack", "Pouch", "Rope, 10 yards"] }),
        character("Wizard", {
            characteristics: { int: 40, wp: 40 },
            skills: { "Language (Magick)": 60, "Channelling (Aqshy)": 50 },
            items: ["Dart", "Cauterise", "Bolt"],
        }),
        character("Archer", {
            characteristics: { ws: 40, bs: 40 },
            skills: { "Ranged (Crossbow)": 50, "Ranged (Engineering)": 50 },
            items: ["Crossbow", "Repeater Pistol", "Bullet and Powder", "Dagger"],
        }),
        npc("Bandit"),
    ],
})
