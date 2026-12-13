import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine'
import { draggable, dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import {
  attachClosestEdge,
  type Edge,
  extractClosestEdge,
} from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge'
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { Box, HStack, Wrap } from 'styled-system/jsx'
import * as Avatar from '~/components/ui/avatar'
import { Badge } from '~/components/ui/badge'
import * as Card from '~/components/ui/card'
import { Text } from '~/components/ui/text'
import type { BoardItem } from '~/lib/github'
import { labelPalette, paletteName, paletteStyle } from '~/lib/palettes'
import { paletteFor, surfaceStyle, swatchColor } from '~/lib/prefs'
import { app, cardColor, fieldValues } from '~/lib/store'
import { type CardData, isCardData } from './dnd'
import { ItemKindIcon, itemReference } from './ItemKindIcon'

export function CardView(props: { item: BoardItem; columnId: string; laneId: string | null }) {
  let el!: HTMLDivElement
  const [dragging, setDragging] = createSignal(false)
  const [edge, setEdge] = createSignal<Edge | null>(null)

  const data = (): CardData => ({
    kind: 'card',
    itemId: props.item.id,
    columnId: props.columnId,
    laneId: props.laneId,
  })

  onMount(() => {
    const cleanup = combine(
      draggable({
        element: el,
        getInitialData: data,
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => isCardData(source.data),
        getData: ({ input, element }) =>
          attachClosestEdge(data(), { input, element, allowedEdges: ['top', 'bottom'] }),
        getIsSticky: () => true,
        onDrag: ({ self, source }) =>
          setEdge(source.data.itemId === props.item.id ? null : extractClosestEdge(self.data)),
        onDragLeave: () => setEdge(null),
        onDrop: () => setEdge(null),
      }),
    )
    onCleanup(cleanup)
  })

  const open = () => app.setState('selectedItemId', props.item.id)

  // Field values first (Priority, Tag, ...), as on GitHub; then issue labels,
  // minus any that just repeat a field value (a "Security" label and Tag).
  const values = () => fieldValues(props.item, app.state.board?.groupFields ?? [])
  const labels = () => {
    const shown = new Set(values().map((v) => v.option.name.toLowerCase()))
    return props.item.labels.filter((l) => !shown.has(l.name.toLowerCase()))
  }

  // A coloured card: a stripe down its leading edge, a light tint over the
  // card background (the Cards surface colour, if one is set) and its border.
  const style = () => {
    const color = cardColor(props.item, app.state.board)
    const surface = surfaceStyle('cards')
    if (!color) return surface
    const c = swatchColor(color)
    const base = surface?.['background-color'] ?? 'var(--colors-gray-surface-bg)'
    return {
      'background-color': `color-mix(in oklab, ${c} 10%, ${base})`,
      'border-color': `color-mix(in oklab, ${c} 40%, var(--colors-border))`,
      'box-shadow': `inset 3px 0 0 0 ${c}`,
    }
  }

  return (
    <Card.Root
      ref={el}
      flexShrink="0"
      overflow="visible"
      cursor="grab"
      tabIndex={0}
      opacity={dragging() ? 0.4 : 1}
      style={style()}
      onClick={open}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          open()
        }
      }}
    >
      <Card.Body px="4" py="3" gap="2">
        <HStack gap="1.5" color="fg.muted" textStyle="xs" minW="0">
          <ItemKindIcon item={props.item} />
          <Text as="span" textStyle="xs" truncate>
            {itemReference(props.item)}
          </Text>
        </HStack>

        <Text textStyle="sm" fontWeight="medium" lineClamp="3">
          {props.item.title}
        </Text>

        <Show when={values().length > 0 || labels().length > 0}>
          <Wrap gap="1">
            <For each={values()}>
              {({ field, option }) => (
                <Badge
                  size="sm"
                  colorPalette={paletteName(paletteFor(option))}
                  style={paletteStyle(paletteFor(option))}
                  title={`${field.name}: ${option.name}`}
                >
                  {option.name}
                </Badge>
              )}
            </For>
            <For each={labels()}>
              {(label) => (
                <Badge size="sm" colorPalette={labelPalette(label.color)} title="Label">
                  {label.name}
                </Badge>
              )}
            </For>
          </Wrap>
        </Show>

        <Show when={props.item.assignees.length > 0}>
          <HStack gap="1">
            <For each={props.item.assignees}>
              {(person) => (
                <Avatar.Root size="2xs" title={person.login}>
                  <Avatar.Fallback name={person.login} />
                  <Avatar.Image src={person.avatarUrl} alt={person.login} />
                </Avatar.Root>
              )}
            </For>
          </HStack>
        </Show>
      </Card.Body>

      {/* Drop indicator: where the dragged card will land. */}
      <Show when={edge()}>
        {(e) => (
          <Box
            position="absolute"
            left="0"
            right="0"
            h="0.5"
            borderRadius="full"
            bg="colorPalette.solid.bg"
            pointerEvents="none"
            top={e() === 'top' ? '-1.5' : undefined}
            bottom={e() === 'bottom' ? '-1.5' : undefined}
          />
        )}
      </Show>
    </Card.Root>
  )
}
