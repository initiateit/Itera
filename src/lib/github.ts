// Typed GitHub GraphQL client for Projects v2 (which has no REST API).
// Requests go through @tauri-apps/plugin-http, so they are made from Rust and
// are not subject to the webview's CORS rules.

import { fetch } from '@tauri-apps/plugin-http'
import { type ColorChoice, isColorChoice } from './palettes'

const ENDPOINT = 'https://api.github.com/graphql'

export class GraphQLError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'GraphQLError'
  }
}

export async function gql<T>(
  token: string,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.github+json',
    },
    body: JSON.stringify({ query, variables }),
  })
  if (res.status === 401) throw new GraphQLError('GitHub rejected the token (401).', 401)
  if (!res.ok) throw new GraphQLError(`GitHub returned HTTP ${res.status}.`, res.status)
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] }
  if (json.errors?.length) {
    throw new GraphQLError(json.errors.map((e) => e.message).join('\n'))
  }
  if (!json.data) throw new GraphQLError('GitHub returned no data.')
  return json.data
}

// ---------------------------------------------------------------------------
// Domain types

export interface Viewer {
  login: string
  name: string | null
  avatarUrl: string
}

export interface ProjectSummary {
  id: string
  title: string
  number: number
  url: string
  closed: boolean
  owner: string
}

export interface StatusOption {
  id: string
  name: string
  color: string
  description: string
}

/** A single-select field: Status, or one usable for swimlanes (Tag, Priority, ...). */
export interface SelectField {
  id: string
  name: string
  options: StatusOption[]
}

export interface Person {
  login: string
  avatarUrl: string
}

export interface Label {
  id: string
  name: string
  color: string
}

export type ItemKind = 'DRAFT_ISSUE' | 'ISSUE' | 'PULL_REQUEST' | 'REDACTED'

export interface BoardItem {
  /** ProjectV2Item id: what the project mutations take. */
  id: string
  kind: ItemKind
  /** Id of the underlying DraftIssue / Issue / PullRequest. */
  contentId: string | null
  title: string
  /** The description, without the card-colour key (see `withCardColor`). */
  body: string
  /** This card's own colour, kept in its description; null when unset. */
  color: ColorChoice | null
  number: number | null
  url: string | null
  repo: string | null
  /** OPEN / CLOSED / MERGED; null for drafts. */
  state: string | null
  isDraftPR: boolean
  assignees: Person[]
  labels: Label[]
  /** Option id of the Status field, null when unset ("No Status"). */
  statusId: string | null
  /** Single-select values by field id (option id); unset fields are absent. */
  selects: Record<string, string>
  /** Hidden from the board; listed in the Archived view. */
  archived: boolean
  /** When the project item last changed (ISO): archiving counts, so it orders the archive. */
  updatedAt: string
}

export interface Board {
  project: ProjectSummary
  status: SelectField | null
  /** Every single-select field except Status, in the project's field order. */
  groupFields: SelectField[]
  /** The swimlane field of the project's first board view on GitHub, if any. */
  defaultGroupFieldId: string | null
  /** Unarchived items in the project's manual (position) order. */
  items: BoardItem[]
  /** Archived items, most recently changed first. */
  archived: BoardItem[]
}

// ---------------------------------------------------------------------------
// Queries

const VIEWER = /* GraphQL */ `
  query Viewer {
    viewer {
      login
      name
      avatarUrl
    }
  }
`

export const fetchViewer = (token: string) =>
  gql<{ viewer: Viewer }>(token, VIEWER).then((d) => d.viewer)

const PROJECT_FIELDS = /* GraphQL */ `
  fragment ProjectFields on ProjectV2 {
    id
    title
    number
    url
    closed
    owner {
      ... on User {
        login
      }
      ... on Organization {
        login
      }
    }
  }
`

const PROJECTS = /* GraphQL */ `
  query Projects {
    viewer {
      projectsV2(first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) {
        nodes {
          ...ProjectFields
        }
      }
      organizations(first: 50) {
        nodes {
          projectsV2(first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) {
            nodes {
              ...ProjectFields
            }
          }
        }
      }
    }
  }
  ${PROJECT_FIELDS}
`

interface RawProject {
  id: string
  title: string
  number: number
  url: string
  closed: boolean
  owner: { login?: string } | null
}

const toProject = (p: RawProject): ProjectSummary => ({
  id: p.id,
  title: p.title,
  number: p.number,
  url: p.url,
  closed: p.closed,
  owner: p.owner?.login ?? '',
})

