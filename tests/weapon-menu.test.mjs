import { afterEach, beforeAll, beforeEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, holding, menuEntries, openMenu, renderedHud, resetMenu, selectTokens } from "./hud.mjs"

describe("weapon menu", () => {
    const archer = () => game.actors.getName("Archer")
    const item = name => archer().items.find(i => i.name === name && i.type !== "extendedTest")
    const reloadTest = () => archer().itemTypes.extendedTest[0]
    const info3 = name => action("combatWeapons", name).querySelector(".tah-info3")?.textContent.trim()

    const show = async () => {
        await resetMenu()
        await selectTokens("Archer")
    }
    const menuOf = async (fw, name, groupId = "weapons") => {
        ui.context?.close({ animate: false })
        await show()
        return openMenu(fw, action(groupId, name))
    }
    const choose = async (fw, name, label, groupId) => {
        expect(await menuOf(fw, name, groupId)).toContain(label)
        await fw.user.click(menuEntries().find(li => li.textContent.trim() === label))
        await fw.settle()
    }

    beforeAll(async () => {
        // There is also a spell called "Bolt", so it cannot be part of the world definition.
        const pack = game.packs.get("wfrp4e-core.items")
        const bolt = (await pack.getDocument(pack.index.find(e => e.name === "Bolt" && e.type === "ammunition")._id)).toObject()
        bolt.system.quantity.value = 10
        await archer().createEmbeddedDocuments("Item", [bolt])
        await item("Bullet and Powder").update({ "system.quantity.value": 10 })
    })

    beforeEach(async () => {
        for (const weapon of archer().itemTypes.weapon) {
            await weapon.update({ "system.equipped.value": false })
            await weapon.update({ "system.offhand.value": false, "system.currentAmmo.value": "", "system.loaded": { value: false, amt: 0 } })
        }
        await archer().deleteEmbeddedDocuments("Item", archer().itemTypes.extendedTest.map(t => t.id))
    })

    afterEach(() => ui.context?.close({ animate: false }))

    test("a weapon is equipped and unequipped", async ({ fw }) => {
        await choose(fw, "Crossbow", "Equip")
        expect(item("Crossbow").system.isEquipped).toBe(true)

        // Once equipped it is in the combat tab, with the same menu.
        await choose(fw, "Crossbow", "Unequip", "combatWeapons")
        expect(item("Crossbow").system.isEquipped).toBe(false)
    })

    test("a one-handed weapon moves between the hands", async ({ fw }) => {
        const dagger = () => item("Dagger").system
        await choose(fw, "Dagger", "Equip (Offhand)")
        expect(dagger()).toMatchObject({ isEquipped: true, offhand: { value: true } })
        await choose(fw, "Dagger", "Use in Main Hand")
        expect(dagger()).toMatchObject({ isEquipped: true, offhand: { value: false } })
        await choose(fw, "Dagger", "Equip (Offhand)")
        expect(dagger()).toMatchObject({ isEquipped: true, offhand: { value: true } })
    })

    test("a two-handed weapon has no offhand, a melee weapon nothing to load", async ({ fw }) => {
        expect(await menuOf(fw, "Crossbow")).not.toContain("Equip (Offhand)")
        expect(await menuOf(fw, "Dagger")).toEqual(["Equip", "Equip (Offhand)", "Open Item Sheet"])
    })

    test("equipping too many weapons is refused", async ({ fw }) => {
        const limited = game.settings.get("wfrp4e", "limitEquippedWeapons")
        const error = vi.spyOn(ui.notifications, "error")
        await game.settings.set("wfrp4e", "limitEquippedWeapons", true)
        try {
            await choose(fw, "Crossbow", "Equip")
            await choose(fw, "Dagger", "Equip")
            expect(item("Dagger").system.isEquipped).toBe(false)
            expect(error).toHaveBeenCalledWith("ErrorLimitedWeapons", { localize: true })
        } finally {
            vi.restoreAllMocks()
            await game.settings.set("wfrp4e", "limitEquippedWeapons", limited)
        }
    })

    test("only matching ammunition is offered, and the choice is shown on the weapon", async ({ fw }) => {
        await item("Crossbow").update({ "system.equipped.value": true })
        const menu = await menuOf(fw, "Crossbow")
        expect(menu).toContain("Use (10) Bolt")
        expect(menu.filter(label => label.includes("Bullet"))).toEqual([])

        await choose(fw, "Crossbow", "Use (10) Bolt", "combatWeapons")
        expect(item("Crossbow").system.ammo.name).toBe("Bolt")
        await show()
        expect(info3("Crossbow")).toBe("×10")
        expect(await menuOf(fw, "Crossbow")).not.toContain("Use (10) Bolt")
    })

    test("ammunition can be put in a weapon", async ({ fw }) => {
        expect(await menuOf(fw, "Bolt", "ammunition")).toEqual(["Use in Crossbow", "Open Item Sheet"])
        await choose(fw, "Bolt", "Use in Crossbow", "ammunition")
        expect(item("Crossbow").system.ammo.name).toBe("Bolt")
    })

    test("a crossbow is reloaded with an extended test, fired, and has to be reloaded again", async ({ fw }) => {
        await item("Crossbow").update({ "system.equipped.value": true, "system.currentAmmo.value": item("Bolt").id })
        expect(await menuOf(fw, "Crossbow")).not.toContain("Set as Unloaded")

        await fw.queueDiceOverride(100, 1, 1)
        await choose(fw, "Crossbow", "Reload", "combatWeapons")
        expect(reloadTest().name).toBe("Reloading Crossbow")
        await fw.submitDialog()
        await vi.waitUntil(() => item("Crossbow").system.loaded.value)
        await vi.waitUntil(() => !reloadTest())
        await fw.settle()
        expect(await menuOf(fw, "Crossbow")).not.toContain("Reload")

        await show()
        await fw.queueDiceOverride(100, 1, 25)
        await fw.user.click(action("combatWeapons", "Crossbow"))
        await fw.submitDialog()
        await vi.waitUntil(() => !item("Crossbow").system.loaded.value)
        await fw.settle()
        expect(item("Bolt").system.quantity.value).toBe(9)
        expect(await menuOf(fw, "Crossbow")).toContain("Reload")
        await item("Bolt").update({ "system.quantity.value": 10 })
    })

    test("Alt reloads without asking", async ({ fw }) => {
        await item("Crossbow").update({ "system.currentAmmo.value": item("Bolt").id })
        await menuOf(fw, "Crossbow")
        await holding("Alt", fw.user, () => fw.user.click(menuEntries().find(li => li.textContent.trim() === "Reload")))
        await vi.waitUntil(() => game.messages.size === 1)
        expect(document.querySelector(".roll-dialog-v2")).toBeNull()
    })

    test("reloading without ammunition is refused", async ({ fw }) => {
        const error = vi.spyOn(ui.notifications, "error")
        try {
            await choose(fw, "Crossbow", "Reload")
            expect(error).toHaveBeenCalledWith("ErrorNoAmmo", { localize: true })
            expect(document.querySelector(".roll-dialog-v2")).toBeNull()
            expect(game.messages.size).toBe(0)
        } finally {
            vi.restoreAllMocks()
        }
    })

    test("a weapon is set as loaded and unloaded without a test", async ({ fw }) => {
        const loaded = () => item("Repeater Pistol").system.loaded
        await item("Repeater Pistol").update({ "system.equipped.value": true, "system.currentAmmo.value": item("Bullet and Powder").id })
        const { max } = loaded()
        expect(max).toBeGreaterThan(1)

        await choose(fw, "Repeater Pistol", "Set as Loaded")
        expect(loaded()).toMatchObject({ value: true, amt: max })
        await show()
        expect(info3("Repeater Pistol")).toBe(`${max}/${max} ×10`)

        // A repeater that fired some of its shots can be topped up.
        await item("Repeater Pistol").update({ "system.loaded.amt": 1 })
        await choose(fw, "Repeater Pistol", "Set as Loaded")
        expect(loaded()).toMatchObject({ value: true, amt: max })

        await choose(fw, "Repeater Pistol", "Set as Unloaded")
        expect(loaded()).toMatchObject({ value: false, amt: 0 })
    })

    test("a weapon in the combat tab offers its sheet", async ({ fw }) => {
        await item("Dagger").update({ "system.equipped.value": true })
        await choose(fw, "Dagger", "Open Item Sheet", "combatWeapons")
        await vi.waitUntil(() => item("Dagger").sheet.rendered)
        await item("Dagger").sheet.close()
    })

    test("Ctrl with a right click damages a weapon instead of opening the menu", async ({ fw }) => {
        await item("Dagger").update({ "system.equipped.value": true })
        await show()
        await holding("Control", fw.user, () => fw.user.pointer({ keys: "[MouseRight]", target: action("combatWeapons", "Dagger") }))
        await vi.waitUntil(() => item("Dagger").system.damageToItem.value === 1)
        expect(menuEntries()).toEqual([])
        await item("Dagger").update({ "system.damageToItem.value": 0 })
    })

    test("the HUD works for several tokens, which have no menu", async () => {
        const error = vi.spyOn(Hooks, "onError")
        try {
            await selectTokens("Archer", "Hero")
            expect(error).not.toHaveBeenCalled()
        } finally {
            vi.restoreAllMocks()
        }
    })
})
