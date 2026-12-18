import { openUrl } from '@tauri-apps/plugin-opener'
import { ArchiveIcon, ArchiveRestoreIcon, CircleDotIcon, ExternalLinkIcon } from 'lucide-solid'
import {
  type Component,
  createEffect,
  createSignal,
  createUniqueId,
  For,
  type JSX,
  on,
  onCleanup,
  Show,
} from 'solid-js'
import { Box, Grid, HStack, Stack, Wrap } from 'styled-system/jsx'
import * as Avatar from '~/components/ui/avatar'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { CloseButton } from '~/components/ui/close-button'
import * as Dialog from '~/components/ui/dialog'
import * as Drawer from '~/components/ui/drawer'
import * as Field from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Text } from '~/components/ui/text'
import { Textarea } from '~/components/ui/textarea'
import { type BoardItem, fetchIssueRepos, type RepoOption, type StatusOption } from '~/lib/github'
import { labelPalette, paletteName, paletteStyle } from '~/lib/palettes'
import { paletteFor, prefs } from '~/lib/prefs'
import { app } from '~/lib/store'
import { ComboSelect } from './ComboSelect'
import { ItemKindIcon, itemReference } from './ItemKindIcon'
import { Markdown } from './Markdown'
import { SwatchPicker } from './SwatchPicker'

/** Header, title, body and footer of either a Drawer or a Dialog. */
interface Parts {
  Header: Component<{ children: JSX.Element }>
  Title: Component<{ children: JSX.Element }>
  Body: Component<{ children: JSX.Element }>
  Footer: Component<{ children: JSX.Element }>
}

/** Task details, as a drawer on the right or left or as a centred modal (Settings). */
export function ItemDrawer() {
  const { setState, selectedItem } = app

  // Keep showing the last item while the panel animates closed.
  const [shown, setShown] = createSignal<BoardItem | null>(null)
  createEffect(() => {
    const item = selectedItem()
    if (item) setShown(item)
  })

  const open = () => !!selectedItem()
  const onOpenChange = (d: { open: boolean }) => !d.open && setState('selectedItemId', null)

  return (
    <Show
      when={prefs.detailView === 'modal'}
      fallback={
        <Drawer.Root
          open={open()}
          onOpenChange={onOpenChange}
          size="md"
          placement={prefs.detailView === 'left' ? 'start' : 'end'}
        >
          <Drawer.Backdrop />
          <Drawer.Positioner>
            <Drawer.Content>
              <Show when={shown()}>{(item) => <ItemDetails item={item()} parts={Drawer} />}</Show>
              <Drawer.CloseTrigger asChild={(p) => <CloseButton size="sm" {...p()} />} />
            </Drawer.Content>
          </Drawer.Positioner>
        </Drawer.Root>
      }
    >
      <Dialog.Root open={open()} onOpenChange={onOpenChange} size="4xl">
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Show when={shown()}>{(item) => <ItemDetails item={item()} parts={Dialog} />}</Show>
            <Dialog.CloseTrigger asChild={(p) => <CloseButton size="sm" {...p()} />} />
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>
    </Show>
  )
}