/** The viewer's own projects plus those of every organization they belong to. */
export async function fetchProjects(token: string): Promise<ProjectSummary[]> {
  type Conn = { nodes: (RawProject | null)[] } | null
  const data = await gql<{
    viewer: {
      projectsV2: Conn
      organizations: { nodes: ({ projectsV2: Conn } | null)[] }
    }
  }>(token, PROJECTS)
  const all = [
    ...(data.viewer.projectsV2?.nodes ?? []),
    ...data.viewer.organizations.nodes.flatMap((o) => o?.projectsV2?.nodes ?? []),
  ]
  const seen = new Set<string>()
  return all
    .filter((p): p is RawProject => !!p && !seen.has(p.id) && !!seen.add(p.id))
    .map(toProject)
}

const BOARD = /* GraphQL */ `
  query Board($id: ID!, $cursor: String) {
    node(id: $id) {
      ... on ProjectV2 {
        ...ProjectFields
        fields(first: 50) {
          nodes {
            ... on ProjectV2SingleSelectField {
              id
              name
              options {
                id
                name
                color
                description
              }
            }
          }
        }
        views(first: 20) {
          nodes {
            layout
            groupByFields(first: 1) {
              nodes {
                ... on ProjectV2SingleSelectField {
                  id
                }
              }
            }
          }
        }
        # archivedStates defaults to [NOT_ARCHIVED]: ask for both, or the Archived view stays empty.
        items(first: 100, after: $cursor, archivedStates: [ARCHIVED, NOT_ARCHIVED]) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            id
            type
            isArchived
            updatedAt
            fieldValues(first: 30) {
              nodes {
                ... on ProjectV2ItemFieldSingleSelectValue {
                  optionId
                  field {
                    ... on ProjectV2SingleSelectField {
                      id
                    }
                  }
                }
              }
            }
            content {
              __typename
              ... on DraftIssue {
                id
                title
                body
                assignees(first: 10) {
                  nodes {
                    login
                    avatarUrl
                  }
                }
              }
              ... on Issue {
                id
                number
                title
                body
                url
                state
                repository {
                  nameWithOwner
                }
                assignees(first: 10) {
                  nodes {
                    login
                    avatarUrl
                  }
                }
                labels(first: 20) {
                  nodes {
                    id
                    name
                    color
                  }
                }
              }
              ... on PullRequest {
                id
                number
                title
                body
                url
                state
                isDraft
                repository {
                  nameWithOwner
                }
                assignees(first: 10) {
                  nodes {
                    login
                    avatarUrl
                  }
                }
                labels(first: 20) {
                  nodes {
                    id
                    name
                    color
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  ${PROJECT_FIELDS}
`

interface RawContent {
  __typename: 'DraftIssue' | 'Issue' | 'PullRequest'
  id: string
  title: string
  body: string
  number?: number
  url?: string
  state?: string
  isDraft?: boolean
  repository?: { nameWithOwner: string }
  assignees?: { nodes: (Person | null)[] }
  labels?: { nodes: (Label | null)[] }
}

interface RawItem {
  id: string
  type: ItemKind
  isArchived: boolean
  updatedAt: string
  fieldValues: {
    nodes: ({ optionId?: string; field?: { id?: string } } | null)[]
  }
  content: RawContent | null
}

type RawView = { layout: string; groupByFields: { nodes: ({ id?: string } | null)[] } }

type RawField = { id?: string; name?: string; options?: StatusOption[] } | null

interface RawBoardPage {
  node:
    | (RawProject & {
        fields: { nodes: RawField[] }
        views: { nodes: (RawView | null)[] }
        items: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null }
          nodes: (RawItem | null)[]
        }
      })
    | null
}

const singleSelectsOf = (fields: { nodes: RawField[] }): SelectField[] =>
  fields.nodes
    .filter(
      (f): f is { id: string; name: string; options: StatusOption[] } => !!f?.id && !!f.options,
    )
    .map((f) => ({ id: f.id, name: f.name, options: f.options }))

const pickStatusField = (singleSelects: SelectField[]): SelectField | null => {
  // "Status" is the field the GitHub board layout uses for columns by default.
  const field =
    singleSelects.find((f) => f.name === 'Status') ??
    singleSelects.find((f) => f.name.toLowerCase() === 'status') ??
    singleSelects[0]
  return field ?? null
}

