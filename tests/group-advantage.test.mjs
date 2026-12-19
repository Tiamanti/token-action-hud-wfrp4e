import { afterEach, beforeAll, beforeEach, describe, expect, vi } from "vitest"
import { test } from "./fw.mjs"
import { action, actionNames, group, selectTokens } from "./hud.mjs"

describe("group advantage", () => {
    const hero = () => game.actors.getName("Hero")
    const bandit = () => game.actors.getName("Bandit")
    const token = name => canvas.tokens.placeables.find(t => t.name === name)
    const useGroupAdvantage = value => game.settings.set("wfrp4e", "useGroupAdvantage", value)
    const pools = () => game.settings.get("wfrp4e", "groupAdvantageValues")

    const setPools = async (players, enemies) => {
        await game.settings.set("wfrp4e", "groupAdvantageValues", { players, enemies })
        await vi.waitUntil(() => hero().status.advantage.value === players && bandit().status.advantage.value === enemies)
    }

    const use = async (fw, name) => {
        await selectTokens("Hero")
        await fw.user.click(action("combatAdvantage", name))
    }

    const roll = async (fw, value) => {
        const dialog = await fw.waitForElement(".roll-dialog-v2")
        const title = dialog.querySelector(".window-title").textContent
        await fw.queueDiceOverride(100, 1, value)
        await fw.submitDialog()
        await vi.waitUntil(() => !dialog.isConnected)
        await fw.settle()
        return title
    }

    beforeAll(async () => {
        // wfrp4e only passes changes of this setting on to combatants if it has been saved before.
        await game.settings.set("wfrp4e", "groupAdvantageValues", { players: 0, enemies: 0 })
    })

    beforeEach(async () => {
        await useGroupAdvantage(true)
        const combat = await Combat.create({})
        await combat.activate()
        await combat.createEmbeddedDocuments("Combatant", [token("Hero"), token("Bandit")]
            .map(t => ({ tokenId: t.id, sceneId: t.scene.id, actorId: t.actor.id })))
        await setPools(4, 0)
    })

    afterEach(async () => {
        vi.restoreAllMocks()
        game.user.targets.clear()
        await setPools(0, 0)
        await game.combat.delete()
        await useGroupAdvantage(false)
        await hero().deleteEmbeddedDocuments("ActiveEffect", hero().effects.map(e => e.id))
        if (bandit().hasCondition("prone")) await bandit().removeCondition("prone")
    })

    test("actions are only offered when the system setting is on", async () => {
        await selectTokens("Hero")
        expect(actionNames("combatAdvantage")).toHaveLength(5)

        await useGroupAdvantage(false)
        await selectTokens("Hero")
        expect(actionNames("combatAdvantage")).toEqual([])
    })

    test("only affordable actions are offered, and the combat tab shows the pool", async () => {
        for (const [advantage, names] of [
            [0, []],
            [1, ["Batter", "Trick"]],
            [2, ["Batter", "Trick", "Additional Effort", "Flee from Harm"]],
            [4, ["Batter", "Trick", "Additional Effort", "Flee from Harm", "Additional Action"]],
        ]) {
            await setPools(advantage, 0)
            await selectTokens("Hero")
            expect(actionNames("combatAdvantage")).toEqual(names)
            expect(group("categoryCombat").querySelector(".tah-info1").textContent.trim()).toBe(`${advantage}`)
        }
    })

    for (const { name, defence, winner, rolls, after, prone } of [
        { name: "Batter", defence: "Strength", winner: "attacker", rolls: [5, 95], after: { players: 3, enemies: 1 }, prone: true },
        { name: "Batter", defence: "Strength", winner: "defender", rolls: [95, 5], after: { players: 3, enemies: 1 }, prone: false },
        { name: "Trick", defence: "Agility", winner: "attacker", rolls: [5, 95], after: { players: 4, enemies: 0 }, prone: false },
        { name: "Trick", defence: "Agility", winner: "defender", rolls: [95, 5], after: { players: 3, enemies: 1 }, prone: false },
    ]) {
        test(`${name} costs 1 and is opposed with ${defence}: the ${winner} wins`, async ({ fw }) => {
            token("Bandit").setTarget()
            await use(fw, name)
            expect(await roll(fw, rolls[0])).toBe(`${defence} Test – ${name}`)
            await vi.waitUntil(() => pools().players === 3)

            game.user.targets.clear()
            await selectTokens("Bandit")
            await fw.user.click(action("characteristics", defence))
            await roll(fw, rolls[1])

            await expect.poll(() => game.messages.contents.at(-1).content).toContain(`${winner[0].toUpperCase()}${winner.slice(1)} won the <em>${name}</em>`)
            await expect.poll(pools).toEqual(after)
            await expect.poll(() => !!bandit().hasCondition("prone")).toBe(prone)
        })
    }

    test("Additional Effort spends the chosen amount on a bonus to the next test", async ({ fw }) => {
        await use(fw, "Additional Effort")
        await spend(fw, "3")

        await expect.poll(pools).toEqual({ players: 1, enemies: 0 })
        await expect.poll(() => hero().effects.map(e => e.name)).toEqual(["Additional Effort"])
        expect(hero().effects.contents[0].img).toBe("icons/skills/movement/arrows-up-trio-red.webp")

        await selectTokens("Hero")
        await fw.user.click(action("characteristics", "Agility"))
        const dialog = await fw.waitForElement(".roll-dialog-v2")
        // +20 from the effect, +10 from the remaining advantage
        await expect.poll(() => dialog.querySelector("[name=modifier]").value).toBe("30")

        await roll(fw, 50)
        await expect.poll(() => hero().effects.size).toBe(0)
    })

    for (const [problem, amount] of [["more than there is", "5"], ["less than the minimum", "1"], ["something that is not a number", "x"]]) {
        test(`Additional Effort refuses ${problem}`, async ({ fw }) => {
            const notify = vi.spyOn(ui.notifications, "notify")
            await use(fw, "Additional Effort")
            await spend(fw, amount)

            expect(notify).toHaveBeenCalledWith(expect.any(String), "warning", expect.anything())
            expect(game.messages.size).toBe(0)
            expect(hero().effects.size).toBe(0)
            expect(pools().players).toBe(4)
        })
    }

    test("Flee from Harm costs 2 and posts its description", async ({ fw }) => {
        await use(fw, "Flee from Harm")

        await expect.poll(pools).toEqual({ players: 2, enemies: 0 })
        expect(game.messages.contents[0].content).toContain("<h3>Flee from Harm</h3>")
    })

    test("descriptions can be turned off", async ({ fw }) => {
        const show = value => game.settings.set("token-action-hud-wfrp4e", "showAdvantageDescription", value)
        await show(false)
        try {
            await use(fw, "Flee from Harm")
            await expect.poll(pools).toEqual({ players: 2, enemies: 0 })
            expect(game.messages.size).toBe(0)
        } finally {
            await show(true)
        }
    })

    test("Additional Action costs 4 and marks the actor", async ({ fw }) => {
        await use(fw, "Additional Action")

        await expect.poll(pools).toEqual({ players: 0, enemies: 0 })
        expect(hero().effects.map(e => [e.name, e.img])).toEqual([["Additional Action", "icons/skills/movement/feet-winged-boots-brown.webp"]])
    })

    async function spend(fw, amount) {
        const input = await fw.waitForElement(".value-dialog input[name=value]")
        await fw.user.clear(input)
        await fw.user.type(input, amount)
        await fw.user.click(document.querySelector(".value-dialog button[type=submit]"))
        await fw.settle()
    }
})
