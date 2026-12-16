import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  CopyIcon,
  MinusIcon,
  MonitorIcon,
  MoonIcon,
  RefreshCwIcon,
  Rows3Icon,
  SearchIcon,
  SettingsIcon,
  SquareIcon,
  SunIcon,
  XIcon,
} from 'lucide-solid'
import { createSignal, Match, onCleanup, onMount, Show, Switch } from 'solid-js'
import { Box, HStack } from 'styled-system/jsx'
import * as Avatar from '~/components/ui/avatar'
import { IconButton } from '~/components/ui/icon-button'
import { Input } from '~/components/ui/input'
import { InputGroup } from '~/components/ui/input-group'
import { Kbd } from '~/components/ui/kbd'
import { Tooltip } from '~/components/ui/tooltip'
import type { ProjectSummary } from '~/lib/github'
import { prefs } from '~/lib/prefs'
import { app } from '~/lib/store'
import { cycleThemePreference, themePreference } from '~/lib/theme'
import { ComboSelect } from './ComboSelect'
import { FilterCombobox } from './FilterCombobox'

const isMac = navigator.userAgent.includes('Mac')

export function Header() {
  const { state, setState } = app
  let searchInput: HTMLInputElement | undefined

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInput?.focus()
        searchInput?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    onCleanup(() => window.removeEventListener('keydown', onKey))
  })

  return (
    // Frameless: the header is the title bar. Tauri drags the window from
    // elements marked as a drag region (not their children), and a double
    // click there maximizes it.
    <HStack
      gap="3"
      px="4"
      py="3"
      pr={prefs.frameless ? '2' : '4'}
      // With a board open, the view tabs below draw the line instead.
      borderBottomWidth={state.board ? '0' : '1px'}
      pb={state.board ? '1' : '3'}
      flexShrink="0"
      data-tauri-drag-region={prefs.frameless ? '' : undefined}
    >
      <ProjectSelect />

      <Box flex="1" minW="28" maxW="sm">
        <InputGroup
          size="sm"
          startElement={<SearchIcon />}
          endElement={
            <Kbd size="sm" colorPalette="gray" me="2" hideBelow="lg">
              {isMac ? '⌘K' : 'Ctrl+K'}
            </Kbd>
          }
        >
          <Input
            ref={searchInput}
            size="sm"
            // Room for the shortcut hint, which only shows from lg up.
            css={{ '--input-group-end-space': { base: '{spacing.8}', lg: '{spacing.16}' } }}
            placeholder="Search"
            value={state.search}
            onInput={(e) => setState('search', e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setState('search', '')
                e.currentTarget.blur()
              }
            }}
          />
        </InputGroup>
      </Box>

      <FilterCombobox />

      <GroupBySelect />

      <Box flex="1" alignSelf="stretch" data-tauri-drag-region={prefs.frameless ? '' : undefined} />

      <Tooltip content="Refresh (F5)">
        <IconButton
          aria-label="Refresh board"
          variant="plain"
          size="sm"
          loading={state.boardLoading || state.projectsLoading}
          disabled={!state.projectId}
          onClick={() => void app.loadBoard()}
        >
          <RefreshCwIcon />
        </IconButton>
      </Tooltip>

      <Show when={state.viewer}>
        {(viewer) => (
          <Tooltip content={`Signed in as ${viewer().login}`}>
            <Avatar.Root size="xs" hideBelow="lg">
              <Avatar.Fallback name={viewer().name ?? viewer().login} />
              <Avatar.Image src={viewer().avatarUrl} alt={viewer().login} />
            </Avatar.Root>
          </Tooltip>
        )}
      </Show>

      <ThemeButton />

      <Tooltip content="Settings">
        <IconButton
          aria-label="Settings"
          variant="plain"
          size="sm"
          onClick={() => setState('settingsOpen', true)}
        >
          <SettingsIcon />
        </IconButton>
      </Tooltip>

      <Show when={prefs.frameless}>
        <WindowControls />
      </Show>
    </HStack>
  )
}

