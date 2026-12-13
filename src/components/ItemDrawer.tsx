import { createListCollection } from '@ark-ui/solid/collection'
import { openUrl } from '@tauri-apps/plugin-opener'
import { ExternalLinkIcon } from 'lucide-solid'
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  on,
  Show,
} from 'solid-js'
import { Grid, HStack, Stack, Wrap } from 'styled-system/jsx'
import * as Avatar from '~/components/ui/avatar'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { CloseButton } from '~/components/ui/close-button'
import * as Dialog from '~/components/ui/dialog'
import * as Drawer from '~/components/ui/drawer'
import * as Field from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import * as Select from '~/components/ui/select'
import { Text } from '~/components/ui/text'
import { Textarea } from '~/components/ui/textarea'
import type { BoardItem, StatusOption } from '~/lib/github'
import { labelPalette, paletteName, paletteStyle } from '~/lib/palettes'
import { paletteFor, prefs } from '~/lib/prefs'
import { app } from '~/lib/store'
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
  const kindNoun = () =>
    isDraft() ? 'draft' : props.item.kind === 'PULL_REQUEST' ? 'pull request' : 'issue'

  return (
    <>
      <P.Header>
        <HStack gap="1.5" color="fg.muted" textStyle="xs">
          <ItemKindIcon item={props.item} />
          <Text as="span" textStyle="xs">
            {itemReference(props.item)}
          </Text>
          <Show when={props.item.state}>
            <Text as="span" textStyle="xs">
              · {props.item.state!.toLowerCase()}
            </Text>
          </Show>
        </HStack>
        <P.Title>{props.item.title}</P.Title>
      </P.Header>

      <P.Body>
        <Stack gap="6">
          <FieldSelects item={props.item} />

          <Show when={props.item.kind !== 'REDACTED' && props.item.contentId}>
            <Stack gap="1.5">
              <Text textStyle="sm" fontWeight="medium">
                Card colour
              </Text>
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
            <Stack gap="1.5">
              <Text textStyle="sm" fontWeight="medium">
                Labels
              </Text>
              <Wrap gap="1.5">
                <For each={props.item.labels}>
                  {(label) => <Badge colorPalette={labelPalette(label.color)}>{label.name}</Badge>}
                </For>
              </Wrap>
            </Stack>
          </Show>

          <Show when={props.item.assignees.length > 0}>
            <Stack gap="1.5">
              <Text textStyle="sm" fontWeight="medium">
                Assignees
              </Text>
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

          <Show when={isDraft()} fallback={<ReadOnlyBody body={props.item.body} />}>
            <DraftEditor item={props.item} />
          </Show>
        </Stack>
      </P.Body>

      <Show when={props.item.url}>
        {(url) => (
          <P.Footer>
            <Button variant="outline" onClick={() => void openUrl(url())}>
              Open on GitHub
              <ExternalLinkIcon />
            </Button>
          </P.Footer>
        )}
      </Show>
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
  const collection = createMemo(() =>
    createListCollection({
      items: [
        { id: NONE, name: `No ${props.label}`, color: 'GRAY' },
        ...props.options.map((o) => ({ id: o.id, name: o.name, color: o.color })),
      ],
      itemToValue: (o) => o.id,
      itemToString: (o) => o.name,
    }),
  )

  return (
    <Select.Root
      collection={collection()}
      value={[props.value ?? NONE]}
      onValueChange={(d) => {
        const id = d.value[0]
        if (id) props.onChange(id === NONE ? null : id)
      }}
      disabled={props.disabled}
      size="sm"
      width="full"
      positioning={{ sameWidth: true }}
    >
      <Select.Label>{props.label}</Select.Label>
      <Select.Control>
        <Select.Trigger>
          <Select.ValueText />
          <Select.IndicatorGroup>
            <Select.Indicator />
          </Select.IndicatorGroup>
        </Select.Trigger>
      </Select.Control>
      <Select.Positioner>
        <Select.Content>
          <For each={collection().items}>
            {(option) => (
              <Select.Item item={option}>
                <Select.ItemText>
                  <Badge
                    size="sm"
                    colorPalette={paletteName(paletteFor(option))}
                    style={paletteStyle(paletteFor(option))}
                  >
                    {option.name}
                  </Badge>
                </Select.ItemText>
                <Select.ItemIndicator />
              </Select.Item>
            )}
          </For>
        </Select.Content>
      </Select.Positioner>
      <Select.HiddenSelect />
    </Select.Root>
  )
}

/** Status plus every other single-select field (Tag, Priority, Size, ...). */
function FieldSelects(props: { item: BoardItem }) {
  const { state, statusOptions } = app
  return (
    // As many columns as fit: four in the modal, two in a drawer.
    <Grid gridTemplateColumns="repeat(auto-fill, minmax(12rem, 1fr))" gap="4">
      <OptionSelect
        label={state.board?.status?.name ?? 'Status'}
        options={statusOptions()}
        value={props.item.statusId}
        disabled={!state.board?.status}
        onChange={(id) => app.setStatus(props.item.id, id)}
      />
      <For each={state.board?.groupFields ?? []}>
        {(field) => (
          <OptionSelect
            label={field.name}
            options={field.options}
            value={props.item.selects[field.id] ?? null}
            onChange={(id) => app.setField(props.item.id, field.id, id)}
          />
        )}
      </For>
    </Grid>
  )
}

function ReadOnlyBody(props: { body: string }) {
  return (
    <Stack gap="1.5">
      <Text textStyle="sm" fontWeight="medium">
        Description
      </Text>
      <Show
        when={props.body.trim()}
        fallback={
          <Text textStyle="sm" color="fg.subtle">
            No description provided.
          </Text>
        }
      >
        <Markdown>{props.body}</Markdown>
      </Show>
    </Stack>
  )
}

function DraftEditor(props: { item: BoardItem }) {
  const [title, setTitle] = createSignal('')
  const [body, setBody] = createSignal('')

  // Reset the form when a different draft is shown (or it changes remotely).
  createEffect(
    on(
      () => [props.item.id, props.item.title, props.item.body] as const,
      ([, t, b]) => {
        setTitle(t)
        setBody(b)
      },
    ),
  )

  const dirty = () => title() !== props.item.title || body() !== props.item.body

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (title().trim() && dirty()) app.updateDraft(props.item.id, title().trim(), body())
      }}
    >
      <Stack gap="4">
        <Field.Root>
          <Field.Label>Title</Field.Label>
          <Input value={title()} onInput={(e) => setTitle(e.currentTarget.value)} />
        </Field.Root>
        <Field.Root>
          <Field.Label>Description</Field.Label>
          <Textarea
            rows={10}
            placeholder="Markdown supported"
            value={body()}
            onInput={(e) => setBody(e.currentTarget.value)}
          />
        </Field.Root>
        <HStack justify="flex-end">
          <Button
            variant="outline"
            size="sm"
            disabled={!dirty()}
            onClick={() => {
              setTitle(props.item.title)
              setBody(props.item.body)
            }}
          >
            Discard
          </Button>
          <Button type="submit" size="sm" disabled={!dirty() || !title().trim()}>
            Save draft
          </Button>
        </HStack>
      </Stack>
    </form>
  )
}
