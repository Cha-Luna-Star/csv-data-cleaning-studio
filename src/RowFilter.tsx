import { useState } from 'react'
import { Filter } from 'lucide-react'
import type { Dataset, FilterOperation, RowFilter as Rule } from './data'

const operations: Record<FilterOperation,string> = {
  equals:'Equals',
  contains:'Contains',
  blank:'Is blank',
  filled:'Is not blank',
  greater:'Is greater than',
  less:'Is less than',
}

export default function RowFilter({data,onApply}: {data:Dataset;onApply:(rule:Rule)=>void}) {
  const [column,setColumn]=useState(0)
  const [operation,setOperation]=useState<FilterOperation>('equals')
  const [value,setValue]=useState('')
  const selected=Math.min(column,data.headers.length-1)
  const needsValue=operation !== 'blank' && operation !== 'filled'
  return <form className="transform-form" onSubmit={event=>{
    event.preventDefault()
    onApply({column:selected,operation,value})
  }}>
    <label>Column<select value={selected} onChange={event=>setColumn(Number(event.target.value))}>{data.headers.map((header,i)=><option key={i} value={i}>{header || 'Unnamed ' + (i+1)}</option>)}</select></label>
    <label>Condition<select value={operation} onChange={event=>setOperation(event.target.value as FilterOperation)}>{Object.entries(operations).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    {needsValue && <label>Match value<input required inputMode={operation === 'greater' || operation === 'less' ? 'decimal' : 'text'} value={value} onChange={event=>setValue(event.target.value)}/></label>}
    <p className="helper">Only matching rows stay in the working copy. Undo restores the removed rows.</p>
    <button className="button outline" type="submit"><Filter size={16}/> Apply filter</button>
  </form>
}