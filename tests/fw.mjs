import { join } from "node:path"
import { inject, test as vitestTest } from "vitest"
import { HeadlessFoundry } from "foundryvtt-test-framework/headless"

// Foundry's client boots once per worker process and is shared by every test file.
const fw = await (globalThis.__headlessFoundry ??= new HeadlessFoundry(inject("foundry")).start())

/** Vitest's `test` with the Foundry client as the `fw` fixture. Saves the page HTML on failure. */
export const test = (name, fn) => vitestTest(name, async ({ task }) => {
    await fw.clearChat()
    try {
        await fn({ fw })
    } catch (error) {
        const path = await fw.screenshot(join(import.meta.dirname, "../test-results", `${task.name.replace(/[^\w-]+/g, "-")}.html`))
        error.message += `\nPage HTML at failure: ${path}`
        throw error
    } finally {
        // A dialog left open by a failure would receive the next test's clicks.
        for (const dialog of document.querySelectorAll(".roll-dialog-v2, .value-dialog, .application.dialog")) {
            await foundry.applications.instances.get(dialog.id)?.close()
        }
    }
})
