export const globalCss = {
  extend: {
    '*': {
      '--global-color-border': 'colors.border',
      '--global-color-placeholder': 'colors.fg.muted',
      '--global-color-selection': 'colors.colorPalette.subtle.bg',
      '--global-color-focus-ring': 'colors.colorPalette.solid.bg',
    },
    html: {
      colorPalette: 'mint',
      // Panda's reset reads the page font from this; the font preference
      // overrides it with an inline style on <html>.
      '--global-font-body': 'fonts.body',
    },
    body: {
      background: 'canvas',
      color: 'fg.default',
      // Desktop app: no stray text selection while clicking or dragging...
      userSelect: 'none',
      cursor: 'default',
    },
    // ...but keep it where people read or type.
    'input, textarea, [contenteditable], [role=dialog]': {
      userSelect: 'text',
    },
  },
}
