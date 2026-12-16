import { ArchiveIcon, SquareKanbanIcon } from 'lucide-solid'
import { Show } from 'solid-js'
import { Box } from 'styled-system/jsx'
import { Badge } from '~/components/ui/badge'
import * as Tabs from '~/components/ui/tabs'
import { app, type View } from '~/lib/store'

/** Board / Archived, like the view tabs above a GitHub project. */
export function ViewTabs() {
  const { state, setState } = app
  const archivedCount = () => state.board?.archived.length ?? 0

  return (
    <Show when={state.board}>
      <Box flexShrink="0">
        <Tabs.Root
          size="sm"
          value={state.view}
          onValueChange={(d) => setState('view', d.value as View)}
        >
          <Tabs.List px="4">
            <Tabs.Trigger value="board">
              <SquareKanbanIcon size={16} />
              Board
            </Tabs.Trigger>
            <Tabs.Trigger value="archive">
              <ArchiveIcon size={16} />
              Archived
              <Show when={archivedCount() > 0}>
                <Badge size="sm" variant="subtle">
                  {archivedCount()}
                </Badge>
              </Show>
            </Tabs.Trigger>
            <Tabs.Indicator />
          </Tabs.List>
        </Tabs.Root>
      </Box>
    </Show>
  )
}
