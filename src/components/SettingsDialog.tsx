import { createListCollection } from '@ark-ui/solid/collection'
import { openUrl } from '@tauri-apps/plugin-opener'
import { ExternalLinkIcon, RotateCcwIcon } from 'lucide-solid'
import { createEffect, createMemo, createSignal, For, type JSX, Show } from 'solid-js'
import { Box, HStack, Stack } from 'styled-system/jsx'
import * as Avatar from '~/components/ui/avatar'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { CloseButton } from '~/components/ui/close-button'
import * as Dialog from '~/components/ui/dialog'
import * as Field from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import * as SegmentGroup from '~/components/ui/segment-group'
import * as Select from '~/components/ui/select'
import * as Switch from '~/components/ui/switch'
import * as Tabs from '~/components/ui/tabs'
import { Text } from '~/components/ui/text'
import type { SelectField } from '~/lib/github'
import { optionPalette, paletteName, paletteStyle } from '~/lib/palettes'
import {
  type DetailView,
  FONT_PRESETS,
  paletteFor,
  prefs,
  resetColors,
  SURFACES,
  setOptionColor,
  setPrefs,
  setSurface,
} from '~/lib/prefs'
import { app } from '~/lib/store'
import { setThemePreference, type ThemePreference, themePreference } from '~/lib/theme'
import { SwatchPicker } from './SwatchPicker'

// Classic PAT scopes: `project` (read/write Projects), `repo` (issues and PRs
// in private repos), `read:org` (list organization projects).
const NEW_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=project,repo,read:org&description=Kanban%20desktop'

type Tab = 'account' | 'appearance' | 'colors'

export function SettingsDialog() {
  const { state, setState } = app
  const [tab, setTab] = createSignal<Tab>('account')

  // Without a token there is nothing else to do yet: open on Account.
  createEffect(() => {
    if (state.settingsOpen && !state.token) setTab('account')
  })

  return (
    <Dialog.Root
      open={state.settingsOpen}
      onOpenChange={(d) => setState('settingsOpen', d.open)}
      size="2xl"
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>Settings</Dialog.Title>
          </Dialog.Header>

          <Dialog.Body>
            <Tabs.Root width="full" value={tab()} onValueChange={(d) => setTab(d.value as Tab)}>
              <Tabs.List>
                <Tabs.Trigger value="account">Account</Tabs.Trigger>
                <Tabs.Trigger value="appearance">Appearance</Tabs.Trigger>
                <Tabs.Trigger value="colors">Colours</Tabs.Trigger>
                <Tabs.Indicator />
              </Tabs.List>
              <Tabs.Content value="account">
                <AccountTab />
              </Tabs.Content>
              <Tabs.Content value="appearance">
                <AppearanceTab />
              </Tabs.Content>
              <Tabs.Content value="colors">
                <ColorsTab />
              </Tabs.Content>
            </Tabs.Root>
          </Dialog.Body>

          <Dialog.CloseTrigger asChild={(p) => <CloseButton size="sm" {...p()} />} />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  )
}

// ---- Account ------------------------------------------------------------------

function AccountTab() {
  const { state, setState } = app
  const [token, setToken] = createSignal('')
  const [error, setError] = createSignal<string | null>(null)
  const [busy, setBusy] = createSignal(false)

  // Fresh form each time the dialog opens.
  createEffect(() => {
    if (state.settingsOpen) {
      setToken('')
      setError(null)
    }
  })

  const save = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!token().trim()) return
    setBusy(true)
    setError(null)
    try {
      await app.saveToken(token())
      setState('settingsOpen', false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await app.removeToken()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save}>
      <Stack gap="5" pt="2">
        <Text textStyle="sm" color="fg.muted">
          The token is checked against GitHub, then kept in your system's credential store.
        </Text>

        <Show when={state.viewer}>
          {(viewer) => (
            <HStack gap="3">
              <Avatar.Root size="sm">
                <Avatar.Fallback name={viewer().name ?? viewer().login} />
                <Avatar.Image src={viewer().avatarUrl} alt={viewer().login} />
              </Avatar.Root>
              <Stack gap="0">
                <Text textStyle="sm" fontWeight="medium">
                  {viewer().name ?? viewer().login}
                </Text>
                <Text textStyle="xs" color="fg.muted">
                  Connected as @{viewer().login}
                </Text>
              </Stack>
            </HStack>
          )}
        </Show>

        <Field.Root invalid={!!error()}>
          <Field.Label>
            {state.token ? 'Replace personal access token' : 'Personal access token'}
          </Field.Label>
          <Input
            type="password"
            autocomplete="off"
            spellcheck={false}
            placeholder="ghp_… or github_pat_…"
            value={token()}
            onInput={(e) => setToken(e.currentTarget.value)}
          />
          <Show
            when={error()}
            fallback={<Field.HelperText>Classic token scopes: project, repo, read:org.</Field.HelperText>}
          >
            <Field.ErrorText>{error()}</Field.ErrorText>
          </Show>
        </Field.Root>

        <HStack justify="space-between" gap="2">
          <Button variant="plain" size="sm" onClick={() => void openUrl(NEW_TOKEN_URL)}>
            Create a token on GitHub
            <ExternalLinkIcon />
          </Button>
          <HStack gap="2">
            <Show when={state.token}>
              <Button variant="plain" colorPalette="red" disabled={busy()} onClick={remove}>
                Remove token
              </Button>
            </Show>
            <Button type="submit" loading={busy()} disabled={!token().trim()}>
              Verify and save
            </Button>
          </HStack>
        </HStack>
      </Stack>
    </form>
  )
}