/** The single-select field the first board view groups its swimlanes by. */
const pickDefaultGroupField = (
  views: { nodes: (RawView | null)[] },
  groupFields: SelectField[],
): string | null => {
  const board = views.nodes.find((v) => v?.layout === 'BOARD_LAYOUT')
  const id = board?.groupByFields.nodes.find((f) => f?.id)?.id
  return id && groupFields.some((f) => f.id === id) ? id : null
}

const nonNull = <T>(xs: (T | null)[] | undefined): T[] =>
  (xs ?? []).filter((x): x is T => x !== null)

const toItem = (raw: RawItem, statusFieldId: string | null): BoardItem => {
  const c = raw.content
  const selects: Record<string, string> = {}
  for (const v of raw.fieldValues.nodes) {
    if (v?.field?.id && v.optionId) selects[v.field.id] = v.optionId
  }
  return {
    id: raw.id,
    kind: raw.type,
    contentId: c?.id ?? null,
    title: c?.title ?? '(no access to this item)',
    body: stripCardColor(c?.body ?? ''),
    color: parseCardColor(c?.body ?? ''),
    number: c?.number ?? null,
    url: c?.url ?? null,
    repo: c?.repository?.nameWithOwner ?? null,
    state: c?.state ?? null,
    isDraftPR: c?.isDraft ?? false,
    assignees: nonNull(c?.assignees?.nodes),
    labels: nonNull(c?.labels?.nodes),
    statusId: (statusFieldId && selects[statusFieldId]) || null,
    selects,
    archived: raw.isArchived,
    updatedAt: raw.updatedAt,
  }
}

/** Loads the project, its Status field and every item (archived ones apart), paging as needed. */
export async function fetchBoard(token: string, projectId: string): Promise<Board> {
  let cursor: string | null = null
  let project: ProjectSummary | null = null
  let status: SelectField | null = null
  let groupFields: SelectField[] = []
  let defaultGroupFieldId: string | null = null
  const items: BoardItem[] = []
  const archived: BoardItem[] = []

  for (let page = 0; page < 50; page++) {
    const data: RawBoardPage = await gql<RawBoardPage>(token, BOARD, { id: projectId, cursor })
    const node = data.node
    if (!node) throw new GraphQLError('Project not found, or the token cannot read it.')
    if (!project) {
      project = toProject(node)
      const selects = singleSelectsOf(node.fields)
      status = pickStatusField(selects)
      groupFields = selects.filter((f) => f.id !== status?.id)
      defaultGroupFieldId = pickDefaultGroupField(node.views, groupFields)
    }
    for (const raw of nonNull(node.items.nodes)) {
      const item = toItem(raw, status?.id ?? null)
      ;(item.archived ? archived : items).push(item)
    }
    if (!node.items.pageInfo.hasNextPage) break
    cursor = node.items.pageInfo.endCursor
  }

  archived.sort(byUpdatedDesc)
  return { project: project!, status, groupFields, defaultGroupFieldId, items, archived }
}

export const byUpdatedDesc = (a: BoardItem, b: BoardItem) =>
  b.updatedAt.localeCompare(a.updatedAt)

// ---------------------------------------------------------------------------
// Mutations

const ARCHIVE_ITEM = /* GraphQL */ `
  mutation ArchiveItem($projectId: ID!, $itemId: ID!) {
    archiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) {
      item {
        id
      }
    }
  }
`

const UNARCHIVE_ITEM = /* GraphQL */ `
  mutation UnarchiveItem($projectId: ID!, $itemId: ID!) {
    unarchiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) {
      item {
        id
      }
    }
  }
`

/** Archives (hides from every view) or restores a project item. It is not deleted. */
export function setArchived(
  token: string,
  args: { projectId: string; itemId: string; archived: boolean },
) {
  return gql(token, args.archived ? ARCHIVE_ITEM : UNARCHIVE_ITEM, {
    projectId: args.projectId,
    itemId: args.itemId,
  })
}

const SET_STATUS = /* GraphQL */ `
  mutation SetStatus($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
    updateProjectV2ItemFieldValue(
      input: {
        projectId: $projectId
        itemId: $itemId
        fieldId: $fieldId
        value: { singleSelectOptionId: $optionId }
      }
    ) {
      projectV2Item {
        id
      }
    }
  }
`

const CLEAR_STATUS = /* GraphQL */ `
  mutation ClearStatus($projectId: ID!, $itemId: ID!, $fieldId: ID!) {
    clearProjectV2ItemFieldValue(
      input: { projectId: $projectId, itemId: $itemId, fieldId: $fieldId }
    ) {
      projectV2Item {
        id
      }
    }
  }
`

