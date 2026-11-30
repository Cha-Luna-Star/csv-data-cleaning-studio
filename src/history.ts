import type { Audit, Dataset } from './data'

export type Snapshot = {data:Dataset; audit:Audit[]}
type History = {past:Snapshot[]; current:Snapshot; future:Snapshot[]}

export const historyLimit = 10

export function startHistory(data: Dataset): History {
  return {past:[],current:{data,audit:[]},future:[]}
}

export function recordChange(history:History,current:Snapshot): History {
  return {past:[...history.past,history.current].slice(-historyLimit),current,future:[]}
}

export function undoChange(history:History): History {
  const previous=history.past.at(-1)
  if (!previous) return history
  return {past:history.past.slice(0,-1),current:previous,future:[history.current,...history.future]}
}

export function redoChange(history:History): History {
  const [next,...future]=history.future
  if (!next) return history
  return {past:[...history.past,history.current],current:next,future}
}