import { StrictMode, useMemo, useRef, useState } from 'react'
import {createRoot} from 'react-dom/client'
import {Table2, Upload, ShieldCheck, FileSpreadsheet, Download, WandSparkles, SlidersHorizontal, ListChecks, RotateCcw, Undo2, Redo2, ListFilter, FlaskConical, ChevronLeft, ChevronRight} from 'lucide-react'
import {arithmetic,cleanData,dateFormats,demo,exportCSV,exportTSV,filterRows,maxBytes,parseCSV,profileData,transform} from './data'
import type {ArithmeticOperator,Audit,Dataset,DateFormat,Options,RowFilter as FilterRule,Transform} from './data'
import GroupSummary from './GroupSummary'
import CrossTab from './CrossTab'
import RowFilter from './RowFilter'
import { buildAuditDataset, buildProfileDataset } from './report'
import { recordChange, redoChange, startHistory, undoChange } from './history'
import './style.css'

const initialOptions: Options = {trim:true,headers:true,deduplicate:false,dropEmpty:false}
const cleaningOptions: {key: keyof Options; label:string; note:string}[] = [
  {key:'trim',label:'Trim whitespace',note:'Remove spaces at the edges of each field.'},
  {key:'headers',label:'Standardize headers',note:'Use unique column names in snake_case.'},
  {key:'deduplicate',label:'Remove duplicate rows',note:'Keep the first copy of each exact match.'},
  {key:'dropEmpty',label:'Remove blank rows',note:'Drop rows where every field is empty.'},
]
const previewPageSizes = [8,25,50]
const demoSource = {data:parseCSV(demo),name:'cafe-sales-demo.csv',sample:true}

function save(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text],{type:mime}))
  const link=document.createElement('a')
  link.href=url;link.download=filename;link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