/** Sets a single-select field (Status, Tag, ...); a null option clears it. */
export function setSingleSelect(
  token: string,
  args: { projectId: string; itemId: string; fieldId: string; optionId: string | null },
) {
  return args.optionId
    ? gql(token, SET_STATUS, args)
    : gql(token, CLEAR_STATUS, {
        projectId: args.projectId,
        itemId: args.itemId,
        fieldId: args.fieldId,
      })
}

const SET_POSITION = /* GraphQL */ `
  mutation SetPosition($projectId: ID!, $itemId: ID!, $afterId: ID) {
    updateProjectV2ItemPosition(
      input: { projectId: $projectId, itemId: $itemId, afterId: $afterId }
    ) {
      clientMutationId
    }
  }
`

/** Places an item directly after `afterId`, or first in the project when null. */
export function setItemPosition(
  token: string,
  args: { projectId: string; itemId: string; afterId: string | null },
) {
  return gql(token, SET_POSITION, args)
}

const ADD_DRAFT = /* GraphQL */ `
  mutation AddDraft($projectId: ID!, $title: String!, $body: String) {
    addProjectV2DraftIssue(input: { projectId: $projectId, title: $title, body: $body }) {
      projectItem {
        id
        content {
          ... on DraftIssue {
            id
          }
        }
      }
    }
  }
`

export async function addDraftIssue(
  token: string,
  args: { projectId: string; title: string; body: string },
): Promise<{ itemId: string; draftId: string | null }> {
  const data = await gql<{
    addProjectV2DraftIssue: { projectItem: { id: string; content: { id?: string } | null } }
  }>(token, ADD_DRAFT, args)
  const item = data.addProjectV2DraftIssue.projectItem
  return { itemId: item.id, draftId: item.content?.id ?? null }
}

const UPDATE_DRAFT = /* GraphQL */ `
  mutation UpdateDraft($draftIssueId: ID!, $title: String!, $body: String) {
    updateProjectV2DraftIssue(input: { draftIssueId: $draftIssueId, title: $title, body: $body }) {
      draftIssue {
        id
      }
    }
  }
`

export function updateDraftIssue(
  token: string,
  args: { draftIssueId: string; title: string; body: string },
) {
  return gql(token, UPDATE_DRAFT, args)
}

export interface RepoOption {
  id: string
  nameWithOwner: string
  /** Linked to the project: listed first when picking where a draft goes. */
  linked: boolean
}

const REPO_FIELDS = /* GraphQL */ `
  fragment RepoFields on Repository {
    id
    nameWithOwner
    isArchived
    hasIssuesEnabled
  }
`

const REPOS = /* GraphQL */ `
  query Repos($projectId: ID!) {
    node(id: $projectId) {
      ... on ProjectV2 {
        repositories(first: 50) {
          nodes {
            ...RepoFields
          }
        }
      }
    }
    viewer {
      repositories(
        first: 100
        isArchived: false
        affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
        ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        nodes {
          ...RepoFields
        }
      }
    }
  }
  ${REPO_FIELDS}
`

type RawRepo = { id: string; nameWithOwner: string; isArchived: boolean; hasIssuesEnabled: boolean }

/**
 * Repositories a draft can become an issue in: the project's linked ones
 * first, then the viewer's own and organisations', most recently pushed first.
 * Archived repositories and those with issues turned off are left out.
 */
export async function fetchIssueRepos(token: string, projectId: string): Promise<RepoOption[]> {
  const data = await gql<{
    node: { repositories?: { nodes: (RawRepo | null)[] } } | null
    viewer: { repositories: { nodes: (RawRepo | null)[] } }
  }>(token, REPOS, { projectId })
  const usable = (r: RawRepo) => !r.isArchived && r.hasIssuesEnabled
  const linked = nonNull(data.node?.repositories?.nodes).filter(usable)
  const seen = new Set(linked.map((r) => r.id))
  const own = nonNull(data.viewer.repositories.nodes).filter((r) => usable(r) && !seen.has(r.id))
  return [
    ...linked.map((r) => ({ id: r.id, nameWithOwner: r.nameWithOwner, linked: true })),
    ...own.map((r) => ({ id: r.id, nameWithOwner: r.nameWithOwner, linked: false })),
  ]
}

const CONVERT_DRAFT = /* GraphQL */ `
  mutation ConvertDraft($itemId: ID!, $repositoryId: ID!) {
    convertProjectV2DraftIssueItemToIssue(input: { itemId: $itemId, repositoryId: $repositoryId }) {
      item {
        id
        content {
          ... on Issue {
            id
            number
            url
            state
            repository {
              nameWithOwner
            }
          }
        }
      }
    }
  }
`

