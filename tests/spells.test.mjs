import { afterEach, beforeEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, actionNames, group, holding, selectTokens } from "./hud.mjs"

describe("spells", () => {
    const FIRE = "spellfire"
    const spell = () => game.actors.getName("Wizard").items.getName("Cauterise")
    const setBehaviour = value => game.settings.set("token-action-hud-wfrp4e", "magicBehaviour", value)
    const choose = async (fw, choice) => fw.user.click(await fw.waitForElement(`.dialog button[data-action="${choice}"]`))

    /** Submit the open test dialog with the given roll, and return the finished test. */
    const roll = async (fw, value) => {
        await fw.queueDiceOverride(100, 1, value)
        await fw.submitDialog()
        await vi.waitUntil(() => game.messages.size > 0)
        return game.messages.contents[0].system.test
    }

    beforeEach(async () => {
        await spell().update({ "system.memorized.value": true, "system.cn.SL": 0 })
        await selectTokens("Wizard")
    })

    afterEach(() => setBehaviour("ask"))

    test("petty spells are listed apart, the others by lore", async () => {
        expect(actionNames("spellsPetty")).toEqual(["Dart"])
        expect(actionNames(FIRE)).toEqual(["Cauterise"])
        expect(group("spellsArcane").contains(group(FIRE))).toBe(true)
        expect(action(FIRE, "Cauterise").querySelector(".tah-info2").textContent).toBe("0/4")
    })

    test("a spell without a lore is listed directly under arcane spells", async () => {
        const button = action("spellsArcane", "Bolt")
        expect(button.closest("[data-nest-id]")).toBe(group("spellsArcane"))
    })

    test("clicking a spell asks, and Cast casts it", async ({ fw }) => {
        await fw.user.click(action(FIRE, "Cauterise"))
        await choose(fw, "cast")

        const cast = await roll(fw, 12)
        expect(cast.constructor.name).toBe("CastTest")
        expect(cast.item.name).toBe("Cauterise")
        expect(cast.result).toMatchObject({ roll: 12, castOutcome: "success" })
    })

    test("clicking a spell asks, and Channel adds to its SL", async ({ fw }) => {
        await fw.user.click(action(FIRE, "Cauterise"))
        await choose(fw, "channel")

        const channelling = await roll(fw, 25)
        expect(channelling.constructor.name).toBe("ChannelTest")
        await vi.waitUntil(() => spell().system.cn.SL === 3)
        await vi.waitUntil(() => action(FIRE, "Cauterise").querySelector(".tah-info2").textContent === "3/4")
    })

    for (const [behaviour, onClick, onCtrlClick] of [
        ["cast", "CastTest", "ChannelTest"],
        ["channel", "ChannelTest", "CastTest"],
    ]) {
        test(`set to ${behaviour}, a click does so without asking, and Ctrl does the opposite`, async ({ fw }) => {
            await setBehaviour(behaviour)
            const click = () => fw.user.click(action(FIRE, "Cauterise"))

            await click()
            expect((await roll(fw, 25)).constructor.name).toBe(onClick)

            await fw.clearChat()
            await holding("Control", fw.user, click)
            expect((await roll(fw, 25)).constructor.name).toBe(onCtrlClick)
        })
    }

    test("cancelling the cast posts nothing", async ({ fw }) => {
        await fw.user.click(action(FIRE, "Cauterise"))
        await choose(fw, "cast")
        await fw.user.click(await fw.waitForElement('.roll-dialog-v2 [data-action="close"]'))
        await fw.settle()

        expect(document.querySelector(".roll-dialog-v2")).toBeNull()
        expect(game.messages.size).toBe(0)
    })
})
