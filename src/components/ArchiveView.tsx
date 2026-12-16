import { ArchiveIcon, ArchiveRestoreIcon } from 'lucide-solid'
import { For, Show } from 'solid-js'
import { Box, Center, HStack, Stack, Wrap } from 'styled-system/jsx'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Text } from '~/components/ui/text'
import type { BoardItem } from '~/lib/github'
import { labelPalette, paletteName, paletteStyle } from '~/lib/palettes'
import { paletteFor, surfaceStyle } from '~/lib/prefs'
import { app, fieldValues } from '~/lib/store'
import { ItemKindIcon, itemReference } from './ItemKindIcon'

/**
 * Archived items, most recently archived (changed) first, with the header's
 * search and filters applied. A row opens the item; Restore puts it back on
 * the board.
 */
export function ArchiveView() {
  const { state, archivedItems } = app
  const total = () => state.board?.archived.length ?? 0

  return (
    <Box h="full" overflowY="auto" style={surfaceStyle('board')}>
      <Show
        when={archivedItems().length > 0}
        fallback={
          <Center h="full">
            <Stack alignItems="center" gap="3" maxW="sm" textAlign="center">
              <Box color="fg.subtle">
                <ArchiveIcon size={32} />
              </Box>
              <Text fontWeight="semibold">
                {total() > 0 ? 'No matching archived items' : 'Nothing archived'}
              </Text>
              <Text color="fg.muted" textStyle="sm">
                {total() > 0
                  ? 'Clear the search or filters to see every archived item.'
                  : 'Archive a card from its details to clear it off the board. It stays in the project and can be restored here.'}
              </Text>
            </Stack>
          </Center>
        }
      >
        <Stack gap="3" p="4" maxW="5xl" mx="auto">
          <Text textStyle="sm" color="fg.muted">
            {archivedItems().length === total()
              ? `${total()} archived`
              : `${archivedItems().length} of ${total()} archived`}
          </Text>
          <Stack
            gap="0"
            borderWidth="1px"
            borderRadius="l3"
            bg="gray.surface.bg"
            overflow="hidden"
            style={surfaceStyle('cards')}
          >
            <For each={archivedItems()}>{(item) => <ArchivedRow item={item} />}</For>
          </Stack>
        </Stack>
      </Show>
    </Box>
  )
}

function ArchivedRow(props: { item: BoardItem }) {
  const status = () =>
    app.state.board?.status?.options.find((o) => o.id === props.item.statusId) ?? null
  const values = () => fieldValues(props.item, app.state.board?.groupFields ?? [])
  const labels = () => {
    const shown = new Set(values().map((v) => v.option.name.toLowerCase()))
    return props.item.labels.filter((l) => !shown.has(l.name.toLowerCase()))
  }
  const open = () => app.setState('selectedItemId', props.item.id)

  return (
    <HStack
      gap="4"
      px="4"
      py="3"
      cursor="pointer"
      tabIndex={0}
      borderTopWidth="1px"
      _first={{ borderTopWidth: '0' }}
      _hover={{ bg: 'gray.subtle.bg' }}
      _focusVisible={{ focusVisibleRing: 'inside' }}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          open()
        }
      }}
    >
      <Stack gap="1" flex="1" minW="0">
        <HStack gap="1.5" color="fg.muted" textStyle="xs" minW="0">
          <ItemKindIcon item={props.item} />
          <Text as="span" textStyle="xs" truncate>
            {itemReference(props.item)}
          </Text>
        </HStack>
        <Text textStyle="sm" fontWeight="medium" truncate>
          {props.item.title}
        </Text>
        <Show when={status() || values().length > 0 || labels().length > 0}>
          <Wrap gap="1">
            <Show when={status()}>
              {(s) => (
                <Badge
                  size="sm"
                  colorPalette={paletteName(paletteFor(s()))}
                  style={paletteStyle(paletteFor(s()))}
                  title={`${app.state.board?.status?.name ?? 'Status'}: ${s().name}`}
                >
                  {s().name}
                </Badge>
              )}
            </Show>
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
      </Stack>
      <Button
        variant="outline"
        size="xs"
        flexShrink="0"
        onClick={(e) => {
          e.stopPropagation()
          app.restoreItem(props.item.id)
        }}
      >
        <ArchiveRestoreIcon />
        Restore
      </Button>
    </HStack>
  )
}
