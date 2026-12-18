import { createListCollection } from '@ark-ui/solid/collection'
import { createMemo, createSignal, For, type JSX, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import { Box } from 'styled-system/jsx'
import * as Combobox from '~/components/ui/combobox'

export interface ComboSelectProps<T> {
  items: readonly T[]
  itemToValue: (item: T) => string
  itemToString: (item: T) => string
  /** Groups the list under headings (projects by owner). */
  groupBy?: (item: T) => string
  /** One heading over an ungrouped list. */
  heading?: string
  value: string | null
  onChange: (value: string) => void
  /** What a row shows; defaults to the item's string. */
  renderItem?: (item: T) => JSX.Element
  label?: string
  /** A section heading (bigger, bold) instead of a form label. */
  strongLabel?: boolean
  placeholder?: string
  /** An icon inside the box, before the text. */
  icon?: JSX.Element
  disabled?: boolean
  /** Render the list in a portal: needed in the header, not inside a dialog or drawer. */
  portal?: boolean
  /** Make the list exactly as wide as the box. */
  sameWidth?: boolean
  size?: Combobox.RootProps['size']
  width?: Combobox.RootProps['width']
  flexShrink?: Combobox.RootProps['flexShrink']
  'aria-label'?: string
  title?: string
}

/**
 * A single-select dropdown built on the combobox, so it looks and focuses like the search box
 * (the accent ring shows on a mouse click too, not only from the keyboard) and can be typed in
 * to filter a long list.
 */
export function ComboSelect<T>(props: ComboSelectProps<T>) {
  // What the user has typed since opening; null shows the selected item's text.
  const [typed, setTyped] = createSignal<string | null>(null)

  const selectedText = () => {
    const item = props.items.find((i) => props.itemToValue(i) === props.value)
    return item ? props.itemToString(item) : ''
  }

  const collection = createMemo(() => {
    const q = typed()?.trim().toLowerCase()
    const matches = (item: T) =>
      `${props.groupBy?.(item) ?? ''} ${props.itemToString(item)}`.toLowerCase().includes(q!)
    return createListCollection<T>({
      items: q ? props.items.filter(matches) : [...props.items],
      itemToValue: props.itemToValue,
      itemToString: props.itemToString,
      groupBy: props.groupBy,
    })
  })

  const row = (item: T) => (
    <Combobox.Item item={item}>
      <Combobox.ItemText>{props.renderItem?.(item) ?? props.itemToString(item)}</Combobox.ItemText>
      <Combobox.ItemIndicator />
    </Combobox.Item>
  )

  const list = () => (
    <Combobox.Positioner>
      <Combobox.Content>
        <Combobox.Empty>No matches</Combobox.Empty>
        <Show
          when={props.groupBy}
          fallback={
            <Combobox.ItemGroup>
              <Show when={props.heading}>
                <Combobox.ItemGroupLabel>{props.heading}</Combobox.ItemGroupLabel>
              </Show>
              <For each={collection().items}>{row}</For>
            </Combobox.ItemGroup>
          }
        >
          <For each={collection().group()}>
            {([group, items]) => (
              <Combobox.ItemGroup>
                <Combobox.ItemGroupLabel>{group}</Combobox.ItemGroupLabel>
                <For each={items}>{row}</For>
              </Combobox.ItemGroup>
            )}
          </For>
        </Show>
      </Combobox.Content>
    </Combobox.Positioner>
  )

  // Clicking in selects the whole text, so typing replaces it. Chromium clears a selection made
  // on focus when the mouse comes up, so that first mouseup is cancelled.
  let justFocused = false

  return (
    <Combobox.Root
      collection={collection()}
      value={props.value ? [props.value] : []}
      inputValue={typed() ?? selectedText()}
      onValueChange={(d) => {
        const v = d.value[0]
        if (v && v !== props.value) props.onChange(v)
      }}
      onInputValueChange={(d) => setTyped(d.reason === 'input-change' ? d.inputValue : null)}
      onOpenChange={() => setTyped(null)}
      openOnClick
      inputBehavior="autohighlight"
      positioning={{ sameWidth: props.sameWidth ?? false }}
      disabled={props.disabled}
      size={props.size ?? 'sm'}
      width={props.width}
      flexShrink={props.flexShrink}
    >
      <Show when={props.label}>
        <Combobox.Label
          textStyle={props.strongLabel ? 'md' : undefined}
          fontWeight={props.strongLabel ? 'semibold' : undefined}
        >
          {props.label}
        </Combobox.Label>
      </Show>
      <Combobox.Control>
        <Show when={props.icon}>
          <Box
            position="absolute"
            insetStart="0"
            top="0"
            bottom="0"
            ps="2.5"
            display="flex"
            alignItems="center"
            color="fg.muted"
            pointerEvents="none"
            zIndex="1"
            css={{ '& svg': { boxSize: '4' } }}
          >
            {props.icon}
          </Box>
        </Show>
        <Combobox.Input
          placeholder={props.placeholder}
          aria-label={props['aria-label']}
          title={props.title}
          ps={props.icon ? '8' : undefined}
          onFocus={(e) => {
            e.currentTarget.select()
            justFocused = true
          }}
          onMouseUp={(e) => {
            if (justFocused) e.preventDefault()
            justFocused = false
          }}
        />
        <Combobox.IndicatorGroup>
          <Combobox.Trigger />
        </Combobox.IndicatorGroup>
      </Combobox.Control>
      <Show when={props.portal} fallback={list()}>
        <Portal>{list()}</Portal>
      </Show>
    </Combobox.Root>
  )
}
