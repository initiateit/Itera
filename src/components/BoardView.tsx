import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element'
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine'
import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
} from 'lucide-solid'
import { Index, type JSX, Match, onCleanup, onMount, Show, Switch } from 'solid-js'
import { Box, Center, HStack, Stack } from 'styled-system/jsx'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { IconButton } from '~/components/ui/icon-button'
import { Spinner } from '~/components/ui/spinner'
import { Text } from '~/components/ui/text'
import { fitWindowToContent } from '~/lib/fit-window'
import { paletteName, paletteStyle } from '~/lib/palettes'
import { paletteFor, surfaceStyle } from '~/lib/prefs'
import { app, type Lane, NO_STATUS, NO_VALUE } from '~/lib/store'
import { ArchiveView } from './ArchiveView'
import { CardList, ColumnHeader, ColumnView } from './ColumnView'
import { isCardData, isColumnData } from './dnd'

export function BoardView() {
  const { state } = app

  return (
    <Box flex="1" minH="0" position="relative">
      <Switch
        fallback={
          <Show when={state.view === 'archive'} fallback={<Board />}>
            <ArchiveView />
          </Show>
        }
      >
        <Match when={!state.ready}>
          <Center h="full">
            <Spinner size="lg" />
          </Center>
        </Match>
        <Match when={!state.token}>
          <EmptyState
            icon={<KeyRoundIcon size={32} />}
            title="Connect to GitHub"
            text="Add a personal access token to load your Projects."
            action={
              <Button size="sm" onClick={() => app.setState('settingsOpen', true)}>
                Add token
              </Button>
            }
          />
        </Match>
        <Match when={!state.projectsLoading && state.projects.length === 0}>
          <EmptyState
            icon={<LayoutDashboardIcon size={32} />}
            title="No projects found"
            text="This token cannot see any Projects. Check its scopes in Settings."
          />
        </Match>
        <Match when={!state.board && state.boardError}>
          {(error) => (
            <EmptyState
              title="Could not load the board"
              text={error()}
              action={
                <Button size="sm" variant="outline" onClick={() => void app.loadBoard()}>
                  Try again
                </Button>
              }
            />
          )}
        </Match>
        <Match when={!state.board}>
          <Center h="full">
            <Spinner size="lg" />
          </Center>
        </Match>
        <Match when={state.board && !state.board.status}>
          <EmptyState
            icon={<LayoutDashboardIcon size={32} />}
            title="No Status field"
            text="This project has no single-select field to use as columns."
          />
        </Match>
      </Switch>
    </Box>
  )
}

function Board() {
  const { columns, groupField, lanes, state } = app
  let scroller!: HTMLDivElement

  onMount(() => {
    // Once per app start, resize the window to fit the board so the
    // horizontal scrollbar is not always there.
    void fitWindowToContent(scroller)

    const cleanup = combine(
      // Scroll the board when dragging near its edges.
      autoScrollForElements({ element: scroller }),
      monitorForElements({
        canMonitor: ({ source }) => isCardData(source.data),
        onDrop: ({ source, location }) => {
          const dragged = source.data
          const target = location.current.dropTargets[0]?.data
          if (!isCardData(dragged) || !target) return
          if (!isCardData(target) && !isColumnData(target)) return

          const field = groupField()
          const lane = target.laneId === null ? null : lanes().find((l) => l.id === target.laneId)
          if (target.laneId !== null && !lane) return
          const column = (lane?.columns ?? columns()).find((c) => c.id === target.columnId)
          if (!column) return

          // Where the card lands among the cards visible in that column (or lane cell).
          const visible = column.items.filter((i) => i.id !== dragged.itemId)
          let index = visible.length
          if (isCardData(target)) {
            if (target.itemId === dragged.itemId) return // dropped on itself
            const overIndex = visible.findIndex((i) => i.id === target.itemId)
            if (overIndex >= 0) {
              index = extractClosestEdge(target) === 'bottom' ? overIndex + 1 : overIndex
            }
          }
          const sameCell = dragged.columnId === column.id && dragged.laneId === target.laneId
          if (sameCell && column.items.findIndex((i) => i.id === dragged.itemId) === index) return

          const afterId = index > 0 ? visible[index - 1].id : null
          app.moveItem(
            dragged.itemId,
            {
              statusId: column.id === NO_STATUS ? null : column.id,
              lane:
                field && lane
                  ? { fieldId: field.id, optionId: lane.id === NO_VALUE ? null : lane.id }
                  : undefined,
            },
            afterId,
          )
        },
      }),
    )
    onCleanup(cleanup)
  })

  return (
    <Box
      ref={scroller}
      h="full"
      overflowX="auto"
      overflowY={groupField() ? 'auto' : 'hidden'}
      opacity={state.boardLoading ? 0.85 : 1}
      style={surfaceStyle('board')}
    >
      <Show
        when={groupField()}
        fallback={
          <HStack alignItems="stretch" gap="3" p="4" h="full" w="max-content" minW="full">
            <Index each={columns()}>{(column) => <ColumnView column={column()} />}</Index>
          </HStack>
        }
      >
        <Stack gap="0" w="max-content" minW="full" px="4" pb="4">
          {/* Column headers stay at the top while the lanes scroll under them. */}
          <HStack
            gap="3"
            position="sticky"
            top="0"
            zIndex="1"
            bg="canvas"
            pt="4"
            pb="1"
            style={surfaceStyle('board')}
          >
            <Index each={columns()}>
              {(column) => (
                <Box
                  w="72"
                  flexGrow="1"
                  flexShrink="0"
                  borderWidth="1px"
                  borderRadius="l3"
                  bg="gray.surface.bg"
                  boxShadow="xs"
                  style={surfaceStyle('headers')}
                >
                  <ColumnHeader column={column()} />
                </Box>
              )}
            </Index>
          </HStack>
          <Index each={lanes()}>{(lane) => <LaneView lane={lane()} />}</Index>
          <Show when={lanes().length === 0}>
            <Text textStyle="sm" color="fg.subtle" textAlign="center" py="10">
              No matching cards
            </Text>
          </Show>
        </Stack>
      </Show>
    </Box>
  )
}