export interface ConvertedIssue {
  itemId: string
  contentId: string
  number: number
  url: string
  state: string
  repo: string
}

/** Turns a draft into a real issue in `repositoryId`; it stays on the board. */
export async function convertDraftToIssue(
  token: string,
  args: { itemId: string; repositoryId: string },
): Promise<ConvertedIssue> {
  const data = await gql<{
    convertProjectV2DraftIssueItemToIssue: {
      item: {
        id: string
        content: {
          id?: string
          number?: number
          url?: string
          state?: string
          repository?: { nameWithOwner: string }
        } | null
      } | null
    }
  }>(token, CONVERT_DRAFT, args)
  const item = data.convertProjectV2DraftIssueItemToIssue.item
  const c = item?.content
  if (!item || !c?.id || c.number == null || !c.url || !c.repository) {
    throw new GraphQLError('GitHub did not return the new issue.')
  }
  return {
    itemId: item.id,
    contentId: c.id,
    number: c.number,
    url: c.url,
    state: c.state ?? 'OPEN',
    repo: c.repository.nameWithOwner,
  }
}

// ---------------------------------------------------------------------------
// Card colour
//
// A card's own colour lives in its description as an HTML comment, which
// GitHub does not render: `<!-- itera:color=#3b82f6 -->` or `=blue`. So it
// travels with the issue, pull request or draft, and every copy of the app
// sees it. Keys written before the app was renamed say `kanban:color`; they are
// still read, and replaced with the new name when the colour is next changed.

const CARD_COLOR = /[ \t]*<!--\s*(?:itera|kanban):color=([#\w]+)\s*-->[ \t]*(\r?\n)?/g

export const parseCardColor = (body: string): ColorChoice | null => {
  for (const m of body.matchAll(CARD_COLOR)) {
    const value = m[1].toLowerCase()
    if (isColorChoice(value)) return value
  }
  return null
}

export const stripCardColor = (body: string) => body.replace(CARD_COLOR, '').trimEnd()

/** The description with its colour key set to `color` (or removed, for null), at the end. */
export const withCardColor = (body: string, color: ColorChoice | null) => {
  const text = stripCardColor(body)
  if (!color) return text
  const key = `<!-- itera:color=${color} -->`
  return text ? `${text}\n\n${key}` : key
}

const CONTENT_BODY = /* GraphQL */ `
  query ContentBody($id: ID!) {
    node(id: $id) {
      ... on Issue {
        body
      }
      ... on PullRequest {
        body
      }
      ... on DraftIssue {
        body
      }
    }
  }
`

const UPDATE_ISSUE_BODY = /* GraphQL */ `
  mutation UpdateIssueBody($id: ID!, $body: String!) {
    updateIssue(input: { id: $id, body: $body }) {
      issue {
        id
      }
    }
  }
`

const UPDATE_PR_BODY = /* GraphQL */ `
  mutation UpdatePullRequestBody($id: ID!, $body: String!) {
    updatePullRequest(input: { pullRequestId: $id, body: $body }) {
      pullRequest {
        id
      }
    }
  }
`

const UPDATE_DRAFT_BODY = /* GraphQL */ `
  mutation UpdateDraftBody($id: ID!, $body: String!) {
    updateProjectV2DraftIssue(input: { draftIssueId: $id, body: $body }) {
      draftIssue {
        id
      }
    }
  }
`

/**
 * Sets the colour key in an issue's, pull request's or draft's description.
 * Reads the description from GitHub first, so an edit made elsewhere since the
 * board loaded is kept.
 */
export async function setCardColor(
  token: string,
  args: { kind: ItemKind; contentId: string; color: ColorChoice | null },
) {
  const mutation =
    args.kind === 'ISSUE'
      ? UPDATE_ISSUE_BODY
      : args.kind === 'PULL_REQUEST'
        ? UPDATE_PR_BODY
        : args.kind === 'DRAFT_ISSUE'
          ? UPDATE_DRAFT_BODY
          : null
  if (!mutation) throw new GraphQLError('This item cannot be edited.')

  const data = await gql<{ node: { body?: string | null } | null }>(token, CONTENT_BODY, {
    id: args.contentId,
  })
  if (!data.node) throw new GraphQLError('The item was not found, or the token cannot read it.')
  const current = data.node.body ?? ''
  const next = withCardColor(current, args.color)
  if (next === current) return
  await gql(token, mutation, { id: args.contentId, body: next })
}