function DataPreview({data,original,audit,spreadsheet,onDownload}: {data:Dataset;original:Dataset;audit:Audit[];spreadsheet:boolean;onDownload:(suffix:string,text:string)=>void}) {
  const [view,setView] = useState<'original'|'cleaned'>('cleaned')
  const [page,setPage] = useState(0)
  const [pageSize,setPageSize] = useState(previewPageSizes[0])
  const [query,setQuery] = useState('')
  const [searchColumns,setSearchColumns] = useState<{original:number;cleaned:number}>({original:-1,cleaned:-1})
  const shown = view === 'cleaned' ? data : original
  const search = query.trim().toLowerCase()
  const selectedColumn = searchColumns[view]
  const searchColumn = selectedColumn < shown.headers.length ? selectedColumn : -1
  const matchingRows = useMemo(()=>shown.rows.flatMap((row,index)=>{
    const matches = !search || (searchColumn === -1
      ? row.some(cell=>cell.toLowerCase().includes(search))
      : row[searchColumn].toLowerCase().includes(search))
    return matches ? [{row,index}] : []
  }),[shown,search,searchColumn])
  const last = Math.max(0,Math.ceil(matchingRows.length / pageSize)-1)
  const current = Math.min(last,page)
  const profile = useMemo(()=>profileData(shown),[shown])
  return <section className="panel preview" aria-labelledby="preview-title">
    <div className="preview-header"><div><h2 id="preview-title">Data preview</h2><p>Compare the source with your working copy.</p></div>
    <div className="tabs" role="group" aria-label="Preview version">
      <button aria-pressed={view === 'original'} onClick={()=>{setView('original');setPage(0)}}>Original</button>
      <button aria-pressed={view === 'cleaned'} onClick={()=>{setView('cleaned');setPage(0)}}>Working copy</button>
    </div></div>
    <div className="preview-search">
      <label>Search rows<input type="search" value={query} onChange={event=>{setQuery(event.target.value);setPage(0)}} placeholder={searchColumn === -1 ? 'Search any column' : 'Search selected column'}/></label>
      <label className="search-column">Search in<select value={searchColumn} onChange={event=>{setSearchColumns({...searchColumns,[view]:Number(event.target.value)});setPage(0)}}>
        <option value={-1}>All columns</option>
        {shown.headers.map((header,i)=><option key={i} value={i}>{header || 'Unnamed ' + (i+1)}</option>)}
      </select></label>
      <span role="status">{search && matchingRows.length + ' of ' + shown.rows.length + ' rows match'}</span>
    </div>
    <div className="table-wrap" tabIndex={0} role="region" aria-label={view === 'original' ? 'Original rows' : 'Working rows'}>
    <table><thead><tr><th scope="col">Row</th>{shown.headers.map((label,i)=><th scope="col" key={i}>{label || 'Unnamed ' + (i+1)}</th>)}</tr></thead>
    <tbody>{matchingRows.slice(current*pageSize,(current+1)*pageSize).map(({row,index})=><tr key={index}><th scope="row">{index+1}</th>{row.map((cell,j)=><td key={j}>{cell.trim() ? cell : <span className="missing">Empty</span>}</td>)}</tr>)}
    {!matchingRows.length && <tr><td colSpan={shown.headers.length + 1}>{shown.rows.length ? 'No matching rows.' : 'No data rows.'}</td></tr>}</tbody></table>
    </div>
    <div className="pagination">
      <label className="page-size">Rows per page<select value={pageSize} onChange={event=>{
        const nextSize=Number(event.target.value)
        setPage(Math.floor(current*pageSize/nextSize))
        setPageSize(nextSize)
      }}>{previewPageSizes.map(size=><option key={size}>{size}</option>)}</select></label>
      <span>{matchingRows.length ? (current*pageSize+1)+'–'+Math.min((current+1)*pageSize,matchingRows.length)+' of '+matchingRows.length : '0 rows'}</span>
    {last > 0 && <form className="page-jump" key={current + ':' + last} onSubmit={event=>{
      event.preventDefault()
      const value=Number(new FormData(event.currentTarget).get('page'))
      if (Number.isInteger(value) && value >= 1 && value <= last+1) setPage(value-1)
    }}>
      <label>Page <input name="page" type="number" min={1} max={last+1} step={1} defaultValue={current+1} required/></label>
      <span>of {last+1}</span>
      <button type="submit" aria-label="Go to page">Go</button>
    </form>}
    <div><button aria-label="Previous page" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={17}/></button><button aria-label="Next page" disabled={current===last} onClick={()=>setPage(current+1)}><ChevronRight size={17}/></button></div></div>
    <details className="column-profile">
      <summary>Column profile</summary>
      <ul>{shown.headers.map((header,i)=><li key={i}><span>{header || 'Unnamed ' + (i+1)}</span><span>{profile.missing[i]} empty · {profile.distinct[i]} distinct · {profile.oneTime[i]} appear once{profile.mixed[i] && ' · mixed numeric and text'}</span></li>)}</ul>
      <button className="button outline profile-download" onClick={()=>onDownload('-'+(view === 'original' ? 'original' : 'working')+'-profile.csv',exportCSV(buildProfileDataset(shown,profile),spreadsheet))}><Download size={16}/> Export column profile CSV</button>
    </details>
    <details className="column-profile">
      <summary>Audit log ({audit.length})</summary>
      {audit.length ? <>
        <ol>{audit.map((entry,i)=><li key={i}><span>{entry.operation}</span><span>{entry.affected} affected</span></li>)}</ol>
        <button className="button outline profile-download" onClick={()=>onDownload('-audit.csv',exportCSV(buildAuditDataset(audit),spreadsheet))}><Download size={16}/> Export audit log CSV</button>
      </> : <p>No changes applied.</p>}
    </details>
  </section>
}

function ColumnPicker({ label, data, value, onChange }: {label:string;data:Dataset;value:number;onChange:(value:number)=>void}) {
  return <label>{label}<select value={Math.min(value,data.headers.length-1)} onChange={event=>onChange(Number(event.target.value))}>{data.headers.map((header,i)=><option key={i} value={i}>{header || 'Unnamed ' + (i+1)}</option>)}</select></label>
}

