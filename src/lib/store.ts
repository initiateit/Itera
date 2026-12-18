// App state: one Solid store, plus the actions that keep it in sync with
// GitHub. Card moves are applied to the store first (optimistic) and then sent
// to GitHub in order; a failed mutation restores the previous order and raises
// a toast.

import { invoke } from '@tauri-apps/api/core'
import { batch, createMemo, createRoot } from 'solid-js'
import { createStore, unwrap } from 'solid-js/store'
import { toaster } from '~/components/ui/toast'
import { type ColorChoice, labelPalette } from '~/lib/palettes'
import { paletteFor, prefs } from '~/lib/prefs'
import {
  addDraftIssue,
  convertDraftToIssue,
  type Board,
  type BoardItem,
  fetchBoard,
  fetchProjects,
  fetchViewer,
  GraphQLError,
  type ProjectSummary,
  type SelectField,
  setArchived,
  setCardColor as setCardColorRemote,
  setItemPosition,
  setSingleSelect,
  type StatusOption,
  updateDraftIssue,
  type Viewer,
  withCardColor,
} from './github'

/** Column id for items whose Status is unset. */
export const NO_STATUS = '__no_status__'

export interface Column {
  /** Status option id, or NO_STATUS. */
  id: string
  name: string
  color: string
  description: string
  /** Items in this column that pass the search and filters, in board order. */
  items: BoardItem[]
  /** Items in this column before search and filters. */
  total: number
}

/** Lane id for items with no value in the swimlane field ("No Tag"). */
export const NO_VALUE = '__no_value__'

/** A swimlane: one option of the group-by field, split into the board's columns. */
export interface Lane {
  /** Option id of the group-by field, or NO_VALUE. */
  id: string
  name: string
  color: string
  description: string
  columns: Column[]
  /** Items in this lane that pass the search and filters. */
  visible: number
  /** Items in this lane before search and filters. */
  total: number
}

/** Where a card is dropped: a column, and the lane's field value when grouped. */
export interface MoveTarget {
  statusId: string | null
  lane?: { fieldId: string; optionId: string | null }
}

/** A single-select value of an item, ready to show as a badge. */
export interface FieldValue {
  field: SelectField
  option: StatusOption
}

/** The item's values for `fields` (Tag, Priority, ...), in field order. */
export const fieldValues = (item: BoardItem, fields: readonly SelectField[]): FieldValue[] =>
  fields.flatMap((field) => {
    const option = field.options.find((o) => o.id === item.selects[field.id])
    return option ? [{ field, option }] : []
  })

/**
 * The colour a card is drawn in: its own colour (kept in the task), else the
 * colour of its value in the field chosen under Settings > Colours ("Colour
 * cards by"), else none. Gray options count as no colour.
 */
export const cardColor = (item: BoardItem, board: Board | null): ColorChoice | null => {
  if (item.color) return item.color
  const name = prefs.cardColorField
  if (!name || !board) return null
  const field = [...(board.status ? [board.status] : []), ...board.groupFields].find(
    (f) => f.name === name,
  )
  const option = field && field.options.find((o) => o.id === item.selects[field.id])
  if (!option) return null
  const color = paletteFor(option)
  return color === 'gray' ? null : color
}

/** "label:<name>", "assignee:<login>", or "field:<fieldId>:<optionId>" (Tag, Priority, ...). */
export type FilterValue = `label:${string}` | `assignee:${string}` | `field:${string}:${string}`

export interface FilterOption {
  value: FilterValue
  label: string
  /** Heading in the filter list: a field name, "Labels" or "Assignees". */
  group: string
  palette: ColorChoice
}

interface State {
  ready: boolean
  token: string | null
  viewer: Viewer | null
  projects: ProjectSummary[]
  projectsLoading: boolean
  projectId: string | null
  board: Board | null
  boardLoading: boolean
  boardError: string | null
  search: string
  filters: FilterValue[]
  selectedItemId: string | null
  settingsOpen: boolean
  /** Single-select field the board is split into swimlanes by; null for none. */
  groupFieldId: string | null
  /** Lane ids the user has collapsed. */
  collapsedLanes: string[]
  /** The board, or the list of archived items. */
  view: View
}

