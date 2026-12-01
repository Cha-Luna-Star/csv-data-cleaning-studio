import { useMemo, useState } from 'react'
import { ChartNoAxesColumnIncreasing, Download } from 'lucide-react'
import { exportCSV, summarize, type Audit, type Dataset, type SummaryOperation, type profileData } from './data'
import { buildGroupedDataset, buildReport } from './report'

const operations: Record<SummaryOperation, string> = {count:'Count rows',sum:'Sum',average:'Average',minimum:'Minimum',maximum:'Maximum',median:'Median'}
const format = new Intl.NumberFormat(undefined,{maximumSignificantDigits:10})

type Props = {data:Dataset;source:string;sample:boolean;audit:Audit[];profile:ReturnType<typeof profileData>;spreadsheet:boolean;onDownload:(suffix:string,text:string,mime?:string)=>void}

export default function GroupSummary({data,source,sample,audit,profile,spreadsheet,onDownload}:Props) {
  const [group,setGroup] = useState(0)
  const [value,setValue] = useState(0)
  const [operation,setOperation] = useState<SummaryOperation>('count')
  const [showAll,setShowAll] = useState(false)
  const groupIndex = Math.min(group,data.headers.length-1)
  const valueIndex = Math.min(value,data.headers.length-1)
  const summary = useMemo(()=>summarize(data,groupIndex,operation,valueIndex),[data,groupIndex,operation,valueIndex])
  const selectedSummary = {...summary,groupIndex,valueIndex,operation}
  const shown = showAll ? summary.groups : summary.groups.slice(0,10)
  const maxAbs = summary.groups.reduce((max,item)=>Math.max(max,Math.abs(item.value ?? 0)),0)
  const options = data.headers.map((header,i)=><option key={i} value={i}>{header || 'Unnamed ' + (i+1)}</option>)

  return <section className="panel summary-panel" aria-labelledby="summary-title">
    <div className="summary-header"><h2 id="summary-title"><ChartNoAxesColumnIncreasing size={19}/> Group summary</h2><p>Compare groups in the working copy.</p></div>
    <div className="summary-controls">
      <label>Group by<select value={groupIndex} onChange={event=>{setGroup(Number(event.target.value));setShowAll(false)}}>{options}</select></label>
      <label>Calculation<select value={operation} onChange={event=>{setOperation(event.target.value as SummaryOperation);setShowAll(false)}}>{Object.entries(operations).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      {operation !== 'count' && <label>Numeric column<select value={valueIndex} onChange={event=>{setValue(Number(event.target.value));setShowAll(false)}}>{options}</select></label>}
    </div>
    <p className="summary-status" role="status">{summary.groups.length} groups{operation !== 'count' && ' · ' + summary.skipped + (summary.skipped === 1 ? ' row' : ' rows') + ' excluded (blank or nonnumeric)'}</p>
    <div className="table-wrap summary-table" tabIndex={0} role="region" aria-label="Grouped results">
      <table><thead><tr><th scope="col">{data.headers[groupIndex] || 'Group'}</th><th scope="col">{operations[operation]}</th></tr></thead>
      <tbody>{shown.length ? shown.map(item=><tr key={item.key}><th scope="row">{item.key || <span className="missing">Blank</span>}</th>
        <td><div className="summary-value"><span>{item.value === null ? 'Unavailable' : format.format(item.value)}</span>
          {item.value !== null && maxAbs > 0 && <span aria-hidden="true" className="summary-track"><span className={item.value < 0 ? 'negative' : undefined} style={{width:Math.abs(item.value)/maxAbs*100+'%'}}/></span>}
        </div></td></tr>) : <tr><td colSpan={2}>No rows to group.</td></tr>}</tbody></table>
    </div>
    {summary.groups.length > 10 && <button className="button outline show-groups" onClick={()=>setShowAll(!showAll)}>{showAll ? 'Show top 10' : 'Show all ' + summary.groups.length + ' groups'}</button>}
    <div className="report-action">
      <button className="button outline" onClick={()=>onDownload('-summary.csv',exportCSV(buildGroupedDataset(data,selectedSummary),spreadsheet))}><Download size={16}/> Export summary CSV</button>
      <button className="button outline" onClick={()=>onDownload('-analysis.txt',buildReport({source,sample,data,profile,audit,summary:selectedSummary}),'text/plain;charset=utf-8')}><Download size={16}/> Download report</button>
    </div>
  </section>
}