function ItemDetails(props: { item: BoardItem; parts: Parts }) {
  const P = props.parts
  const isDraft = () => props.item.kind === 'DRAFT_ISSUE'
  const archived = () => props.item.archived
  const kindNoun = () =>
    isDraft() ? 'draft' : props.item.kind === 'PULL_REQUEST' ? 'pull request' : 'issue'
  const editingDraft = () => isDraft() && !archived()

  // The draft form's state lives here so its buttons can sit in the footer.
  const draft = createDraftForm(() => props.item)
  const draftFormId = createUniqueId()
  // While a repository is being picked, the convert controls take the footer's room.
  const [picking, setPicking] = createSignal(false)
  createEffect(on(() => props.item.id, () => setPicking(false), { defer: true }))

  return (
    <>
      <P.Header>
        <Stack gap="2.5">
          <HStack gap="2" color="fg.muted" textStyle="sm">
            <ItemKindIcon item={props.item} size={16} />
            <Text as="span">{itemReference(props.item)}</Text>
            <Show when={props.item.state}>
              <Text as="span">· {props.item.state!.toLowerCase()}</Text>
            </Show>
          </HStack>
          <P.Title>{props.item.title}</P.Title>
        </Stack>
      </P.Header>

      <P.Body>
        <Stack gap="6">
          <Show when={archived()}>
            <HStack
              gap="2"
              px="3"
              py="2"
              borderWidth="1px"
              borderRadius="l2"
              bg="gray.subtle.bg"
              color="fg.muted"
              textStyle="sm"
            >
              <ArchiveIcon size={16} />
              Archived: it is off the board. Restore it to change it.
            </HStack>
          </Show>

          <FieldSelects item={props.item} disabled={archived()} />

          <Show when={!archived() && props.item.kind !== 'REDACTED' && props.item.contentId}>
            <Stack gap="2">
              <SectionLabel>Card colour</SectionLabel>
              <SwatchPicker
                label="Card colour"
                value={props.item.color}
                live={false}
                onChange={(c) => app.setCardColor(props.item.id, c)}
              />
              <Text textStyle="xs" color="fg.muted">
                {`Saved in the ${kindNoun()}'s description as a hidden comment, so it follows the task everywhere.`}
              </Text>
            </Stack>
          </Show>

          <Show when={props.item.labels.length > 0}>
            <Stack gap="2">
              <SectionLabel>Labels</SectionLabel>
              <Wrap gap="1.5">
                <For each={props.item.labels}>
                  {(label) => <Badge colorPalette={labelPalette(label.color)}>{label.name}</Badge>}
                </For>
              </Wrap>
            </Stack>
          </Show>

          <Show when={props.item.assignees.length > 0}>
            <Stack gap="2">
              <SectionLabel>Assignees</SectionLabel>
              <Wrap gap="3">
                <For each={props.item.assignees}>
                  {(person) => (
                    <HStack gap="2">
                      <Avatar.Root size="xs">
                        <Avatar.Fallback name={person.login} />
                        <Avatar.Image src={person.avatarUrl} alt={person.login} />
                      </Avatar.Root>
                      <Text textStyle="sm">{person.login}</Text>
                    </HStack>
                  )}
                </For>
              </Wrap>
            </Stack>
          </Show>

          <Show when={editingDraft()} fallback={<ReadOnlyBody body={props.item.body} />}>
            <DraftEditor form={draft} id={draftFormId} />
          </Show>
        </Stack>
      </P.Body>

      <P.Footer>
        <HStack gap="2" width="full" flexWrap="wrap">
          <Show
            when={archived()}
            fallback={
              <Button variant="outline" onClick={() => app.archiveItem(props.item.id)}>
                <ArchiveIcon />
                Archive
              </Button>
            }
          >
            <Button variant="outline" onClick={() => app.restoreItem(props.item.id)}>
              <ArchiveRestoreIcon />
              Restore
            </Button>
          </Show>
          <HStack gap="2" flex="1" justify="flex-end">
            <Show when={editingDraft()}>
              <ConvertToIssue item={props.item} picking={picking()} onPickingChange={setPicking} />
              <Show when={!picking()}>
                <Button variant="outline" disabled={!draft.dirty()} onClick={draft.reset}>
                  Discard
                </Button>
                <Button type="submit" form={draftFormId} disabled={!draft.canSave()}>
                  Save draft
                </Button>
              </Show>
            </Show>
            <Show when={props.item.url}>
              {(url) => (
                <Button variant="outline" onClick={() => void openUrl(url())}>
                  Open on GitHub
                  <ExternalLinkIcon />
                </Button>
              )}
            </Show>
          </HStack>
        </HStack>
      </P.Footer>
    </>
  )
}

const NONE = '__none__'

/** Picks one option of a single-select field, or "No <field>". */
function OptionSelect(props: {
  label: string
  options: readonly StatusOption[]
  value: string | null
  disabled?: boolean
  onChange: (optionId: string | null) => void
}) {
  const options = () => [
    { id: NONE, name: `No ${props.label}`, color: 'GRAY' },
    ...props.options.map((o) => ({ id: o.id, name: o.name, color: o.color })),
  ]

  return (
    <ComboSelect
      label={props.label}
      items={options()}
      itemToValue={(o) => o.id}
      itemToString={(o) => o.name}
      renderItem={(option) => (
        <Badge
          size="sm"
          colorPalette={paletteName(paletteFor(option))}
          style={paletteStyle(paletteFor(option))}
        >
          {option.name}
        </Badge>
      )}
      value={props.value ?? NONE}
      onChange={(id) => props.onChange(id === NONE ? null : id)}
      disabled={props.disabled}
      strongLabel
      sameWidth
      width="full"
    />
  )
}

/** Status plus every other single-select field (Tag, Priority, Size, ...). */
function FieldSelects(props: { item: BoardItem; disabled?: boolean }) {
  const { state, statusOptions } = app
  return (
    // As many columns as fit: four in the modal, two in a drawer.
    <Grid gridTemplateColumns="repeat(auto-fill, minmax(12rem, 1fr))" gap="4">
      <OptionSelect
        label={state.board?.status?.name ?? 'Status'}
        options={statusOptions()}
        value={props.item.statusId}
        disabled={props.disabled || !state.board?.status}
        onChange={(id) => app.setStatus(props.item.id, id)}
      />
      <For each={state.board?.groupFields ?? []}>
        {(field) => (
          <OptionSelect
            label={field.name}
            options={field.options}
            value={props.item.selects[field.id] ?? null}
            disabled={props.disabled}
            onChange={(id) => app.setField(props.item.id, field.id, id)}
          />
        )}
      </For>
    </Grid>
  )
}

/** A section's heading in the details. */
function SectionLabel(props: { children: JSX.Element }) {
  return (
    <Text textStyle="md" fontWeight="semibold">
      {props.children}
    </Text>
  )
}