/** Minimize, maximize/restore and close, for the frameless window. */
function WindowControls() {
  const win = getCurrentWindow()
  const [maximized, setMaximized] = createSignal(false)

  onMount(() => {
    const sync = () => void win.isMaximized().then(setMaximized)
    sync()
    const unlisten = win.onResized(sync)
    onCleanup(() => void unlisten.then((f) => f()))
  })

  return (
    <HStack gap="0" ml="1">
      <IconButton aria-label="Minimize" variant="plain" size="sm" onClick={() => void win.minimize()}>
        <MinusIcon />
      </IconButton>
      <IconButton
        aria-label={maximized() ? 'Restore' : 'Maximize'}
        variant="plain"
        size="sm"
        onClick={() => void win.toggleMaximize()}
      >
        <Show when={maximized()} fallback={<SquareIcon />}>
          <CopyIcon />
        </Show>
      </IconButton>
      <IconButton
        aria-label="Close"
        variant="plain"
        size="sm"
        _hover={{ bg: 'red.solid.bg', color: 'red.solid.fg' }}
        onClick={() => void win.close()}
      >
        <XIcon />
      </IconButton>
    </HStack>
  )
}

const themeLabel = { system: 'System', light: 'Light', dark: 'Dark' } as const
const nextTheme = { system: 'light', light: 'dark', dark: 'system' } as const

/** Cycles the appearance: System → Light → Dark. */
function ThemeButton() {
  const label = () =>
    `Theme: ${themeLabel[themePreference()]} (click for ${themeLabel[nextTheme[themePreference()]]})`
  return (
    <Tooltip content={label()}>
      <IconButton
        aria-label={label()}
        variant="plain"
        size="sm"
        hideBelow="lg"
        onClick={cycleThemePreference}
      >
        <Switch fallback={<MonitorIcon />}>
          <Match when={themePreference() === 'light'}>
            <SunIcon />
          </Match>
          <Match when={themePreference() === 'dark'}>
            <MoonIcon />
          </Match>
        </Switch>
      </IconButton>
    </Tooltip>
  )
}

function ProjectSelect() {
  const { state } = app

  return (
    <ComboSelect<ProjectSummary>
      items={state.projects}
      itemToValue={(p) => p.id}
      itemToString={(p) => p.title}
      groupBy={(p) => p.owner}
      renderItem={(p) => `${p.title}${p.closed ? ' (closed)' : ''}`}
      value={state.projectId}
      onChange={(id) => void app.selectProject(id)}
      placeholder={state.projectsLoading ? 'Loading projects…' : 'Select a project'}
      aria-label="Project"
      disabled={!state.token || state.projects.length === 0}
      portal
      sameWidth
      width={{ base: '40', lg: '64' }}
      flexShrink="0"
    />
  )
}

const NO_GROUPING = 'none'

/** Splits the board into swimlanes by a single-select field (Tag, Priority, ...). */
function GroupBySelect() {
  const { state } = app

  const options = () => [
    { value: NO_GROUPING, name: 'None' },
    ...(state.board?.groupFields ?? []).map((f) => ({ value: f.id, name: f.name })),
  ]

  return (
    <Show when={state.board && state.board.groupFields.length > 0}>
      <ComboSelect
        items={options()}
        itemToValue={(o) => o.value}
        itemToString={(o) => (o.value === NO_GROUPING ? 'No lanes' : o.name)}
        renderItem={(o) => o.name}
        heading="Swimlanes"
        value={state.groupFieldId ?? NO_GROUPING}
        onChange={(id) => app.setGroupField(id === NO_GROUPING ? null : id)}
        icon={<Rows3Icon />}
        aria-label="Swimlanes"
        title="Swimlanes: group cards by a field"
        portal
        width="36"
        flexShrink="0"
      />
    </Show>
  )
}
