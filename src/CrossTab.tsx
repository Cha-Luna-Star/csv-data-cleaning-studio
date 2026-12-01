import {useMemo,useState} from 'react'
import {Download,Table2} from 'lucide-react'
import {crossTab,crossTabDataset,exportCSV,type Dataset} from './data'

export default function CrossTab({data,spreadsheet,onDownload}: {data:Dataset;spreadsheet:boolean;onDownload:(suffix:string,text:string)=>void}) {
  const [row,setRow]=useState(0)
  const [column,setColumn]=useState(1)
  const rowIndex=Math.min(row,data.headers.length-1)
  const columnIndex=Math.min(column,data.headers.length-1)
  const result=useMemo(()=>rowIndex===columnIndex ? null : crossTab(data,rowIndex,columnIndex),[data,rowIndex,columnIndex])
  const options=data.headers.map((header,i)=><option key={i} value={i}>{header || 'Unnamed ' + (i+1)}</option>)
  const rows=result?.rows.slice(0,30) ?? []
  const columns=result?.columns.slice(0,12) ?? []
  const valueLabel=(value:string)=>value || '(blank)'
  return <details className="panel cross-tab">
    <summary><Table2 size={18} aria-hidden="true"/> Cross-tab counts</summary>
    <div className="summary-controls">
      <label>Row category<select value={rowIndex} onChange={e=>setRow(Number(e.target.value))}>{options}</select></label>
      <label>Column category<select value={columnIndex} onChange={e=>setColumn(Number(e.target.value))}>{options}</select></label>
    </div>
    {!result ? <p className="summary-status">Choose two different columns to cross-tabulate.</p>
      : !rows.length ? <p className="summary-status">No rows to count.</p>
      : <>
        <p className="summary-status">Showing {rows.length} of {result.rows.length} row categories and {columns.length} of {result.columns.length} column categories. Counts use the working copy.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Cross-tab counts">
          <table>
            <thead><tr><th scope="col">{data.headers[rowIndex] || 'Row category'}</th>{columns.map(key=><th scope="col" key={key}>{valueLabel(key)}</th>)}</tr></thead>
            <tbody>{rows.map(item=><tr key={item.key}><th scope="row">{valueLabel(item.key)}</th>{columns.map(key=><td key={key}>{item.counts.get(key) ?? 0}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <div className="report-action">
          <button className="button outline" onClick={()=>onDownload('-cross-tab.csv',exportCSV(crossTabDataset(data,rowIndex,columnIndex,result),spreadsheet))}><Download size={16}/> Export cross-tab CSV</button>
        </div>
      </>}
  </details>
}