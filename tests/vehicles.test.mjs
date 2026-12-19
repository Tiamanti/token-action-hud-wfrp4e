import { afterEach, beforeAll, beforeEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, actionNames, group, holding, menuEntries, openMenu, renderedHud, resetMenu, selectTokens } from "./hud.mjs"

describe("vehicles", () => {
    const archer = () => game.actors.getName("Archer")
    const item = (name, type) => vehicle.items.find(i => i.name === name && (!type || i.type === type))
    let vehicle

    const fromPack = async (name, type) => {
        const pack = game.packs.get("wfrp4e-core.items")
        return (await pack.getDocument(pack.index.find(e => e.name === name && e.type === type)._id)).toObject()
    }
    const lastTest = async () => {
        await vi.waitUntil(() => game.messages.contents.some(m => m.system.test))
        return game.messages.contents.find(m => m.system.test).system.test
    }

    // The compendiums used here have no vehicles.
    beforeAll(async () => {
        // wfrp4e 10.2.1 logs an error on every update of a vehicle: it reads autoCalc, which vehicles do not have.
        CONFIG.Actor.dataModels.vehicle.prototype.checkSize = () => {}
        vehicle = await Actor.create({
            name: "Barge",
            type: "vehicle",
            prototypeToken: { actorLink: true },
            system: { vehicleType: "water", characteristics: { t: { initial: 50 } }, status: { wounds: { value: 30, max: 40 } } },
        })
        const bolt = await fromPack("Bolt", "ammunition")
        bolt.system.quantity.value = 10
        await vehicle.createEmbeddedDocuments("Item", [
            await fromPack("Crossbow", "weapon"),
            await fromPack("Dagger", "weapon"),
            bolt,
            { type: "vehicleRole", name: "Lookout", system: { test: "Perception" } },
            { type: "vehicleTest", name: "Navigate", system: { roles: { value: "Lookout", vital: "Lookout" } } },
            { type: "vehicleMod", name: "Iron Plating" },
            { type: "cargo", name: "Wool", system: { encumbrance: { value: 20 } } },
            { type: "trait", name: "Leaky", system: { category: "vehicle", rollable: { value: true } } },
            { type: "extendedTest", name: "Repair Hull", system: { test: { value: "Perception" }, SL: { target: 3 } } },
        ])
        const passenger = { id: archer().id, count: 1, roleIds: [item("Lookout").id] }
        await vehicle.update({ "system.passengers.list": [passenger] })
        await game.scenes.active.createEmbeddedDocuments("Token", [(await vehicle.getTokenDocument({ x: 0, y: 0 })).toObject()])
    })

    beforeEach(async () => {
        await item("Crossbow").update({ "system.equipped.value": true, "system.currentAmmo.value": item("Bolt").id })
        await selectTokens("Barge")
    })

    afterEach(() => vi.restoreAllMocks())

    test("shows what a vehicle has, and nothing only creatures have", async () => {
        const error = vi.spyOn(Hooks, "onError")
        await selectTokens("Barge")
        expect(error).not.toHaveBeenCalled()

        expect(actionNames("characteristics")).toEqual(["Toughness"])
        expect(actionNames("vehicleMorale")).toEqual(expect.arrayContaining(["Morale", "Manann's Mood"]))
        expect(actionNames("vehicleCrew")).toEqual(["Lookout – Archer"])
        expect(actionNames("vehicleTest")).toEqual(["Navigate"])
        expect(actionNames("extendedTests")).toEqual(["Repair Hull"])
        expect(actionNames("traits")).toEqual(["Leaky"])
        expect(actionNames("combatWeapons")).toEqual(["Crossbow"])
        expect(actionNames("weapons")).toEqual(["Crossbow", "Dagger"])
        expect(actionNames("ammunition")).toEqual(["Bolt"])
        expect(actionNames("cargo")).toEqual(["Wool"])
        expect(actionNames("vehicleMod")).toEqual(["Iron Plating"])
        expect(actionNames("conditions")).toContain("Ablaze")
        for (const id of ["combatBasic", "combatArmour", "skillsBasic", "character"]) expect(actionNames(id)).toEqual([])
        expect(actionNames("combat")).toEqual(["Roll for Initiative"])
    })

    test("shows the wounds on the character tab", async () => {
        expect(group("categoryCharacteristics").querySelector(".tah-info1").textContent.trim()).toBe("30/40")
    })

    test("a land vehicle has no mood", async () => {
        await renderedHud(() => vehicle.update({ "system.vehicleType": "land" }))
        try {
            await selectTokens("Barge")
            expect(actionNames("vehicleMorale")).toEqual(["Morale"])
        } finally {
            await vehicle.update({ "system.vehicleType": "water" })
        }
    })

    test("Toughness is tested by the vehicle", async ({ fw }) => {
        // With this on, wfrp4e 10.2.1 logs an error, as a vehicle has no advantage. It rolls all the same.
        await game.settings.set("wfrp4e", "autoFillAdvantage", false)
        try {
            await holding("Alt", fw.user, () => fw.user.click(action("characteristics", "Toughness")))
            const { actor, result } = await lastTest()
            expect(actor.name).toBe("Barge")
            expect(result.target).toBeGreaterThanOrEqual(50)
        } finally {
            await game.settings.set("wfrp4e", "autoFillAdvantage", true)
        }
    })

    test("a crew role is tested by the crew member", async ({ fw }) => {
        await holding("Alt", fw.user, () => fw.user.click(action("vehicleCrew", "Lookout – Archer")))
        const { actor, item } = await lastTest()
        expect(actor.name).toBe("Archer")
        expect(item.name).toBe("Perception")
    })

    test("a crew test asks the crew in the chat", async ({ fw }) => {
        await fw.user.click(action("vehicleTest", "Navigate"))
        await vi.waitUntil(() => game.messages.size === 1)
        expect(game.messages.contents[0].content).toContain("Archer")
    })

    test("an extended test is made by a passenger", async ({ fw }) => {
        await holding("Alt", fw.user, () => fw.user.click(action("extendedTests", "Repair Hull")))
        expect((await lastTest()).actor.name).toBe("Archer")
    })

    test("a trait is posted, not rolled", async ({ fw }) => {
        await fw.user.click(action("traits", "Leaky"))
        await vi.waitUntil(() => game.messages.size === 1)
        expect(game.messages.contents[0].system.test).toBeUndefined()
    })

    for (const [name, button] of [["Morale", "rollMorale"], ["Manann's Mood", "rollMood"]]) {
        test(`${name} opens the window for rolling it`, async ({ fw }) => {
            await fw.user.click(action("vehicleMorale", name))
            const window = await fw.waitForElement(".vehicle-modifiers")
            expect(window.querySelector('[data-action="roll"]'), button).not.toBeNull()
            await foundry.applications.instances.get(window.id).close()
        })
    }

    test("a passenger reloads and fires its crossbow", async ({ fw }) => {
        await resetMenu()
        await selectTokens("Barge")
        // Clicking an empty weapon reloads it.
        await fw.queueDiceOverride(100, 1, 1)
        await fw.user.click(action("combatWeapons", "Crossbow"))
        await fw.submitDialog()
        await vi.waitUntil(() => item("Crossbow").system.loaded.value)
        expect((await lastTest()).actor.name).toBe("Archer")
        await vi.waitUntil(() => !item("Reloading Crossbow"))
        await fw.settle()

        await fw.clearChat()
        await selectTokens("Barge")
        await fw.queueDiceOverride(100, 1, 25)
        await fw.user.click(action("combatWeapons", "Crossbow"))
        await fw.submitDialog()
        const attack = await lastTest()
        expect(attack.actor.name).toBe("Archer")
        expect(attack.item.name).toBe("Crossbow")
        await vi.waitUntil(() => !item("Crossbow").system.loaded.value)
        await vi.waitUntil(() => item("Bolt").system.quantity.value === 9)
        await fw.settle()

        await selectTokens("Barge")
        const menu = await openMenu(fw, action("combatWeapons", "Crossbow"))
        expect(menu).toContain("Reload")
        await fw.user.click(menuEntries().find(li => li.textContent.trim() === "Reload"))
        await fw.waitForElement(".roll-dialog-v2")
    })

    test("a vehicle has no offhand", async ({ fw }) => {
        await resetMenu()
        await selectTokens("Barge")
        expect(await openMenu(fw, action("weapons", "Dagger"))).toEqual(["Equip", "Open Item Sheet"])
        ui.context?.close({ animate: false })
    })

    test("without passengers nobody can fire, and the user is told", async ({ fw }) => {
        const { list } = vehicle.toObject().system.passengers
        await vehicle.update({ "system.passengers.list": [] })
        try {
            await selectTokens("Barge")
            expect(actionNames("vehicleCrew")).toEqual([])
            const error = vi.spyOn(ui.notifications, "error")
            await fw.user.click(action("combatWeapons", "Crossbow"))
            await vi.waitUntil(() => error.mock.calls.some(([message]) => message === "ERROR.NoAvailableActors"))
            expect(document.querySelector(".roll-dialog-v2")).toBeNull()
        } finally {
            await vehicle.update({ "system.passengers.list": list })
        }
    })
})
