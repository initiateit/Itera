// Data attached to draggables and drop targets (pragmatic-drag-and-drop).

export interface CardData {
  [key: string | symbol]: unknown
  kind: 'card'
  itemId: string
  columnId: string
  /** Swimlane the card is in, or null when the board is not grouped. */
  laneId: string | null
}

/** A column's card list; with swimlanes, one lane's cell of that column. */
export interface ColumnData {
  [key: string | symbol]: unknown
  kind: 'column'
  columnId: string
  laneId: string | null
}

export const isCardData = (d: Record<string | symbol, unknown>): d is CardData => d.kind === 'card'

export const isColumnData = (d: Record<string | symbol, unknown>): d is ColumnData =>
  d.kind === 'column'
