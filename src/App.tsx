import { getCurrentWindow } from '@tauri-apps/api/window'
import { onCleanup, onMount } from 'solid-js'
import { Flex } from 'styled-system/jsx'
import { BoardView } from '~/components/BoardView'
import { Header } from '~/components/Header'
import { ItemDrawer } from '~/components/ItemDrawer'
import { NewDraftDialog } from '~/components/NewDraftDialog'
import { SettingsDialog } from '~/components/SettingsDialog'
import { ViewTabs } from '~/components/ViewTabs'
import { Toaster } from '~/components/ui/toast'
import { app } from '~/lib/store'

export default function App() {
  onMount(() => {
    // The window starts hidden (tauri.conf.json) so there is no white flash:
    // show it once the first frame has been rendered.
    requestAnimationFrame(() => {
      void getCurrentWindow().show()
    })
    void app.init()

    // F5 / Ctrl+R refresh the board instead of reloading the webview.
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (e.key === 'F5' || (mod && e.key.toLowerCase() === 'r')) {
        e.preventDefault()
        void app.loadBoard()
      }
    }
    window.addEventListener('keydown', onKey)
    onCleanup(() => window.removeEventListener('keydown', onKey))
  })

  return (
    <>
      <Flex direction="column" h="100vh" overflow="hidden">
        <Header />
        <ViewTabs />
        <BoardView />
      </Flex>
      <ItemDrawer />
      <NewDraftDialog />
      <SettingsDialog />
      <Toaster />
    </>
  )
}
