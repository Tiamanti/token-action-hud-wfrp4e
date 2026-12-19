import { afterEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, actionNames, renderedHud, selectTokens } from "./hud.mjs"

describe("actions", () => {
    afterEach(() => vi.restoreAllMocks())

    test("a character's values are shown", async () => {
        await selectTokens("Hero")

        expect(action("characteristics", "Weapon Skill").querySelector(".tah-info1").textContent).toBe("40")
        expect(action("skillsBasic", "Perception").querySelector(".tah-info1").textContent).toBe("45")
    })

    test("clicking a skill opens its test, and submitting it posts the result", async ({ fw }) => {
        await selectTokens("Hero")
        await fw.queueDiceOverride(100, 1, 25)

        await fw.user.click(action("skillsBasic", "Perception"))
        await fw.submitDialog()

        await vi.waitUntil(() => game.messages.size === 1)
        const { result } = game.messages.contents[0].system.test
        expect(result).toMatchObject({ roll: 25, SL: "+2", outcome: "success" })
    })

    test("clicking a condition adds it, right-clicking removes it", async ({ fw }) => {
        const actor = game.actors.getName("Hero")
        await selectTokens("Hero")
        const ablaze = () => action("conditions", "Ablaze")

        await renderedHud(() => fw.user.click(ablaze()), () => ablaze().classList.contains("active"))
        expect(actor.hasCondition("ablaze").conditionValue).toBe(1)

        await renderedHud(() => fw.user.pointer({ keys: "[MouseRight]", target: ablaze() }), () => !ablaze().classList.contains("active"))
        expect(actor.hasCondition("ablaze")).toBeFalsy()
    })

    test("several tokens share one HUD, and each of them rolls", async ({ fw }) => {
        const setups = ["Hero", "Bandit"].map(name =>
            vi.spyOn(game.actors.getName(name), "setupCharacteristic").mockResolvedValue({ roll: () => {} }))
        await selectTokens("Hero", "Bandit")
        expect(actionNames("skillsBasic")).toContain("Perception")

        await fw.user.click(action("characteristics", "Agility"))

        for (const setup of setups) expect(setup).toHaveBeenCalledExactlyOnceWith("ag", expect.anything())
    })
})
