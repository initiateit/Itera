import { openUrl } from '@tauri-apps/plugin-opener'
import remarkGfm from 'remark-gfm'
import { SolidMarkdown } from 'solid-markdown'
import { styled } from 'styled-system/jsx'
import { Heading } from '~/components/ui/heading'
import { Link } from '~/components/ui/link'
import { Text } from '~/components/ui/text'

// GitHub-flavored Markdown (task lists, tables, autolinks) rendered through Park UI typography. Raw HTML in the source is not
// rendered, and links open in the system browser instead of the app window.

const List = styled('ul', { base: { ps: '5', display: 'flex', flexDir: 'column', gap: '1' } })
const OrderedList = styled('ol', {
  base: { ps: '5', display: 'flex', flexDir: 'column', gap: '1' },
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

const openExternal = (href: string | undefined) => (e: MouseEvent) => {
  e.preventDefault()
  if (href && /^https?:\/\//i.test(href)) void openUrl(href)
}

export function Markdown(props: { children: string }) {
  return (
    <styled.div display="flex" flexDir="column" gap="3" textStyle="sm">
      <SolidMarkdown
        children={props.children}
        remarkPlugins={[remarkGfm]}
        components={{
          a: (p) => (
            <Link href={p.href} onClick={openExternal(p.href)}>
              {p.children}
            </Link>
          ),
          p: (p) => <Text textStyle="sm">{p.children}</Text>,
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
          ul: (p) => (
            <List listStyleType={p.class?.includes('contains-task-list') ? 'none' : 'disc'}>
              {p.children}
            </List>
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
