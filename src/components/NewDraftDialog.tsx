import { createSignal, Show } from 'solid-js'
import { Stack } from 'styled-system/jsx'
import { Button } from '~/components/ui/button'
import { CloseButton } from '~/components/ui/close-button'
import * as Dialog from '~/components/ui/dialog'
import * as Field from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { app, type Column } from '~/lib/store'

/** A swimlane cell's lane: its grouping field and option (null for "No <field>"). */
export interface DraftLane {
  fieldId: string
  optionId: string | null
  name: string
}

const [target, setTarget] = createSignal<{
  id: string
  name: string
  lane?: DraftLane
} | null>(null)

/** Opens the "new draft issue" dialog for a column, or for one lane of it. */
export const openNewDraft = (column: Pick<Column, 'id' | 'name'>, lane?: DraftLane) =>
  setTarget({ id: column.id, name: column.name, lane })

export function NewDraftDialog() {
  const [title, setTitle] = createSignal('')
  const [body, setBody] = createSignal('')
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const close = () => {
    setTarget(null)
    setTitle('')
    setBody('')
    setError(null)
  }

  const submit = async (e: SubmitEvent) => {
    e.preventDefault()
    const column = target()
    if (!column || !title().trim()) return
    setBusy(true)
    setError(null)
    try {
      await app.createDraft(column.id, title().trim(), body(), column.lane)
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open={!!target()} onOpenChange={(d) => !d.open && close()}>
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content>
          <form onSubmit={submit}>
            <Dialog.Header>
              <Dialog.Title>New draft</Dialog.Title>
              <Dialog.Description>
                Adds a draft issue to {target()?.name}
                {target()?.lane ? ` in ${target()!.lane!.name}` : ''}.
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="4">
                <Field.Root required>
                  <Field.Label>Title</Field.Label>
                  <Input
                    autofocus
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                  />
                </Field.Root>
                <Field.Root invalid={!!error()}>
                  <Field.Label>Description</Field.Label>
                  <Textarea
                    rows={6}
                    placeholder="Markdown supported"
                    value={body()}
                    onInput={(e) => setBody(e.currentTarget.value)}
                  />
                  <Show when={error()}>
                    <Field.ErrorText>{error()}</Field.ErrorText>
                  </Show>
                </Field.Root>
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" loading={busy()} disabled={!title().trim()}>
                Create draft
              </Button>
            </Dialog.Footer>
          </form>
          <Dialog.CloseTrigger asChild={(p) => <CloseButton size="sm" {...p()} />} />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  )
}
