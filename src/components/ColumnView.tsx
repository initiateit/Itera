import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element'
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine'
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { PlusIcon } from 'lucide-solid'
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { HStack, Stack } from 'styled-system/jsx'
import { Badge } from '~/components/ui/badge'
import { IconButton } from '~/components/ui/icon-button'
import { Text } from '~/components/ui/text'
import { Tooltip } from '~/components/ui/tooltip'
import { paletteName, paletteStyle } from '~/lib/palettes'
import { paletteFor, surfaceStyle } from '~/lib/prefs'
import type { Column } from '~/lib/store'
import { CardView } from './CardView'
import { type ColumnData, isCardData } from './dnd'
import { openNewDraft } from './NewDraftDialog'

/** A full-height column: the board without swimlanes. */
export function ColumnView(props: { column: Column }) {
  return (
    <Stack
      gap="0"
      w="72"
      flexGrow="1"
      flexShrink="0"
      h="full"
      borderRadius="l3"
      borderWidth="1px"
      bg="gray.subtle.bg"
      overflow="hidden"
      style={surfaceStyle('columns')}
    >
      <ColumnHeader column={props.column} />
      <CardList column={props.column} laneId={null} scroll />
    </Stack>
  )
}

/** Status badge, card count and the add-draft button. */
export function ColumnHeader(props: { column: Column }) {
  const count = () =>
    props.column.items.length === props.column.total
      ? `${props.column.total}`
      : `${props.column.items.length} of ${props.column.total}`

  return (
    <HStack justify="space-between" gap="2" px="3" pt="3" pb="2">
      <HStack gap="2" minW="0">
        <Badge
          colorPalette={paletteName(paletteFor(props.column))}
          style={paletteStyle(paletteFor(props.column))}
          title={props.column.description}
        >
          {props.column.name}
        </Badge>
        <Text as="span" textStyle="xs" color="fg.muted">
          {count()}
        </Text>
      </HStack>
      <Tooltip content="Add draft">
        <IconButton
          aria-label={`Add draft to ${props.column.name}`}
          size="2xs"
          variant="plain"
          onClick={() => openNewDraft(props.column)}
        >
          <PlusIcon />
        </IconButton>
      </Tooltip>
    </HStack>
  )
}

/**
 * The cards of one column (with swimlanes: of one lane in that column), and
 * the drop target for the space around them. `scroll` makes the list scroll on
 * its own; in the swimlane grid the whole board scrolls instead.
 */
export function CardList(props: { column: Column; laneId: string | null; scroll?: boolean }) {
  let list!: HTMLDivElement
  const [isOver, setIsOver] = createSignal(false)

  onMount(() => {
    const cleanups = [
      dropTargetForElements({
        element: list,
        canDrop: ({ source }) => isCardData(source.data),
        getData: (): ColumnData => ({
          kind: 'column',
          columnId: props.column.id,
          laneId: props.laneId,
        }),
        onDragEnter: () => setIsOver(true),
        onDragLeave: () => setIsOver(false),
        onDrop: () => setIsOver(false),
      }),
    ]
    // Scroll the column when dragging near its top/bottom edge (swimlane cells
    // don't scroll on their own: the board does).
    if (props.scroll) cleanups.push(autoScrollForElements({ element: list }))
    onCleanup(combine(...cleanups))
  })

  return (
    <Stack
      ref={list}
      gap="2"
      p="2"
      pt={props.scroll ? '0' : '2'}
      flex="1"
      minH={props.scroll ? '0' : '20'}
      overflowY={props.scroll ? 'auto' : 'visible'}
      bg={isOver() ? 'gray.subtle.bg.hover' : undefined}
      transition="background 0.1s"
    >
      <For each={props.column.items}>
        {(item) => <CardView item={item} columnId={props.column.id} laneId={props.laneId} />}
      </For>
      <Show when={props.column.items.length === 0 && props.scroll}>
        <Text textStyle="xs" color="fg.subtle" textAlign="center" py="6">
          {props.column.total > 0 ? 'No matching cards' : 'No cards'}
        </Text>
      </Show>
    </Stack>
  )
}
