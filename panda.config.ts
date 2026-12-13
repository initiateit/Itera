import { pink } from './src/theme/colors/pink'
import { purple } from './src/theme/colors/purple'
import { mint } from './src/theme/colors/mint'
import { indigo } from './src/theme/colors/indigo'
import { cyan } from './src/theme/colors/cyan'
import { teal } from './src/theme/colors/teal'
import { yellow } from './src/theme/colors/yellow'
import { amber } from './src/theme/colors/amber'
import { orange } from './src/theme/colors/orange'
import { green } from './src/theme/colors/green'
import { red } from './src/theme/colors/red'
import { neutral } from './src/theme/colors/neutral'
import { blue } from './src/theme/colors/blue'
import { animationStyles } from './src/theme/animation-styles'
import { zIndex } from './src/theme/tokens/z-index'
import { shadows } from './src/theme/tokens/shadows'
import { durations } from './src/theme/tokens/durations'
import { colors } from './src/theme/tokens/colors'
import { textStyles } from './src/theme/text-styles'
import { layerStyles } from './src/theme/layer-styles'
import { keyframes } from './src/theme/keyframes'
import { globalCss } from './src/theme/global-css'
import { conditions } from './src/theme/conditions'
import { slotRecipes, recipes } from './src/theme/recipes'
import { defineConfig } from '@pandacss/dev'
import { paletteNames } from './src/lib/palettes'

export default defineConfig({
  preflight: true,
  presets: ['@pandacss/preset-base', '@pandacss/preset-panda'],
  jsxFramework: 'solid',
  include: ['./src/**/*.{js,jsx,ts,tsx}'],
  // Label and status badges pick their palette at runtime, so Panda cannot
  // see the values statically: generate the palette classes up front.
  staticCss: {
    css: [{ properties: { colorPalette: [...paletteNames] } }],
  },
  exclude: [],

  theme: {
    extend: {
      animationStyles: animationStyles,
      recipes: recipes,
      slotRecipes: slotRecipes,
      keyframes: keyframes,
      layerStyles: layerStyles,
      textStyles: textStyles,

      tokens: {
        colors: colors,
        durations: durations,
        zIndex: zIndex,
      },

      semanticTokens: {
        colors: {
          canvas: {
            value: {
              _light: '{colors.gray.1}',
              _dark: '{colors.gray.1}',
            },
          },

          fg: {
            default: {
              value: {
                _light: '{colors.gray.12}',
                _dark: '{colors.gray.12}',
              },
            },

            muted: {
              value: {
                _light: '{colors.gray.11}',
                _dark: '{colors.gray.11}',
              },
            },

            subtle: {
              value: {
                _light: '{colors.gray.10}',
                _dark: '{colors.gray.10}',
              },
            },
          },

          border: {
            value: {
              _light: '{colors.gray.4}',
              _dark: '{colors.gray.4}',
            },
          },

          error: {
            value: {
              _light: '{colors.red.9}',
              _dark: '{colors.red.9}',
            },
          },

          blue: blue,
          gray: neutral,
          mint: mint,
          red: red,
          green: green,
          orange: orange,
          amber: amber,
          yellow: yellow,
          teal: teal,
          cyan: cyan,
          indigo: indigo,
          purple: purple,
          pink: pink,
        },

        shadows: shadows,

        // Park UI's kbd recipe uses a "code" font that the presets do not define.
        fonts: {
          code: { value: '{fonts.mono}' },
          body: { value: "'Outfit Variable', Outfit, sans-serif" },
        },

        // Park UI's default radius ("sm"): l1 nests inside l2, l2 inside l3.
        radii: {
          l1: { value: '{radii.xs}' },
          l2: { value: '{radii.sm}' },
          l3: { value: '{radii.md}' },
        },
      },
    },
  },

  outdir: 'styled-system',
  globalCss: globalCss,
  conditions: conditions,
})