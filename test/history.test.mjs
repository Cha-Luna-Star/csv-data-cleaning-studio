import test from 'node:test'
import assert from 'node:assert/strict'
import {historyLimit,startHistory,recordChange,undoChange,redoChange} from '../src/history.ts'

const first={headers:['a'],rows:[['1']]}
const next={data:{headers:['b'],rows:first.rows},audit:[{operation:'Rename a',affected:1}]}
const latest={data:{headers:['c'],rows:first.rows},audit:[...next.audit,{operation:'Rename b',affected:1}]}

test('undo and redo restore the data and audit together',()=>{
  const history=recordChange(recordChange(startHistory(first),next),latest)
  const undone=undoChange(history)
  assert.deepEqual(undone.current,next)
  assert.deepEqual(undoChange(undone).current,{data:first,audit:[]})
  assert.deepEqual(redoChange(undone).current,latest)
})

test('a new change clears redo and keeps history bounded',()=>{
  let history=recordChange(undoChange(recordChange(startHistory(first),next)),latest)
  assert.equal(redoChange(history),history)
  for(let i=0;i<20;i++) history=recordChange(history,next)
  assert.equal(history.past.length,historyLimit)
})