import { afterEach, beforeEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, actionNames, holding, selectTokens } from "./hud.mjs"

describe("weapons", () => {
    const weapon = () => game.actors.getName("Hero").items.getName("Hand Weapon")
    const combatButton = () => action("combatWeapons", "Hand Weapon")
    const rightClick = (fw, target) => fw.user.pointer({ keys: "[MouseRight]", target })

    beforeEach(async () => {
        await weapon().update({ "system.equipped.value": true, "system.damageToItem.value": 0 })
        await selectTokens("Hero")
    })

    afterEach(() => vi.restoreAllMocks())

    test("the combat tab lists equipped weapons, with skill and damage", async () => {
        expect(actionNames("combatWeapons")).toEqual(["Hand Weapon"])
        expect(actionNames("weapons")).toEqual(["Dagger", "Hand Weapon"])
        expect(combatButton().querySelector(".tah-info1").textContent).toBe("50")
        expect(combatButton().querySelector(".tah-info2").textContent).toBe(`+${weapon().system.Damage}`)
    })

    test("unequipped weapons can be shown in the combat tab", async () => {
        const show = value => game.settings.set("token-action-hud-wfrp4e", "displayUnequipped", value)
        try {
            await show(true)
            await selectTokens("Hero")
            expect(actionNames("combatWeapons")).toEqual(["Dagger", "Hand Weapon"])
        } finally {
            await show(false)
        }
    })

    for (const groupId of ["combatWeapons", "weapons"]) {
        test(`clicking a weapon in ${groupId} attacks with it`, async ({ fw }) => {
            await fw.queueDiceOverride(100, 1, 25)
            await fw.user.click(action(groupId, "Hand Weapon"))
            await fw.submitDialog()

            await vi.waitUntil(() => game.messages.size === 1)
            const attack = game.messages.contents[0].system.test
            expect(attack.item.name).toBe("Hand Weapon")
            expect(attack.result).toMatchObject({ roll: 25, outcome: "success" })
        })
    }

    test("Alt attacks without asking", async ({ fw }) => {
        await holding("Alt", fw.user, () => fw.user.click(combatButton()))

        await vi.waitUntil(() => game.messages.size === 1)
        expect(game.messages.contents[0].system.test.item.name).toBe("Hand Weapon")
    })

    test("cancelling the attack posts nothing", async ({ fw }) => {
        await fw.user.click(combatButton())
        await fw.user.click(await fw.waitForElement('.roll-dialog-v2 [data-action="close"]'))
        await fw.settle()

        expect(document.querySelector(".roll-dialog-v2")).toBeNull()
        expect(game.messages.size).toBe(0)
    })

    test("Ctrl damages a weapon with a right click and repairs it with a left click", async ({ fw }) => {
        const damage = () => weapon().system.damageToItem.value

        await holding("Control", fw.user, () => rightClick(fw, combatButton()))
        await vi.waitUntil(() => damage() === 1)
        await fw.settle()

        await holding("Control", fw.user, () => fw.user.click(combatButton()))
        await vi.waitUntil(() => damage() === 0)
    })

    test("right-clicking a weapon in the combat tab opens its sheet", async ({ fw }) => {
        await rightClick(fw, combatButton())

        await vi.waitUntil(() => weapon().sheet.rendered)
        await weapon().sheet.close()
    })
})
