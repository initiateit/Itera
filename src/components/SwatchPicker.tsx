import { RotateCcwIcon } from 'lucide-solid'
import { For } from 'solid-js'
import { cva } from 'styled-system/css'
import { HStack, styled } from 'styled-system/jsx'
import { type ColorChoice, isCustomColor, type Palette, paletteNames } from '~/lib/palettes'
import { swatchColor } from '~/lib/prefs'

// cva so Panda extracts it statically; the button and the label share it.
const swatch = cva({
  base: {
    boxSize: '5',
    flexShrink: '0',
    borderRadius: 'full',
    borderWidth: '1px',
    borderColor: 'border',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'fg.muted',
    outlineOffset: '2px',
    _checked: { outline: '2px solid', outlineColor: 'fg.default' },
    _focusVisible: { outline: '2px solid', outlineColor: 'colorPalette.solid.bg' },
    '&:has(input:focus-visible)': { outline: '2px solid', outlineColor: 'colorPalette.solid.bg' },
  },
})

const Swatch = styled('button', swatch)
// A label, so a click anywhere on it opens the native colour picker.
const CustomSwatch = styled('label', swatch)

const RAINBOW =
  'conic-gradient(from 90deg, #f44, #fb3, #ee4, #4d6, #3cd, #46f, #b4f, #f4b, #f44)'

/**
 * A row of colour swatches. The first means "no override": it shows GitHub's
 * colour when there is one (`fallback`), else the theme default. The last
 * opens a colour picker for any custom colour.
 */
export function SwatchPicker(props: {
  label: string
  value: ColorChoice | null
  fallback?: Palette
  onChange: (color: ColorChoice | null) => void
  /**
   * Apply a custom colour while it is being picked (default). Off: only once
   * the picker closes, for colours that are saved to GitHub.
   */
  live?: boolean
  disabled?: boolean
}) {
  const custom = () => (isCustomColor(props.value) ? props.value : null)

  return (
    <HStack
      gap="1.5"
      role="radiogroup"
      aria-label={props.label}
      aria-disabled={props.disabled}
      flexWrap="wrap"
      opacity={props.disabled ? 0.5 : undefined}
      pointerEvents={props.disabled ? 'none' : undefined}
    >
      <Swatch
        type="button"
        role="radio"
        aria-checked={props.value === null}
        title={props.fallback ? `GitHub's colour (${props.fallback})` : 'Default'}
        style={props.fallback ? { background: swatchColor(props.fallback), color: 'white' } : undefined}
        onClick={() => props.onChange(null)}
      >
        <RotateCcwIcon size={11} />
      </Swatch>
      <For each={paletteNames}>
        {(palette) => (
          <Swatch
            type="button"
            role="radio"
            aria-checked={props.value === palette}
            title={palette}
            style={{ background: swatchColor(palette) }}
            onClick={() => props.onChange(palette)}
          />
        )}
      </For>
      <CustomSwatch
        role="radio"
        aria-checked={custom() !== null}
        title={custom() ? `Custom colour (${custom()})` : 'Custom colour…'}
        position="relative"
        style={{ background: custom() ?? RAINBOW }}
      >
        <input
          type="color"
          aria-label={`${props.label}: custom`}
          value={custom() ?? '#4cbba5'}
          disabled={props.disabled}
          onInput={(e) => {
            if (props.live !== false) props.onChange(e.currentTarget.value.toLowerCase() as ColorChoice)
          }}
          onChange={(e) => props.onChange(e.currentTarget.value.toLowerCase() as ColorChoice)}
          style={{
            position: 'absolute',
            inset: '0',
            opacity: '0',
            width: '100%',
            height: '100%',
            cursor: 'pointer',
          }}
        />
      </CustomSwatch>
    </HStack>
  )
}
