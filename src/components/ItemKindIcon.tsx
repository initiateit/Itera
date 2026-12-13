import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestDraftIcon,
  GitPullRequestIcon,
  LockIcon,
} from 'lucide-solid'
import { Match, Switch } from 'solid-js'
import { Box } from 'styled-system/jsx'
import type { BoardItem } from '~/lib/github'

/** "owner/repo#12", "Draft", ... */
export const itemReference = (item: BoardItem) => {
  if (item.kind === 'DRAFT_ISSUE') return 'Draft'
  if (item.kind === 'REDACTED') return 'Private item'
  return `${item.repo ?? ''}#${item.number ?? ''}`
}

/** GitHub-style state icon: open/closed/merged issue or pull request, or draft. */
export function ItemKindIcon(props: { item: BoardItem; size?: number }) {
  const size = () => props.size ?? 14
  const kind = () => props.item.kind
  const state = () => props.item.state

  return (
    <Box display="flex" flexShrink="0">
      <Switch fallback={<CircleDashedIcon size={size()} />}>
        <Match when={kind() === 'REDACTED'}>
          <LockIcon size={size()} />
        </Match>
        <Match when={kind() === 'ISSUE' && state() === 'OPEN'}>
          <Box color="green.11" display="flex">
            <CircleDotIcon size={size()} />
          </Box>
        </Match>
        <Match when={kind() === 'ISSUE'}>
          <Box color="purple.11" display="flex">
            <CircleCheckIcon size={size()} />
          </Box>
        </Match>
        <Match when={kind() === 'PULL_REQUEST' && state() === 'MERGED'}>
          <Box color="purple.11" display="flex">
            <GitMergeIcon size={size()} />
          </Box>
        </Match>
        <Match when={kind() === 'PULL_REQUEST' && state() === 'CLOSED'}>
          <Box color="red.11" display="flex">
            <GitPullRequestClosedIcon size={size()} />
          </Box>
        </Match>
        <Match when={kind() === 'PULL_REQUEST' && props.item.isDraftPR}>
          <GitPullRequestDraftIcon size={size()} />
        </Match>
        <Match when={kind() === 'PULL_REQUEST'}>
          <Box color="green.11" display="flex">
            <GitPullRequestIcon size={size()} />
          </Box>
        </Match>
      </Switch>
    </Box>
  )
}