export type View = 'board' | 'archive'

// Which project was open last is a harmless UI preference, so it may live in
// localStorage; the token never does (it is in the OS keyring, see lib.rs).
const LAST_PROJECT_KEY = 'itera.lastProjectId'
/** Per project: the swimlane field id, or "none". Unset follows the GitHub view. */
const groupByKey = (projectId: string) => `itera.groupBy.${projectId}`

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === 'string' ? e : 'Unknown error'

const notifyError = (title: string, e: unknown) =>
  toaster.create({ type: 'error', title, description: errorText(e), closable: true })

/** `item` with the Status and lane value of `target`. */
const withTarget = (item: BoardItem, target: MoveTarget): BoardItem => {
  if (!target.lane) return { ...item, statusId: target.statusId }
  const selects = { ...item.selects }
  if (target.lane.optionId) selects[target.lane.fieldId] = target.lane.optionId
  else delete selects[target.lane.fieldId]
  return { ...item, statusId: target.statusId, selects }
}

/** `items` with `itemId` moved to `target` and placed right after `afterId` (first if null). */
export function applyMove(
  items: readonly BoardItem[],
  itemId: string,
  target: MoveTarget,
  afterId: string | null,
): BoardItem[] {
  const moving = items.find((i) => i.id === itemId)
  if (!moving) return [...items]
  const rest = items.filter((i) => i.id !== itemId)
  const at = afterId ? rest.findIndex((i) => i.id === afterId) + 1 : 0
  rest.splice(at, 0, withTarget(moving, target))
  return rest
}

const matchesFilters = (item: BoardItem, search: string, filters: readonly FilterValue[]) => {
  const q = search.trim().toLowerCase()
  if (q) {
    const hay = [item.title, item.repo ?? '', item.number ? `#${item.number}` : '']
      .join(' ')
      .toLowerCase()
    if (!q.split(/\s+/).every((word) => hay.includes(word))) return false
  }
  // OR within a kind (any selected label, any selected Tag), AND across kinds.
  const labels = filters.filter((f) => f.startsWith('label:')).map((f) => f.slice(6))
  const people = filters.filter((f) => f.startsWith('assignee:')).map((f) => f.slice(9))
  if (labels.length && !item.labels.some((l) => labels.includes(l.name))) return false
  if (people.length && !item.assignees.some((a) => people.includes(a.login))) return false
  const fields = new Map<string, string[]>()
  for (const f of filters) {
    if (!f.startsWith('field:')) continue
    const [, fieldId, optionId] = f.split(':')
    fields.set(fieldId, [...(fields.get(fieldId) ?? []), optionId])
  }
  for (const [fieldId, optionIds] of fields) {
    if (!optionIds.includes(item.selects[fieldId])) return false
  }
  return true
}

