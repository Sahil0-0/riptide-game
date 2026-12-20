import type { Board } from './board-view'

export { inspectBoard } from './board-view'
export const boards: Record<string, Board> = Object.fromEntries(
  Object.values(import.meta.glob<Board>('./*.board.ts', { eager: true, import: 'default' })).map((b) => [b.slug, b]),
)