function TransformForm({data,onApply}: {data:Dataset;onApply:(change:Transform)=>void}) {
  const [kind,setKind]=useState<Exclude<Transform['kind'],'multiply'>>('rename')
  const [column,setColumn]=useState(0)
  const [right,setRight]=useState(0)
  const [destination,setDestination]=useState(0)
  const [name,setName]=useState('')
  const [replacement,setReplacement]=useState('')
  const [casing,setCasing]=useState<'lower'|'upper'>('lower')
  const [dateFormat,setDateFormat]=useState<DateFormat>('YYYY-MM-DD')
  const [sortOrder,setSortOrder]=useState<'ascending'|'descending'>('ascending')
  const [sortMode,setSortMode]=useState<'text'|'number'>('text')
  const [separator,setSeparator]=useState('')
  const [joinSeparator,setJoinSeparator]=useState(' / ')
  const [keepDuplicate,setKeepDuplicate]=useState<'first'|'last'>('first')
  const [findText,setFindText]=useState('')
  const [replaceText,setReplaceText]=useState('')
  const [matchMode,setMatchMode]=useState<'cell'|'substring'>('cell')
  const [leftName,setLeftName]=useState('')
  const [rightName,setRightName]=useState('')
  const [operator,setOperator]=useState<ArithmeticOperator>('multiply')
  const needsTwoColumns = kind === 'calculate' || kind === 'combine'
  const needsName = kind === 'rename' || kind === 'duplicate' || needsTwoColumns
  return <form className="transform-form" onSubmit={event=>{
    event.preventDefault()
    const selected = Math.min(column,data.headers.length-1)
    if (kind === 'calculate') onApply({kind,column:selected,right:Math.min(right,data.headers.length-1),name,operator})
    else if (kind === 'rename' || kind === 'duplicate') onApply({kind,column:selected,name})
    else if (kind === 'move') onApply({kind,column:selected,destination:Math.min(destination,data.headers.length-1)})
    else if (kind === 'replace') onApply({kind,column:selected,find:findText,replacement:replaceText,match:matchMode})
    else if (kind === 'deduplicateBy') onApply({kind,column:selected,keep:keepDuplicate})
    else if (kind === 'combine') onApply({kind,column:selected,right:Math.min(right,data.headers.length-1),name,separator:joinSeparator})
    else if (kind === 'split') onApply({kind,column:selected,separator,leftName,rightName})
    else if (kind === 'sort') onApply({kind,column:selected,order:sortOrder,mode:sortMode})
    else if (kind === 'date') onApply({kind,column:selected,format:dateFormat})
    else if (kind === 'fill') onApply({kind,column:selected,replacement})
    else if (kind === 'case') onApply({kind,column:selected,casing})
    else onApply({kind,column:selected})
  }}>
    <label>Operation<select value={kind} onChange={event=>setKind(event.target.value as Exclude<Transform['kind'],'multiply'>)}><option value="rename">Rename column</option><option value="duplicate">Duplicate column</option><option value="remove">Remove column</option><option value="move" disabled={data.headers.length < 2}>Move column</option><option value="number">Normalize numbers</option><option value="date">Normalize dates</option><option value="sort">Sort rows</option><option value="deduplicateBy">Deduplicate by column</option><option value="split">Split column</option><option value="combine" disabled={data.headers.length < 2}>Combine columns</option><option value="calculate">Calculate with two columns</option><option value="fill">Fill blank cells</option><option value="replace">Find and replace</option><option value="case">Standardize text case</option></select></label>
    <ColumnPicker label={needsTwoColumns ? 'First column' : 'Column'} data={data} value={column} onChange={setColumn}/>
    {needsTwoColumns && <ColumnPicker label="Second column" data={data} value={right} onChange={setRight}/>}
    {needsName && <label>New column name<input required maxLength={100} value={name} onChange={event=>setName(event.target.value)} placeholder={kind === 'calculate' ? 'revenue' : 'Column name'}/></label>}
    {kind === 'move' && <label>New position<select value={Math.min(destination,data.headers.length-1)} onChange={event=>setDestination(Number(event.target.value))}>
      {data.headers.map((_,index)=><option key={index} value={index}>{index+1}</option>)}
    </select></label>}
    {kind === 'calculate' && <>
      <label>Arithmetic<select value={operator} onChange={event=>setOperator(event.target.value as ArithmeticOperator)}>{Object.entries(arithmetic).map(([value,op])=><option key={value} value={value}>{op.label}</option>)}</select></label>
      <p className="helper">Uses the first column on the left. If either value is blank, the result stays blank.</p>
    </>}
    {kind === 'replace' && <>
      <label>Match<select value={matchMode} onChange={event=>setMatchMode(event.target.value === 'substring' ? 'substring' : 'cell')}><option value="cell">Whole cell</option><option value="substring">Anywhere in cell</option></select></label>
      <label>Find text<input required value={findText} onChange={event=>setFindText(event.target.value)}/></label>
      <label>Replace with (optional)<input value={replaceText} onChange={event=>setReplaceText(event.target.value)}/></label>
      <p className="helper">Matches are case-sensitive. A blank replacement removes the matching text.</p>
    </>}
    {kind === 'deduplicateBy' && <>
      <label>Keep row<select value={keepDuplicate} onChange={event=>setKeepDuplicate(event.target.value === 'last' ? 'last' : 'first')}><option value="first">First matching row</option><option value="last">Last matching row</option></select></label>
      <p className="helper">Keeps one row per nonblank value in this column. Matches ignore surrounding spaces and respect capitalization. Undo restores removed rows.</p>
    </>}
    {kind === 'combine' && <>
      <label>Separator (optional)<input maxLength={40} value={joinSeparator} onChange={event=>setJoinSeparator(event.target.value)}/></label>
      <p className="helper">The separator appears only when both cells contain a value. The original columns stay in the working copy.</p>
    </>}
    {kind === 'split' && <>
      <label>Separator<input required maxLength={40} value={separator} onChange={event=>setSeparator(event.target.value)} placeholder="/"/></label>
      <label>First new column<input required maxLength={100} value={leftName} onChange={event=>setLeftName(event.target.value)}/></label>
      <label>Second new column<input required maxLength={100} value={rightName} onChange={event=>setRightName(event.target.value)}/></label>
      <p className="helper">Splits at the first separator and keeps the source column. If there is no match, the second value is blank.</p>
    </>}
    {kind === 'sort' && <>
      <label>Sort as<select value={sortMode} onChange={event=>setSortMode(event.target.value === 'number' ? 'number' : 'text')}><option value="text">Text</option><option value="number">Number</option></select></label>
      <label>Direction<select value={sortOrder} onChange={event=>setSortOrder(event.target.value === 'descending' ? 'descending' : 'ascending')}><option value="ascending">Ascending</option><option value="descending">Descending</option></select></label>
      <p className="helper">Blank cells sort last. Ties keep their current row order.</p>
    </>}
    {kind === 'date' && <>
      <label>Source date format<select value={dateFormat} onChange={event=>setDateFormat(event.target.value as DateFormat)}>{dateFormats.map(format=><option key={format}>{format}</option>)}</select></label>
      <p className="helper">Converts dates to YYYY-MM-DD. Blanks stay as they are. Invalid dates stop the whole transform.</p>
    </>}
    {kind === 'fill' && <label>Replacement value<input required value={replacement} onChange={event=>setReplacement(event.target.value)}/></label>}
    {kind === 'case' && <label>Text case<select value={casing} onChange={event=>setCasing(event.target.value === 'upper' ? 'upper' : 'lower')}><option value="lower">Lowercase</option><option value="upper">Uppercase</option></select></label>}
    {kind === 'number' && <p className="helper">Converts plain numbers and removes leading zeros. Leave identifier columns as text.</p>}
    <button className="button outline" type="submit"><SlidersHorizontal size={16}/> Apply transform</button>
  </form>
}