// ---- Appearance -------------------------------------------------------------------

const fontCollection = createListCollection({
  items: [...FONT_PRESETS.map((f) => ({ id: f.id, label: f.label })), { id: 'custom', label: 'Custom…' }],
  itemToValue: (f) => f.id,
  itemToString: (f) => f.label,
})

/** A labelled settings row: label and hint on the left, the control below or beside. */
function Setting(props: { label: string; hint?: string; children: JSX.Element }) {
  return (
    <Stack gap="2">
      <Stack gap="0.5">
        <Text textStyle="sm" fontWeight="medium">
          {props.label}
        </Text>
        <Show when={props.hint}>
          <Text textStyle="xs" color="fg.muted">
            {props.hint}
          </Text>
        </Show>
      </Stack>
      {props.children}
    </Stack>
  )
}

function AppearanceTab() {
  return (
    <Stack gap="6" pt="2">
      <Setting label="Theme">
        <SegmentGroup.Root
          size="sm"
          alignSelf="flex-start"
          value={themePreference()}
          onValueChange={(d) => d.value && setThemePreference(d.value as ThemePreference)}
        >
          <SegmentGroup.Indicator />
          <SegmentGroup.Items
            items={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </SegmentGroup.Root>
      </Setting>

      <Setting label="UI font" hint="Custom takes the name of any font installed on this computer.">
        <HStack gap="2" alignItems="flex-start">
          <Select.Root
            collection={fontCollection}
            value={[prefs.font]}
            onValueChange={(d) => d.value[0] && setPrefs('font', d.value[0])}
            size="sm"
            width="48"
            flexShrink="0"
            positioning={{ sameWidth: true }}
          >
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
                <For each={fontCollection.items}>
                  {(font) => (
                    <Select.Item item={font}>
                      <Select.ItemText>{font.label}</Select.ItemText>
                      <Select.ItemIndicator />
                    </Select.Item>
                  )}
                </For>
              </Select.Content>
            </Select.Positioner>
            <Select.HiddenSelect />
          </Select.Root>
          <Show when={prefs.font === 'custom'}>
            <Input
              size="sm"
              placeholder="e.g. JetBrains Mono"
              spellcheck={false}
              value={prefs.customFont}
              onInput={(e) => setPrefs('customFont', e.currentTarget.value)}
            />
          </Show>
        </HStack>
      </Setting>

      <Setting
        label="Task details"
        hint="How a task opens when you click its card."
      >
        <SegmentGroup.Root
          size="sm"
          alignSelf="flex-start"
          value={prefs.detailView}
          onValueChange={(d) => d.value && setPrefs('detailView', d.value as DetailView)}
        >
          <SegmentGroup.Indicator />
          <SegmentGroup.Items
            items={[
              { value: 'right', label: 'Right drawer' },
              { value: 'left', label: 'Left drawer' },
              { value: 'modal', label: 'Centred modal' },
            ]}
          />
        </SegmentGroup.Root>
      </Setting>

      <Switch.Root
        checked={prefs.frameless}
        onCheckedChange={(d) => setPrefs('frameless', d.checked)}
        alignItems="flex-start"
      >
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Stack gap="0.5">
          <Switch.Label>Frameless window</Switch.Label>
          <Text textStyle="xs" color="fg.muted">
            Hide the system title bar. Drag the window by the header; double-click it to maximize.
          </Text>
        </Stack>
        <Switch.HiddenInput />
      </Switch.Root>
    </Stack>
  )
}

// ---- Colours ---------------------------------------------------------------------

function ColorsTab() {
  const { state } = app
  const fields = (): SelectField[] => {
    const board = state.board
    if (!board) return []
    return [...(board.status ? [board.status] : []), ...board.groupFields]
  }
  const anyOverride = () =>
    Object.keys(prefs.optionColors).length > 0 || Object.keys(prefs.surfaces).length > 0

  return (
    <Stack gap="6" pt="2" maxH="60vh" overflowY="auto" pr="1">
      <Text textStyle="sm" color="fg.muted">
        Colours are kept on this computer only; GitHub keeps its own.
      </Text>

      <Stack gap="3">
        <Text textStyle="sm" fontWeight="semibold">
          Surfaces
        </Text>
        <For each={SURFACES}>
          {(surface) => (
            <ColorRow
              label={<Text textStyle="sm">{surface.label}</Text>}
              hint={surface.hint}
            >
              <SwatchPicker
                label={`${surface.label} colour`}
                value={prefs.surfaces[surface.id] ?? null}
                onChange={(p) => setSurface(surface.id, p)}
              />
            </ColorRow>
          )}
        </For>
      </Stack>

      <Show when={fields().length > 0}>
        <CardColorFieldSetting fields={fields()} />
      </Show>

      <Show
        when={fields().length > 0}
        fallback={
          <Text textStyle="sm" color="fg.subtle">
            Open a project to recolour its columns and swimlanes.
          </Text>
        }
      >
        <For each={fields()}>
          {(field) => (
            <Stack gap="3">
              <Text textStyle="sm" fontWeight="semibold">
                {field.id === state.board?.status?.id ? `${field.name} (columns)` : field.name}
              </Text>
              <For each={field.options}>
                {(option) => (
                  <ColorRow
                    label={
                      <Badge
                        colorPalette={paletteName(paletteFor(option))}
                        style={paletteStyle(paletteFor(option))}
                        maxW="full"
                        truncate
                      >
                        {option.name}
                      </Badge>
                    }
                  >
                    <SwatchPicker
                      label={`${field.name} ${option.name} colour`}
                      value={prefs.optionColors[option.id] ?? null}
                      fallback={optionPalette(option.color)}
                      onChange={(p) => setOptionColor(option.id, p)}
                    />
                  </ColorRow>
                )}
              </For>
            </Stack>
          )}
        </For>
      </Show>

      <Box>
        <Button variant="outline" size="sm" disabled={!anyOverride()} onClick={resetColors}>
          <RotateCcwIcon />
          Reset all colours
        </Button>
      </Box>
    </Stack>
  )
}

const NO_FIELD = '__none__'

/** Which field's colours tint the cards (Tag: a Security card is red). */
function CardColorFieldSetting(props: { fields: SelectField[] }) {
  const collection = createMemo(() =>
    createListCollection({
      items: [
        { value: NO_FIELD, label: 'Nothing' },
        ...props.fields.map((f) => ({ value: f.name, label: f.name })),
      ],
      itemToValue: (o) => o.value,
      itemToString: (o) => o.label,
    }),
  )
  // A saved field this project lacks shows as "Nothing" (and colours nothing).
  const value = () =>
    props.fields.some((f) => f.name === prefs.cardColorField) ? prefs.cardColorField! : NO_FIELD

  return (
    <Stack gap="3">
      <Stack gap="0.5">
        <Text textStyle="sm" fontWeight="semibold">
          Cards
        </Text>
        <Text textStyle="xs" color="fg.muted">
          Tint each card with its value's colour in a field. A card's own colour, set in its
          details, wins.
        </Text>
      </Stack>
      <ColorRow label={<Text textStyle="sm">Colour cards by</Text>}>
        <Select.Root
          collection={collection()}
          value={[value()]}
          onValueChange={(d) => {
            const v = d.value[0]
            if (v) setPrefs('cardColorField', v === NO_FIELD ? null : v)
          }}
          size="sm"
          width="48"
          positioning={{ sameWidth: true }}
        >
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
                    <Select.ItemText>{option.label}</Select.ItemText>
                    <Select.ItemIndicator />
                  </Select.Item>
                )}
              </For>
            </Select.Content>
          </Select.Positioner>
          <Select.HiddenSelect />
        </Select.Root>
      </ColorRow>
    </Stack>
  )
}

function ColorRow(props: { label: JSX.Element; hint?: string; children: JSX.Element }) {
  return (
    <HStack gap="4" justify="space-between" alignItems="center">
      <Stack gap="0" minW="0" w="40" flexShrink="0">
        {props.label}
        <Show when={props.hint}>
          <Text textStyle="xs" color="fg.muted" truncate>
            {props.hint}
          </Text>
        </Show>
      </Stack>
      {props.children}
    </HStack>
  )
}
