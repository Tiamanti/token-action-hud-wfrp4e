const RENDER_TIMEOUT = 5000

/** Select tokens the way clicking them on the canvas would, and wait for the HUD to show their actions. */
export async function selectTokens(...names) {
    const tokens = names.map(name => {
        const token = canvas.tokens.placeables.find(t => t.name === name)
        if (!token) throw new Error(`There is no token named "${name}"`)
        return token
    })
    const actor = tokens.length === 1 ? tokens[0].actor : null
    return renderedHud(() => {
        tokens.forEach((token, i) => token.control({ releaseOthers: i === 0 }))
        // Without a canvas nothing announces the selection.
        Hooks.callAll("controlToken", tokens.at(-1), true)
    }, hud => hud.hudManager.actor === actor && hud.hudManager.tokens.length === tokens.length)
}

/**
 * Run something that updates the HUD and wait until it has rendered again.
 * @param {Function} trigger
 * @param {(hud: object) => boolean} [until] - ignore renders that do not fulfil this
 * @returns {Promise<HTMLElement>} the HUD
 */
export async function renderedHud(trigger, until = () => true) {
    let hook
    const rendered = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`The HUD did not render within ${RENDER_TIMEOUT}ms`)), RENDER_TIMEOUT)
        hook = Hooks.on("renderTokenActionHud", hud => {
            if (!until(hud)) return
            clearTimeout(timer)
            resolve(hud.element)
        })
    })
    try {
        await trigger()
        return await rendered
    } finally {
        Hooks.off("renderTokenActionHud", hook)
    }
}

const hud = () => game.tokenActionHud.element

/** A tab or list on the HUD, by group id. */
export const group = id => [...hud().querySelectorAll("[data-nest-id]")].find(e => e.dataset.nestId.split("_").at(-1) === id) ?? null

/** The button of an action, by its label. */
export const action = (groupId, label) => actions(groupId).find(b => text(b) === label) ?? null

export const actionNames = groupId => actions(groupId).map(text)

const actions = groupId => [...group(groupId)?.querySelectorAll('[data-part="actionButton"]') ?? []]

const text = button => button.querySelector(".tah-button-text").textContent.trim()

/** Right-click an action and return the labels of the menu that opens. */
export async function openMenu(fw, button) {
    await fw.user.pointer({ keys: "[MouseRight]", target: button })
    await fw.waitForElement("#context-menu li")
    return menuEntries().map(text => text.textContent.trim())
}

export const menuEntries = () => [...document.querySelectorAll("#context-menu li")]

/** TAH Core 2.1.2 attaches its right-click listener once, and loses it when the HUD closes, as other tests make it do. */
export async function resetMenu() {
    await game.tokenActionHud.close({ animate: false })
    game.tokenActionHud._rootListenersAttached = false
}

/** Do something while a modifier key is held, e.g. "Control" or "Alt". */
export async function holding(key, user, callback) {
    await user.keyboard(`{${key}>}`)
    try {
        return await callback()
    } finally {
        await user.keyboard(`{/${key}}`)
        game.keyboard.downKeys.clear()
    }
}
