import { openUrl } from '@tauri-apps/plugin-opener'
import { Show } from 'solid-js'
import remarkGfm from 'remark-gfm'
import { CheckIcon } from 'lucide-solid'
import { SolidMarkdown } from 'solid-markdown'
import { css } from 'styled-system/css'
import { styled } from 'styled-system/jsx'
import { Heading } from '~/components/ui/heading'
import { Link } from '~/components/ui/link'
import { Text } from '~/components/ui/text'

// GitHub-flavored Markdown (task lists, tables, autolinks) rendered through Park UI typography. Raw HTML in the source is not
// rendered, and links open in the system browser instead of the app window.

const List = styled('ul', { base: { ps: '5', display: 'flex', flexDir: 'column', gap: '1.5' } })
const OrderedList = styled('ol', {
  base: { ps: '5', display: 'flex', flexDir: 'column', gap: '1.5' },
})
// GitHub task lists: no bullets, the checkbox sits in the indent instead.
const TaskList = styled('ul', { base: { display: 'flex', flexDir: 'column', gap: '1.5' } })
const TaskItem = styled('li', { base: { position: 'relative', ps: '7', listStyleType: 'none' } })
const Check = styled('span', {
  base: {
    position: 'absolute',
    insetStart: '0',
    top: '0',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSize: '4',
    // Centres the box on the first line of text (line height 1.5rem).
    mt: '1',
    borderWidth: '1.5px',
    borderColor: 'gray.outline.border',
    borderRadius: 'l1',
    color: 'colorPalette.solid.fg',
    _checked: { bg: 'colorPalette.solid.bg', borderColor: 'colorPalette.solid.bg' },
  },
})
const Code = styled('code', { base: { fontFamily: 'mono', fontSize: '0.9em' } })
const Pre = styled('pre', {
  base: {
    fontFamily: 'mono',
    textStyle: 'xs',
    overflowX: 'auto',
    p: '3',
    borderRadius: 'l2',
    bg: 'gray.subtle.bg',
  },
})
const Quote = styled('blockquote', {
  base: { ps: '3', borderStartWidth: '2px', color: 'fg.muted' },
})
const Image = styled('img', { base: { maxW: 'full', borderRadius: 'l2' } })
const Rule = styled('hr', { base: { borderColor: 'border' } })

// SolidMarkdown wraps its output in a div of its own: the spacing between blocks is set on it.
const root = css({
  display: 'flex',
  flexDir: 'column',
  gap: '3',
  // A line in bold alone right before a list ("**Checklist**") titles it: more room above,
  // less below.
  '& > p:has(> strong:only-child):has(+ ul, + ol)': { fontWeight: 'semibold' },
  '& > p:has(> strong:only-child):has(+ ul, + ol):not(:first-child)': { mt: '2' },
  '& > p:has(> strong:only-child) + :is(ul, ol)': { mt: '-1.5' },
})

const openExternal = (href: string | undefined) => (e: MouseEvent) => {
  e.preventDefault()
  if (href && /^https?:\/\//i.test(href)) void openUrl(href)
}

export function Markdown(props: { children: string }) {
  return (
    <styled.div textStyle="md">
      <SolidMarkdown
        class={root}
        children={props.children}
        remarkPlugins={[remarkGfm]}
        components={{
          a: (p) => (
            <Link href={p.href} onClick={openExternal(p.href)}>
              {p.children}
            </Link>
          ),
          p: (p) => <Text>{p.children}</Text>,
          h1: (p) => (
            <Heading as="h3" textStyle="xl">
              {p.children}
            </Heading>
          ),
          h2: (p) => (
            <Heading as="h3" textStyle="lg">
              {p.children}
            </Heading>
          ),
          h3: (p) => (
            <Heading as="h4" textStyle="md">
              {p.children}
            </Heading>
          ),
          h4: (p) => (
            <Heading as="h5" textStyle="sm">
              {p.children}
            </Heading>
          ),
          h5: (p) => (
            <Heading as="h6" textStyle="sm">
              {p.children}
            </Heading>
          ),
          h6: (p) => (
            <Heading as="h6" textStyle="sm">
              {p.children}
            </Heading>
          ),
          ul: (p) =>
            p.class?.includes('contains-task-list') ? (
              <TaskList>{p.children}</TaskList>
            ) : (
              <List listStyleType="disc">{p.children}</List>
            ),
          li: (p) =>
            p.class?.includes('task-list-item') ? (
              <TaskItem>{p.children}</TaskItem>
            ) : (
              <li>{p.children}</li>
            ),
          // Only task-list checkboxes reach here (raw HTML is not rendered). Read-only, as on GitHub
          // without write access to the body.
          input: (p) => (
            <Check
              role="img"
              aria-label={p.checked ? 'Done' : 'Not done'}
              data-checked={p.checked ? '' : undefined}
            >
              <Show when={p.checked}>
                <CheckIcon size={12} strokeWidth={3} />
              </Show>
            </Check>
          ),
          ol: (p) => <OrderedList listStyleType="decimal">{p.children}</OrderedList>,
          code: (p) => <Code>{p.children}</Code>,
          pre: (p) => <Pre>{p.children}</Pre>,
          blockquote: (p) => <Quote>{p.children}</Quote>,
          img: (p) => <Image src={p.src} alt={p.alt ?? ''} loading="lazy" />,
          hr: () => <Rule />,
        }}
      />
    </styled.div>
  )
}