/** One swimlane: a collapsible header, then its cell in every column. */
function LaneView(props: { lane: Lane }) {
  const collapsed = () => app.state.collapsedLanes.includes(props.lane.id)
  const count = () =>
    props.lane.visible === props.lane.total
      ? `${props.lane.total}`
      : `${props.lane.visible} of ${props.lane.total}`

  return (
    <Stack
      gap="2"
      pt="3"
      pb="2"
      px="2"
      mx="-2"
      mt="2"
      borderTopWidth="1px"
      borderRadius="l3"
      style={surfaceStyle('lanes')}
    >
      {/* Sticky so the lane's name stays in view when the board scrolls sideways. */}
      <HStack gap="2" position="sticky" left="4" w="fit-content" maxW="2xl">
        <IconButton
          aria-label={collapsed() ? `Expand ${props.lane.name}` : `Collapse ${props.lane.name}`}
          aria-expanded={!collapsed()}
          size="2xs"
          variant="plain"
          onClick={() => app.toggleLane(props.lane.id)}
        >
          <Show when={collapsed()} fallback={<ChevronDownIcon />}>
            <ChevronRightIcon />
          </Show>
        </IconButton>
        <Badge
          size="xl"
          colorPalette={paletteName(paletteFor(props.lane))}
          style={paletteStyle(paletteFor(props.lane))}
        >
          {props.lane.name}
        </Badge>
        <Text as="span" textStyle="xs" color="fg.muted" flexShrink="0">
          {count()}
        </Text>
        <Show when={props.lane.description}>
          <Text as="span" textStyle="sm" color="fg.muted" truncate>
            {props.lane.description}
          </Text>
        </Show>
      </HStack>
      <Show when={!collapsed()}>
        <HStack gap="3" alignItems="stretch">
          <Index each={props.lane.columns}>
            {(column) => (
              <Stack
                gap="0"
                w="72"
                flexGrow="1"
                flexShrink="0"
                borderWidth="1px"
                borderRadius="l3"
                bg="gray.subtle.bg"
                overflow="hidden"
                style={surfaceStyle('columns')}
              >
                <CardList column={column()} laneId={props.lane.id} />
              </Stack>
            )}
          </Index>
        </HStack>
      </Show>
    </Stack>
  )
}

function EmptyState(props: {
  icon?: JSX.Element
  title: string
  text: string
  action?: JSX.Element
}) {
  return (
    <Center h="full">
      <Stack alignItems="center" gap="3" maxW="sm" textAlign="center">
        <Show when={props.icon}>
          <Box color="fg.subtle">{props.icon}</Box>
        </Show>
        <Text fontWeight="semibold">{props.title}</Text>
        <Text color="fg.muted" textStyle="sm">
          {props.text}
        </Text>
        <Show when={props.action}>
          <HStack>{props.action}</HStack>
        </Show>
      </Stack>
    </Center>
  )
}
