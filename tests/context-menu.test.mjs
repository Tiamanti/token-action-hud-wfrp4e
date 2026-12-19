import { afterEach, beforeEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, actionNames, openMenu, resetMenu, selectTokens } from "./hud.mjs"

describe("right-click menu", () => {
    const menu = () => document.querySelector("#context-menu")
    const item = (actor, name) => game.actors.getName(actor).items.getName(name)

    beforeEach(resetMenu)

    afterEach(() => ui.context?.close({ animate: false }))

    for (const [type, actor, groupId, name] of [
        ["skill", "Hero", "skillsBasic", "Perception"],
        ["talent", "Hero", "talents", "Combat Aware"],
        ["spell", "Wizard", "spellfire", "Cauterise"],
    ]) {
        test(`a ${type} offers its sheet`, async ({ fw }) => {
            await selectTokens(actor)
            expect(await openMenu(fw, action(groupId, name))).toEqual(["Open Item Sheet"])

            await fw.user.click(menu().querySelector("li"))
            await vi.waitUntil(() => item(actor, name).sheet.rendered)
            await item(actor, name).sheet.close()
        })
    }

    test("an effect offers the sheet of the item it belongs to", async ({ fw }) => {
        await selectTokens("Hero")
        const [effect] = actionNames("manualEffects")
        expect(await openMenu(fw, action("manualEffects", effect))).toEqual(["Open Parent Item Sheet"])

        await fw.user.click(menu().querySelector("li"))
        await vi.waitUntil(() => item("Hero", "Combat Aware").sheet.rendered)
        await item("Hero", "Combat Aware").sheet.close()
    })

    test("conditions have no menu, as a right click removes them", async ({ fw }) => {
        await selectTokens("Hero")
        await fw.user.pointer({ keys: "[MouseRight]", target: action("conditions", "Ablaze") })
        await fw.settle()

        expect(menu()).toBeNull()
    })
})
