import { afterEach, describe, expect } from "vitest"
import { test } from "./fw.mjs"
import { actionNames, group, renderedHud, selectTokens } from "./hud.mjs"

describe("containers", () => {
    const item = name => game.actors.getName("Porter").items.getName(name)

    const putInto = (name, container) => renderedHud(() => item(name).update({ "system.location.value": container?.id ?? "" }))

    afterEach(async () => {
        for (const name of ["Pouch", "Rope, 10 yards"]) await item(name).update({ "system.location.value": "" })
    })

    // An unclosed attribute in the icon used to break the HUD of everyone carrying a container.
    test("an actor carrying containers gets a HUD, with a tab for each of them", async () => {
        const hud = await selectTokens("Porter")

        expect(hud.querySelector("#tah-groups, .tah-groups")).not.toBeNull()
        for (const name of ["Backpack", "Pouch"]) {
            const tab = group(item(name).id)
            expect(tab.querySelector(".tah-button-text").textContent.trim()).toBe(name)
            expect(tab.querySelector(".tah-icon").innerHTML).toBe('<i class="fas fa-box-open"></i>')
        }
    })

    test("items in a container are listed in its tab", async () => {
        await selectTokens("Porter")
        await putInto("Rope, 10 yards", item("Backpack"))

        expect(actionNames(item("Backpack").id)).toEqual(["Rope, 10 yards"])
    })

    test("a container in another container becomes a tab of it", async () => {
        await selectTokens("Porter")
        await putInto("Pouch", item("Backpack"))

        expect(group(item("Backpack").id).contains(group(item("Pouch").id))).toBe(true)
    })
})