function createAppStore() {
  const [state, setState] = createStore<State>({
    ready: false,
    token: null,
    viewer: null,
    projects: [],
    projectsLoading: false,
    projectId: null,
    board: null,
    boardLoading: false,
    boardError: null,
    search: '',
    filters: [],
    selectedItemId: null,
    settingsOpen: false,
    groupFieldId: null,
    collapsedLanes: [],
    view: 'board',
  })

  const statusOptions = createMemo<StatusOption[]>(() => state.board?.status?.options ?? [])

  /** Status column of an item: its option id, or NO_STATUS when unset or unknown. */
  const columnOf = (item: BoardItem) => {
    const options = state.board?.status?.options ?? []
    return item.statusId && options.some((o) => o.id === item.statusId)
      ? item.statusId
      : NO_STATUS
  }

  /** Like GitHub, show "No Status" only when something is in it (or there are no options). */
  const showNoStatus = createMemo(() => {
    const board = state.board
    if (!board) return false
    return !board.status?.options.length || board.items.some((i) => columnOf(i) === NO_STATUS)
  })

  /** Splits `items` into the board's columns, applying search and filters. */
  const makeColumns = (items: readonly BoardItem[]): Column[] => {
    const byColumn = new Map<string, BoardItem[]>()
    for (const item of items) {
      const key = columnOf(item)
      const list = byColumn.get(key)
      if (list) list.push(item)
      else byColumn.set(key, [item])
    }
    const make = (id: string, name: string, color: string, description: string): Column => {
      const all = byColumn.get(id) ?? []
      return {
        id,
        name,
        color,
        description,
        items: all.filter((i) => matchesFilters(i, state.search, state.filters)),
        total: all.length,
      }
    }
    const cols = (state.board?.status?.options ?? []).map((o) =>
      make(o.id, o.name, o.color, o.description),
    )
    if (showNoStatus()) {
      cols.unshift(make(NO_STATUS, 'No Status', 'GRAY', 'Items without a Status value'))
    }
    return cols
  }

  const columns = createMemo<Column[]>(() => makeColumns(state.board?.items ?? []))

  const groupField = createMemo<SelectField | null>(
    () => state.board?.groupFields.find((f) => f.id === state.groupFieldId) ?? null,
  )

  /**
   * Swimlanes in the field's option order, then "No <field>". Like GitHub, a
   * lane with no items is hidden; while searching or filtering, so is a lane
   * with no matching items.
   */
  const lanes = createMemo<Lane[]>(() => {
    const board = state.board
    const field = groupField()
    if (!board || !field) return []
    const known = new Set(field.options.map((o) => o.id))
    const byLane = new Map<string, BoardItem[]>()
    for (const item of board.items) {
      const value = item.selects[field.id]
      const key = value && known.has(value) ? value : NO_VALUE
      const list = byLane.get(key)
      if (list) list.push(item)
      else byLane.set(key, [item])
    }
    const filtering = state.search.trim() !== '' || state.filters.length > 0
    const lanes = [
      ...field.options,
      { id: NO_VALUE, name: `No ${field.name}`, color: 'GRAY', description: '' },
    ].map((o): Lane => {
      const columns = makeColumns(byLane.get(o.id) ?? [])
      return {
        id: o.id,
        name: o.name,
        color: o.color,
        description: o.description,
        columns,
        visible: columns.reduce((n, c) => n + c.items.length, 0),
        total: columns.reduce((n, c) => n + c.total, 0),
      }
    })
    return lanes.filter((l) => (filtering ? l.visible > 0 : l.total > 0))
  })

  /** Archived items that pass the search and filters, most recently changed first. */
  const archivedItems = createMemo<BoardItem[]>(() =>
    (state.board?.archived ?? []).filter((i) => matchesFilters(i, state.search, state.filters)),
  )

  /** Every field value, label and assignee in the project, for the filter combobox. */
  const filterOptions = createMemo<FilterOption[]>(() => {
    const items = [...(state.board?.items ?? []), ...(state.board?.archived ?? [])]
    const labels = new Map<string, string>()
    const people = new Map<string, string>()
    for (const item of items) {
      for (const l of item.labels) labels.set(l.name, l.color)
      for (const a of item.assignees) people.set(a.login, a.avatarUrl)
    }
    // Field options in their own order, only those some card uses.
    const used = new Set(items.flatMap((i) => Object.values(i.selects)))
    const fieldOptions = (state.board?.groupFields ?? []).flatMap((field) =>
      field.options
        .filter((o) => used.has(o.id))
        .map((o) => ({
          value: `field:${field.id}:${o.id}` as FilterValue,
          label: o.name,
          group: field.name,
          palette: paletteFor(o),
        })),
    )
    return [
      ...fieldOptions,
      ...[...labels.keys()]
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({
          value: `label:${name}` as FilterValue,
          label: name,
          group: 'Labels',
          palette: labelPalette(labels.get(name)!),
        })),
      ...[...people.keys()]
        .sort((a, b) => a.localeCompare(b))
        .map((login) => ({
          value: `assignee:${login}` as FilterValue,
          label: login,
          group: 'Assignees',
          palette: 'gray' as const,
        })),
    ]
  })

  const findItem = (itemId: string | null) =>
    state.board?.items.find((i) => i.id === itemId) ??
    state.board?.archived.find((i) => i.id === itemId) ??
    null

  const selectedItem = createMemo(() => findItem(state.selectedItemId))

  const requireToken = () => {
    if (!state.token) throw new Error('No GitHub token configured.')
    return state.token
  }

  const handleAuthError = (e: unknown) => {
    if (e instanceof GraphQLError && e.status === 401) setState('settingsOpen', true)
  }

  // ---- Startup and auth -----------------------------------------------------

  async function init() {
    try {
      const token = await invoke<string | null>('get_token')
      if (token) {
        setState('token', token)
        await connect()
      } else {
        setState('settingsOpen', true)
      }
    } catch (e) {
      notifyError('Could not read the saved token', e)
      setState('settingsOpen', true)
    } finally {
      setState('ready', true)
    }
  }

  async function connect() {
    try {
      const viewer = await fetchViewer(requireToken())
      setState('viewer', viewer)
      await loadProjects()
    } catch (e) {
      notifyError('Could not connect to GitHub', e)
      handleAuthError(e)
    }
  }

  /** Verifies the token against `viewer`, then stores it in the OS keyring. */
  async function saveToken(token: string): Promise<Viewer> {
    const trimmed = token.trim()
    const viewer = await fetchViewer(trimmed)
    await invoke('set_token', { token: trimmed })
    batch(() => {
      setState('token', trimmed)
      setState('viewer', viewer)
    })
    void loadProjects()
    return viewer
  }

  async function removeToken() {
    await invoke('delete_token')
    batch(() => {
      setState({
        token: null,
        viewer: null,
        projects: [],
        projectId: null,
        board: null,
        boardError: null,
        selectedItemId: null,
      })
    })
  }

  // ---- Loading ----------------------------------------------------------------

  async function loadProjects() {
    setState('projectsLoading', true)
    try {
      const projects = await fetchProjects(requireToken())
      setState('projects', projects)
      const last = localStorage.getItem(LAST_PROJECT_KEY)
      const keep = projects.find((p) => p.id === (state.projectId ?? last))
      const pick = keep ?? projects.find((p) => !p.closed) ?? projects[0]
      if (pick) await selectProject(pick.id)
      else setState({ projectId: null, board: null })
    } catch (e) {
      notifyError('Could not load projects', e)
      handleAuthError(e)
    } finally {
      setState('projectsLoading', false)
    }
  }

  async function selectProject(projectId: string) {
    batch(() => {
      if (projectId !== state.projectId) {
        setState({ board: null, filters: [], selectedItemId: null, collapsedLanes: [] })
      }
      setState('projectId', projectId)
    })
    localStorage.setItem(LAST_PROJECT_KEY, projectId)
    await loadBoard()
  }

  let loadSeq = 0
  async function loadBoard() {
    const projectId = state.projectId
    if (!projectId || !state.token) return
    const seq = ++loadSeq
    setState({ boardLoading: true, boardError: null })
    try {
      const board = await fetchBoard(state.token, projectId)
      // Ignore stale responses (project switched, or a newer refresh started).
      if (seq !== loadSeq || state.projectId !== projectId) return
      batch(() => {
        setState('board', board)
        setState('groupFieldId', groupFieldFor(board))
      })
      // Drop filters for labels/people no longer on the board.
      const valid = new Set(filterOptions().map((o) => o.value))
      setState('filters', (fs) => fs.filter((f) => valid.has(f)))
    } catch (e) {
      if (seq !== loadSeq) return
      setState('boardError', errorText(e))
      notifyError('Could not load the board', e)
      handleAuthError(e)
    } finally {
      if (seq === loadSeq) setState('boardLoading', false)
    }
  }

  /** The saved swimlane choice for this project, else the GitHub view's. */
  function groupFieldFor(board: Board): string | null {
    const saved = localStorage.getItem(groupByKey(board.project.id))
    if (saved === 'none') return null
    if (saved && board.groupFields.some((f) => f.id === saved)) return saved
    return board.defaultGroupFieldId
  }

  /** Splits the board into swimlanes by `fieldId` (null: no swimlanes) and remembers it. */
  function setGroupField(fieldId: string | null) {
    const board = state.board
    if (!board) return
    localStorage.setItem(groupByKey(board.project.id), fieldId ?? 'none')
    batch(() => {
      setState('groupFieldId', fieldId)
      setState('collapsedLanes', [])
    })
  }

  function toggleLane(laneId: string) {
    setState('collapsedLanes', (ids) =>
      ids.includes(laneId) ? ids.filter((id) => id !== laneId) : [...ids, laneId],
    )
  }

  // ---- Mutations (optimistic, serialized) -------------------------------------

  let queue: Promise<void> = Promise.resolve()
  let pending = 0
  let failedSinceIdle = false
  /** Set by a change whose result only GitHub knows (where a restored card lands). */
  let reloadWhenIdle = false

  /**
   * Applies `optimistic` to the items (and `optimisticArchived` to the archived
   * items) right away, then runs `remote`. Mutations run one at a time in
   * submission order, so GitHub sees moves in the same order the user made
   * them. On failure the items go back to how they were before this change;
   * once the queue drains after a failure the board is reloaded, so any later
   * moves that built on the failed one are reconciled.
   */
  function mutate(
    errorTitle: string,
    optimistic: (items: readonly BoardItem[]) => BoardItem[],
    remote: (token: string, projectId: string) => Promise<unknown>,
    optimisticArchived?: (archived: readonly BoardItem[]) => BoardItem[],
  ) {
    const board = state.board
    if (!board || !state.token) return
    const projectId = board.project.id
    const token = state.token
    const snapshot = unwrap(board).items.slice()
    const archivedSnapshot = unwrap(board).archived.slice()
    batch(() => {
      setState('board', 'items', (items) => optimistic(items))
      if (optimisticArchived) setState('board', 'archived', (a) => optimisticArchived(a))
    })

    pending++
    queue = queue.then(async () => {
      try {
        await remote(token, projectId)
      } catch (e) {
        failedSinceIdle = true
        if (state.board?.project.id === projectId) {
          batch(() => {
            setState('board', 'items', snapshot)
            setState('board', 'archived', archivedSnapshot)
          })
        }
        notifyError(errorTitle, e)
        handleAuthError(e)
      } finally {
        pending--
        if (pending === 0 && (failedSinceIdle || reloadWhenIdle)) {
          failedSinceIdle = false
          reloadWhenIdle = false
          if (state.board?.project.id === projectId) void loadBoard()
        }
      }
    })
  }

  /** Archives a card: off the board, into the Archived view. A toast offers Undo. */
  function archiveItem(itemId: string) {
    const item = state.board?.items.find((i) => i.id === itemId)
    if (!item) return
    const archived = { ...item, archived: true, updatedAt: new Date().toISOString() }
    mutate(
      'Could not archive the card',
      (items) => items.filter((i) => i.id !== itemId),
      (token, projectId) => setArchived(token, { projectId, itemId, archived: true }),
      (list) => [archived, ...list.filter((i) => i.id !== itemId)],
    )
    if (state.selectedItemId === itemId) setState('selectedItemId', null)
    toaster.create({
      title: 'Archived',
      description: item.title,
      action: { label: 'Undo', onClick: () => restoreItem(itemId) },
    })
  }

  /**
   * Puts an archived card back on the board. It shows at the end until the
   * board reloads (once the queue is idle) with the place GitHub gave it.
   */
  function restoreItem(itemId: string) {
    const item = state.board?.archived.find((i) => i.id === itemId)
    if (!item) return
    const restored = { ...item, archived: false, updatedAt: new Date().toISOString() }
    mutate(
      'Could not restore the card',
      (items) => [...items.filter((i) => i.id !== itemId), restored],
      async (token, projectId) => {
        await setArchived(token, { projectId, itemId, archived: false })
        reloadWhenIdle = true
      },
      (list) => list.filter((i) => i.id !== itemId),
    )
  }

  /**
   * Moves a card to `target` (its column, and its swimlane when grouped)
   * directly after `afterId` (null: top of the project, which is also the top
   * of its column).
   */
  function moveItem(itemId: string, target: MoveTarget, afterId: string | null) {
    const board = state.board
    if (!board) return
    const items = board.items
    const index = items.findIndex((i) => i.id === itemId)
    if (index < 0) return
    const item = items[index]
    const { statusId, lane } = target
    const statusChanged = (item.statusId ?? null) !== statusId
    const laneChanged = !!lane && (item.selects[lane.fieldId] ?? null) !== lane.optionId
    const prevId = index > 0 ? items[index - 1].id : null
    const positionChanged = afterId !== prevId && afterId !== itemId
    if (!statusChanged && !laneChanged && !positionChanged) return

    const statusFieldId = board.status?.id
    if (statusChanged && !statusFieldId) return

    mutate(
      'Could not move the card',
      (current) =>
        applyMove(current, itemId, target, positionChanged ? afterId : prevIdOf(current, itemId)),
      async (token, projectId) => {
        if (statusChanged) {
          await setSingleSelect(token, {
            projectId,
            itemId,
            fieldId: statusFieldId!,
            optionId: statusId,
          })
        }
        if (laneChanged) {
          await setSingleSelect(token, { projectId, itemId, ...lane })
        }
        if (positionChanged) {
          await setItemPosition(token, { projectId, itemId, afterId })
        }
      },
    )
  }

  /** Changes only the Status of an item (keeps its place in the project order). */
  function setStatus(itemId: string, statusId: string | null) {
    const board = state.board
    const fieldId = board?.status?.id
    const item = board?.items.find((i) => i.id === itemId)
    if (!board || !fieldId || !item || (item.statusId ?? null) === statusId) return
    mutate(
      'Could not change the status',
      (items) => items.map((i) => (i.id === itemId ? { ...i, statusId } : i)),
      (token, projectId) =>
        setSingleSelect(token, { projectId, itemId, fieldId, optionId: statusId }),
    )
  }

  /** Sets (or with null, clears) a single-select field other than Status: Tag, Priority, ... */
  function setField(itemId: string, fieldId: string, optionId: string | null) {
    const board = state.board
    const item = board?.items.find((i) => i.id === itemId)
    if (!board || !item || (item.selects[fieldId] ?? null) === optionId) return
    if (!board.groupFields.some((f) => f.id === fieldId)) return
    mutate(
      'Could not change the field',
      (items) =>
        items.map((i) => {
          if (i.id !== itemId) return i
          const selects = { ...i.selects }
          if (optionId) selects[fieldId] = optionId
          else delete selects[fieldId]
          return { ...i, selects }
        }),
      (token, projectId) => setSingleSelect(token, { projectId, itemId, fieldId, optionId }),
    )
  }

  /**
   * Creates a draft issue, then sets its Status to the given column and, from a swimlane cell,
   * the grouping field to that lane.
   */
  async function createDraft(
    columnId: string,
    title: string,
    body: string,
    lane?: { fieldId: string; optionId: string | null },
  ) {
    const board = state.board
    const token = state.token
    if (!board || !token) return
    const projectId = board.project.id
    const statusId = columnId === NO_STATUS ? null : columnId
    const { itemId, draftId } = await addDraftIssue(token, { projectId, title, body })
    if (statusId && board.status) {
      try {
        await setSingleSelect(token, {
          projectId,
          itemId,
          fieldId: board.status.id,
          optionId: statusId,
        })
      } catch (e) {
        notifyError('Draft created, but its status could not be set', e)
      }
    }
    const laneOptionId = lane?.optionId ?? null
    if (lane && laneOptionId) {
      try {
        await setSingleSelect(token, {
          projectId,
          itemId,
          fieldId: lane.fieldId,
          optionId: laneOptionId,
        })
      } catch (e) {
        notifyError('Draft created, but its swimlane could not be set', e)
      }
    }
    if (state.board?.project.id !== projectId) return
    // New items are appended to the end of the project.
    const draft: BoardItem = {
      id: itemId,
      kind: 'DRAFT_ISSUE',
      contentId: draftId,
      title,
      body,
      color: null,
      number: null,
      url: null,
      repo: null,
      state: null,
      isDraftPR: false,
      assignees: [],
      labels: [],
      statusId,
      selects: {
        ...(statusId && board.status ? { [board.status.id]: statusId } : {}),
        ...(lane && laneOptionId ? { [lane.fieldId]: laneOptionId } : {}),
      },
      archived: false,
      updatedAt: new Date().toISOString(),
    }
    setState('board', 'items', (items) => [...items, draft])
  }

  /** Edits a draft issue's title and body. */
  function updateDraft(itemId: string, title: string, body: string) {
    const item = state.board?.items.find((i) => i.id === itemId)
    const draftIssueId = item?.contentId
    if (!item || item.kind !== 'DRAFT_ISSUE' || !draftIssueId) return
    mutate(
      'Could not save the draft',
      (items) => items.map((i) => (i.id === itemId ? { ...i, title, body } : i)),
      // The colour key lives in the description, so it is written back with it.
      (token) =>
        updateDraftIssue(token, { draftIssueId, title, body: withCardColor(body, item.color) }),
    )
  }

  /**
   * Turns a draft into an issue in `repositoryId`. Not optimistic: the card
   * only changes once GitHub has made the issue. Resolves true on success.
   */
  async function convertDraft(itemId: string, repositoryId: string): Promise<boolean> {
    const board = state.board
    const token = state.token
    const item = board?.items.find((i) => i.id === itemId)
    if (!board || !token || !item || item.kind !== 'DRAFT_ISSUE') return false
    const projectId = board.project.id
    try {
      // Wait for queued edits (a just-saved draft title) to reach GitHub first.
      await queue
      const issue = await convertDraftToIssue(token, { itemId, repositoryId })
      if (state.board?.project.id !== projectId) return true
      setState('board', 'items', (items) =>
        items.map((i) =>
          i.id === itemId
            ? {
                ...i,
                id: issue.itemId,
                kind: 'ISSUE',
                contentId: issue.contentId,
                number: issue.number,
                url: issue.url,
                repo: issue.repo,
                state: issue.state,
              }
            : i,
        ),
      )
      if (state.selectedItemId === itemId) setState('selectedItemId', issue.itemId)
      toaster.create({ type: 'success', title: `Created ${issue.repo}#${issue.number}` })
      return true
    } catch (e) {
      notifyError('Could not convert the draft', e)
      handleAuthError(e)
      return false
    }
  }

  /** Sets (or with null, clears) a card's own colour, stored in its description. */
  function setCardColor(itemId: string, color: ColorChoice | null) {
    const item = state.board?.items.find((i) => i.id === itemId)
    const contentId = item?.contentId
    if (!item || !contentId || item.kind === 'REDACTED' || item.color === color) return
    const kind = item.kind
    mutate(
      'Could not change the card colour',
      (items) => items.map((i) => (i.id === itemId ? { ...i, color } : i)),
      (token) => setCardColorRemote(token, { kind, contentId, color }),
    )
  }

  return {
    state,
    setState,
    columns,
    groupField,
    lanes,
    statusOptions,
    filterOptions,
    selectedItem,
    archivedItems,
    init,
    saveToken,
    removeToken,
    loadProjects,
    selectProject,
    loadBoard,
    setGroupField,
    toggleLane,
    moveItem,
    setStatus,
    setField,
    createDraft,
    updateDraft,
    convertDraft,
    archiveItem,
    restoreItem,
    setCardColor,
  }
}

const prevIdOf = (items: readonly BoardItem[], itemId: string) => {
  const index = items.findIndex((i) => i.id === itemId)
  return index > 0 ? items[index - 1].id : null
}

export const app = createRoot(createAppStore)
