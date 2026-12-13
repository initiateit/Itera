import { createListCollection } from '@ark-ui/solid/collection'
import { FilterIcon, XIcon } from 'lucide-solid'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import { Box, HStack, styled } from 'styled-system/jsx'
import { badge } from 'styled-system/recipes'
import * as Combobox from '~/components/ui/combobox'
import { paletteName, paletteStyle } from '~/lib/palettes'
import { app, type FilterValue } from '~/lib/store'

// Park UI's badge recipe on a <button>, so an active filter can be clicked away.
const BadgeButton = styled('button', badge)

/** Multi-select filter by field value (Tag, ...), label and assignee; active filters show as badges. */
export function FilterCombobox() {
  const { state, setState, filterOptions } = app
  const [query, setQuery] = createSignal('')

  const collection = createMemo(() => {
    const q = query().trim().toLowerCase()
    return createListCollection({
      items: filterOptions().filter((o) => !q || o.label.toLowerCase().includes(q)),
      itemToValue: (o) => o.value,
      itemToString: (o) => o.label,
      groupBy: (o) => o.group,
    })
  })

  const optionFor = (value: FilterValue) => filterOptions().find((o) => o.value === value)
  const remove = (value: FilterValue) => setState('filters', (fs) => fs.filter((f) => f !== value))

  return (
    <HStack gap="2" minW={{ base: '40', lg: '52' }} flexShrink="1">
      <Combobox.Root
        collection={collection()}
        multiple
        value={state.filters}
        onValueChange={(d) => setState('filters', d.value as FilterValue[])}
        onInputValueChange={(d) => setQuery(d.inputValue)}
        onOpenChange={(d) => {
          if (!d.open) setQuery('')
        }}
        openOnClick
        size="sm"
        width={{ base: '40', lg: '52' }}
        flexShrink="0"
        disabled={filterOptions().length === 0}
      >
        <Combobox.Control>
          <Combobox.Input placeholder="Filter cards" />
          <Combobox.IndicatorGroup>
            <Combobox.Trigger />
          </Combobox.IndicatorGroup>
        </Combobox.Control>
        <Portal>
          <Combobox.Positioner>
            <Combobox.Content>
              <Combobox.Empty>No matches</Combobox.Empty>
              <For each={collection().group()}>
                {([group, options]) => (
                  <Combobox.ItemGroup>
                    <Combobox.ItemGroupLabel>{group}</Combobox.ItemGroupLabel>
                    <For each={options}>
                      {(option) => (
                        <Combobox.Item item={option}>
                          <Combobox.ItemText>
                            {option.group === 'Assignees' ? `@${option.label}` : option.label}
                          </Combobox.ItemText>
                          <Combobox.ItemIndicator />
                        </Combobox.Item>
                      )}
                    </For>
                  </Combobox.ItemGroup>
                )}
              </For>
            </Combobox.Content>
          </Combobox.Positioner>
        </Portal>
      </Combobox.Root>

      <HStack gap="1" overflow="hidden" minW="0">
        <Show when={state.filters.length > 0}>
          <Box color="fg.muted" display="flex">
            <FilterIcon size={14} />
          </Box>
        </Show>
        <For each={state.filters}>
          {(value) => {
            const option = () => optionFor(value)
            return (
              <BadgeButton
                type="button"
                title="Remove filter"
                cursor="pointer"
                variant="outline"
                colorPalette={paletteName(option()?.palette ?? 'gray')}
                style={paletteStyle(option()?.palette ?? 'gray')}
                onClick={() => remove(value)}
              >
                {option()?.group === 'Assignees' ? `@${option()?.label}` : option()?.label}
                <XIcon />
              </BadgeButton>
            )
          }}
        </For>
      </HStack>
    </HStack>
  )
}