function App() {
  const [source,setSource]=useState(demoSource)
  const [history,setHistory]=useState(()=>startHistory(demoSource.data))
  const {data:working,audit}=history.current
  const [options,setOptions]=useState(initialOptions)
  const [spreadsheet,setSpreadsheet]=useState(true)
  const [exportFormat,setExportFormat]=useState<'csv'|'tsv'>('csv')
  const [error,setError]=useState('')
  const [status,setStatus]=useState('')
  const [loading,setLoading]=useState(false)
  const [dragging,setDragging]=useState(false)
  const dragDepth=useRef(0)
  const [version,setVersion]=useState(0)
  const request=useRef(0)
  const fileInput=useRef<HTMLInputElement>(null)
  const originalSummary=useMemo(()=>profileData(source.data),[source.data])
  const summary=useMemo(()=>working === source.data ? originalSummary : profileData(working),[working,source.data,originalSummary])
  const number = new Intl.NumberFormat()
  const metrics = [
    ['Rows',working.rows.length,source.data.rows.length],
    ['Columns',working.headers.length,source.data.headers.length],
    ['Empty cells',summary.missing.reduce((sum,value)=>sum+value,0),originalSummary.missing.reduce((sum,value)=>sum+value,0)],
    ['Duplicate rows',summary.duplicate,originalSummary.duplicate],
  ] as const

  function downloadAnalysis(suffix:string,text:string,mime?:string) {
    save(source.name.replace(/\.(csv|tsv)$/i,'')+suffix,text,mime)
  }

  function load(next: typeof demoSource) {
    setSource(next);setHistory(startHistory(next.data));setOptions(initialOptions);setError('')
    setVersion(value=>value+1);setStatus('Loaded ' + next.name + '.')
  }

  async function importFile(file: File) {
    const id=++request.current
    setError('');setStatus('');setLoading(true)
    try {
      const extension = file.name.match(/\.(csv|tsv)$/i)?.[1].toLowerCase()
      if (!extension) throw Error('Choose a file with a .csv or .tsv extension.')
      if (file.size > maxBytes) throw Error('Choose a CSV or TSV file under 5 MB.')
      const input = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if (request.current === id) load({data:parseCSV(input,extension === 'tsv' ? '\t' : ','),name:file.name,sample:false})
    } catch (issue) {
      if (request.current === id) setError(issue instanceof TypeError ? 'Choose a CSV or TSV saved with UTF-8 encoding.' : (issue as Error).message)
    } finally {
      if (request.current === id) setLoading(false)
    }
  }

  function clean() {
    const result=cleanData(working,options)
    setHistory(previous=>recordChange(previous,{data:result.data,audit:[...audit,...result.audit]}));setError('')
    setStatus('Cleaning complete. Review the working copy and audit log.')
  }
  function applyOperation(operation: ()=>{data:Dataset; audit:Audit}) {
    try {
      const result=operation()
      setHistory(previous=>recordChange(previous,{data:result.data,audit:[...audit,result.audit]}));setError('');setStatus(result.audit.operation + '.')
    } catch (issue) {
      setStatus('');setError((issue as Error).message)
    }
  }

  return <>
    <a className="skip" href="#workspace">Skip to workspace</a>
    <header><div className="wrap top"><span className="brand"><span className="brand-mark"><Table2 size={20}/></span> Data Cleaning Studio</span><span className="privacy"><ShieldCheck size={17}/> Browser-only processing</span></div></header>
    <main>
      <section className="hero"><div className="wrap hero-inner"><div>
        <h1>Clean and transform CSV data</h1>
        <p>Find quality issues, apply fixes, and export a clean copy. Your original file stays on your device.</p>
      </div><div className={dragging ? 'hero-actions drop-zone dragging' : 'hero-actions drop-zone'}
        onDragEnter={event=>{
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          dragDepth.current++
          setDragging(true)
        }}
        onDragOver={event=>{
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          event.dataTransfer.dropEffect='copy'
        }}
        onDragLeave={()=>{
          dragDepth.current=Math.max(0,dragDepth.current-1)
          if (!dragDepth.current) setDragging(false)
        }}
        onDrop={event=>{
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          dragDepth.current=0
          setDragging(false)
          const {files}=event.dataTransfer
          if (files.length === 1) void importFile(files[0])
          else {
            request.current++
            setLoading(false)
            setStatus('')
            setError('Drop one CSV or TSV file at a time.')
          }
        }}>
        <input ref={fileInput} type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" hidden onChange={event=>{
          const file=event.currentTarget.files?.[0];event.currentTarget.value=''
          if(file) void importFile(file)
        }}/>
        <button className="button primary" onClick={()=>fileInput.current?.click()}><Upload size={17}/> Upload CSV or TSV</button>
        <button className="button outline" onClick={()=>{request.current++;setLoading(false);load(demoSource)}}><FlaskConical size={17}/> Load café demo</button>
        <small>Or drop a UTF-8 CSV or TSV here · up to 5 MB</small>
      </div></div></section>
      <section className="wrap workspace" id="workspace" tabIndex={-1} aria-labelledby="workspace-title">
        <div className="workspace-heading"><div className="file-heading"><span className="feature-icon"><FileSpreadsheet size={21}/></span><div><h2 id="workspace-title">{source.name}</h2><p>{source.sample ? 'Synthetic café sales dataset' : (/\.tsv$/i.test(source.name) ? 'Local TSV file' : 'Local CSV file')}{loading && ' · Reading file…'}</p></div></div>
        <div className="export-actions"><label className="export-toggle"><input type="checkbox" checked={spreadsheet} onChange={event=>setSpreadsheet(event.target.checked)}/> Spreadsheet-safe</label>
        <label className="export-format">Format<select value={exportFormat} onChange={event=>setExportFormat(event.target.value === 'tsv' ? 'tsv' : 'csv')}><option value="csv">CSV</option><option value="tsv">TSV</option></select></label>
        <button className="button primary" onClick={()=>{
          const isTSV = exportFormat === 'tsv'
          const contents = isTSV ? exportTSV(working,spreadsheet) : exportCSV(working,spreadsheet)
          downloadAnalysis('-cleaned.'+exportFormat,contents,isTSV ? 'text/tab-separated-values;charset=utf-8' : undefined)
        }}><Download size={17}/> Export {exportFormat.toUpperCase()}</button></div></div>
        <div className="feedback"><p role="alert">{error}</p><p role="status">{status}</p></div>
        <dl className="metrics" aria-label="Working copy compared with the original">{metrics.map(([label,value,original])=>{
          const difference = value - original
          const comparison = difference === 0 ? 'No change' : number.format(Math.abs(difference)) + (difference < 0 ? ' fewer' : ' more')
          return <div className="metric" key={label}><dt>{label}</dt><dd className="metric-value">{number.format(value)}</dd><dd className="metric-comparison">Original {number.format(original)} · {comparison}</dd></div>
        })}</dl>
        <div className="layout">
          <aside className="panel tools" aria-label="Cleaning and transformation tools">
            <h2><WandSparkles size={19}/> Cleaning rules</h2>
            <div className="rules">{cleaningOptions.map(rule=><label key={rule.key}><input type="checkbox" checked={options[rule.key]} onChange={event=>setOptions({...options,[rule.key]:event.target.checked})}/><span>{rule.label}<small>{rule.note}</small></span></label>)}</div>
            <button className="button primary wide" disabled={!Object.values(options).some(Boolean)} onClick={clean}>Apply cleaning</button>
            <div className="tool-divider"><h2><ListChecks size={19}/> Column transforms</h2><TransformForm data={working} onApply={(change:Transform)=>applyOperation(()=>transform(working,change))}/></div>
            <div className="tool-divider"><h2><ListFilter size={19}/> Filter rows</h2><RowFilter key={version} data={working} onApply={(rule:FilterRule)=>applyOperation(()=>filterRows(working,rule))}/></div>
            <div className="history-actions" role="group" aria-label="Change history">
              <button className="button outline" disabled={!history.past.length} onClick={()=>{setHistory(undoChange);setError('');setStatus('Undid the last change.')}}><Undo2 size={16}/> Undo</button>
              <button className="button outline" disabled={!history.future.length} onClick={()=>{setHistory(redoChange);setError('');setStatus('Redid the last change.')}}><Redo2 size={16}/> Redo</button>
            </div>
            <button className="reset" disabled={!audit.length} onClick={()=>{setHistory(previous=>recordChange(previous,{data:source.data,audit:[]}));setError('');setStatus('Restored the original data.')}}><RotateCcw size={15}/> Reset changes</button>
          </aside>
          <div className="analysis-stack"><DataPreview key={version} data={working} original={source.data} audit={audit} spreadsheet={spreadsheet} onDownload={downloadAnalysis}/><GroupSummary key={"summary-" + version} data={working} source={source.name} sample={source.sample} audit={audit} profile={summary} spreadsheet={spreadsheet} onDownload={downloadAnalysis}/><CrossTab key={"cross-tab-" + version} data={working} spreadsheet={spreadsheet} onDownload={downloadAnalysis}/></div>
        </div>
      </section>
    </main>
    <footer><div className="wrap"><span>Data Cleaning Studio</span><span>CSV analysis on your device</span></div></footer>
  </>
}
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