function ReadOnlyBody(props: { body: string }) {
  return (
    <Stack gap="2">
      <SectionLabel>Description</SectionLabel>
      <Box px="4" py="3.5" borderWidth="1px" borderRadius="l2">
        <Show
          when={props.body.trim()}
          fallback={
            <Text textStyle="md" color="fg.subtle">
              No description provided.
            </Text>
          }
        >
          <Markdown>{props.body}</Markdown>
        </Show>
      </Box>
    </Stack>
  )
}

type DraftForm = ReturnType<typeof createDraftForm>

/** Title and body being edited for a draft, reset when another draft is shown or it changes. */
function createDraftForm(item: () => BoardItem) {
  const [title, setTitle] = createSignal('')
  const [body, setBody] = createSignal('')

  createEffect(
    on(
      () => [item().id, item().title, item().body] as const,
      ([, t, b]) => {
        setTitle(t)
        setBody(b)
      },
    ),
  )

  const dirty = () => title() !== item().title || body() !== item().body
  return {
    title,
    setTitle,
    body,
    setBody,
    dirty,
    canSave: () => dirty() && !!title().trim(),
    reset: () => {
      setTitle(item().title)
      setBody(item().body)
    },
    save: () => app.updateDraft(item().id, title().trim(), body()),
  }
}

/** The draft's fields; its Discard and Save buttons are in the footer (`form={id}`). */
function DraftEditor(props: { form: DraftForm; id: string }) {
  const f = props.form
  return (
    <form
      id={props.id}
      onSubmit={(e) => {
        e.preventDefault()
        if (f.canSave()) f.save()
      }}
    >
      <Stack gap="4">
        <Field.Root>
          <Field.Label textStyle="md" fontWeight="semibold">
            Title
          </Field.Label>
          <Input value={f.title()} onInput={(e) => f.setTitle(e.currentTarget.value)} />
        </Field.Root>
        <Field.Root>
          <Field.Label textStyle="md" fontWeight="semibold">
            Description
          </Field.Label>
          <Textarea
            rows={10}
            textStyle="md"
            py="3"
            placeholder="Markdown supported"
            value={f.body()}
            onInput={(e) => f.setBody(e.currentTarget.value)}
          />
        </Field.Root>
      </Stack>
    </form>
  )
}

/**
 * "Convert to issue": picks a repository (the project's linked ones first),
 * then asks GitHub to turn the draft into an issue there. The card stays put.
 */
function ConvertToIssue(props: {
  item: BoardItem
  picking: boolean
  onPickingChange: (picking: boolean) => void
}) {
  const picking = () => props.picking
  const setPicking = (v: boolean) => props.onPickingChange(v)
  const [repos, setRepos] = createSignal<RepoOption[] | null>(null)
  const [loadError, setLoadError] = createSignal<string | null>(null)
  const [repoId, setRepoId] = createSignal<string | null>(null)
  const [busy, setBusy] = createSignal(false)
  let alive = true
  onCleanup(() => {
    alive = false
  })

  async function start() {
    setPicking(true)
    if (repos()) return
    const { state } = app
    if (!state.token || !state.board) return
    setLoadError(null)
    try {
      const list = await fetchIssueRepos(state.token, state.board.project.id)
      if (!alive) return
      setRepos(list)
      if (!repoId() && list.length) setRepoId(list[0].id)
    } catch (e) {
      if (alive) setLoadError(e instanceof Error ? e.message : String(e))
    }
  }

  async function convert() {
    const id = repoId()
    if (!id) return
    setBusy(true)
    const ok = await app.convertDraft(props.item.id, id)
    if (!alive) return
    setBusy(false)
    if (ok) setPicking(false)
  }

  return (
    <Show
      when={picking()}
      fallback={
        <Button variant="outline" onClick={() => void start()}>
          <CircleDotIcon />
          Convert to issue
        </Button>
      }
    >
      <HStack gap="2" width="full" justify="flex-end">
        <Show
          when={repos()}
          fallback={
            <Text textStyle="sm" color={loadError() ? 'error' : 'fg.muted'} flex="1" truncate>
              {loadError() ?? 'Loading repositories…'}
            </Text>
          }
        >
          {(list) => (
            <Show
              when={list().length > 0}
              fallback={
                <Text textStyle="sm" color="fg.muted" flex="1">
                  No repositories this token can open issues in.
                </Text>
              }
            >
              <ComboSelect
                aria-label="Repository"
                placeholder="Repository"
                items={list()}
                itemToValue={(r) => r.id}
                itemToString={(r) => r.nameWithOwner}
                groupBy={(r) => (r.linked ? 'Linked to this project' : 'Your repositories')}
                value={repoId()}
                onChange={setRepoId}
                disabled={busy()}
                width="full"
                sameWidth
              />
            </Show>
          )}
        </Show>
        <Button variant="outline" disabled={busy()} onClick={() => setPicking(false)}>
          Cancel
        </Button>
        <Button loading={busy()} disabled={!repoId()} onClick={() => void convert()}>
          Convert
        </Button>
      </HStack>
    </Show>
  )
}
