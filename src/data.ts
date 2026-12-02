export type Dataset = {headers: string[]; rows: string[][]}
export type Options = {trim: boolean; headers: boolean; deduplicate: boolean; dropEmpty: boolean}
export type Audit = {operation: string; affected: number}

export const maxBytes = 5 * 1024 * 1024
const maxRows = 25000
const maxColumns = 100

export function parseCSV(input: string, delimiter: ',' | '\t' = ','): Dataset {
  const csv = input.replace(/^\uFEFF/, '')
  const records: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let closed = false

  function saveCell() {
    row.push(cell)
    if (row.length > maxColumns) throw Error('The file exceeds the 100-column limit.')
    cell = ''
    closed = false
  }

  function saveRow() {
    saveCell()
    records.push(row)
    if (records.length > maxRows + 1) throw Error('The file exceeds the 25,000-row limit.')
    row = []
  }

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i]
    if (quoted) {
      if (char === '"' && csv[i + 1] === '"') { cell += '"'; i++ }
      else if (char === '"') { quoted = false; closed = true }
      else cell += char
      continue
    }
    if (char === delimiter) saveCell()
    else if (char === '\r' || char === '\n') {
      saveRow()
      if (char === '\r' && csv[i + 1] === '\n') i++
    } else if (closed) throw Error('Unexpected text after a closing quote.')
    else if (char === '"') {
      if (cell) throw Error('A quote inside an unquoted field must be escaped.')
      quoted = true
    } else cell += char
  }
  if (quoted) throw Error('A quoted field is missing its closing quote.')
  if (row.length || cell || closed) saveRow()
  const [headers, ...rows] = records
  if (!headers?.some(header => header.trim())) throw Error('Include a header row with at least one column name.')
  return {headers, rows: rows.map((record, i) => {
    if (record.length === 1 && record[0] === '' && headers.length > 1) return headers.map(() => '')
    if (record.length !== headers.length) throw Error('Record ' + (i + 2) + ' has ' + record.length + ' fields. Expected ' + headers.length + '.')
    return record
  })}
}

export function profileData({headers,rows}: Dataset) {
  const missing: number[] = []
  const distinct: number[] = []
  const oneTime: number[] = []
  const mixed: boolean[] = []
  const numeric = /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/
  for (let i = 0; i < headers.length; i++) {
    const counts = new Map<string,number>()
    let empty = 0
    let numbers = 0
    let text = 0
    for (const row of rows) {
      const value = row[i].trim()
      if (!value) {
        empty++
        continue
      }
      counts.set(value,(counts.get(value) ?? 0) + 1)
      if (numeric.test(value)) numbers++
      else text++
    }
    missing.push(empty)
    distinct.push(counts.size)
    oneTime.push(Array.from(counts.values()).filter(count=>count===1).length)
    mixed.push(numbers > 0 && text > 0)
  }
  const duplicate = rows.length - new Set(rows.map(row => JSON.stringify(row))).size
  return {missing, distinct, oneTime, duplicate, mixed}
}

export function cleanData(data: Dataset, options: Options) {
  const audit: Audit[] = []
  let {headers, rows} = data
  if (options.trim) {
    let changes = 0
    rows = rows.map(row => row.map(cell => {
      const trimmed = cell.trim()
      changes += Number(trimmed !== cell)
      return trimmed
    }))
    audit.push({operation:'Trim cell whitespace', affected:changes})
  }
  if (options.headers) {
    const used = new Set<string>()
    const revised = headers.map((header, i) => {
      const base = header.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'') || 'column_' + (i + 1)
      let candidate = base
      for (let suffix = 2; used.has(candidate); suffix++) candidate = base + '_' + suffix
      used.add(candidate)
      return candidate
    })
    audit.push({operation:'Standardize column headers',affected:revised.filter((header,i) => header !== headers[i]).length})
    headers = revised
  }
  if (options.dropEmpty) {
    const next = rows.filter(row => row.some(cell => cell.trim()))
    audit.push({operation:'Remove blank rows',affected:rows.length - next.length})
    rows = next
  }
  if (options.deduplicate) {
    const seen = new Set<string>()
    const next = rows.filter(row => {
      const key = JSON.stringify(row)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    audit.push({operation:'Remove exact duplicate rows',affected:rows.length - next.length})
    rows = next
  }
  return {data:{headers,rows},audit}
}

export const dateFormats = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'] as const
export type DateFormat = typeof dateFormats[number]

export const arithmetic = {
  multiply: {label:'Multiply (×)', run:(left:number,right:number)=>left*right},
  add: {label:'Add (+)', run:(left:number,right:number)=>left+right},
  subtract: {label:'Subtract (−)', run:(left:number,right:number)=>left-right},
  divide: {label:'Divide (÷)', run:(left:number,right:number)=>left/right},
}

export type ArithmeticOperator = keyof typeof arithmetic

export type Transform =
  | {kind:'duplicate'; column:number; name:string}
  | {kind:'move'; column:number; destination:number}
  | {kind:'calculate'; column:number; right:number; name:string; operator:ArithmeticOperator}
  | {kind:'replace'; column:number; find:string; replacement:string; match:'cell'|'substring'}
  | {kind:'deduplicateBy'; column:number; keep:'first'|'last'}
  | {kind:'combine'; column:number; right:number; name:string; separator:string}
  | {kind:'split'; column:number; separator:string; leftName:string; rightName:string}
  | {kind:'date'; column:number; format:DateFormat}
  | {kind:'sort'; column:number; order:'ascending'|'descending'; mode:'text'|'number'}
  | {kind:'rename'; column:number; name:string}
  | {kind:'remove' | 'number'; column:number}
  | {kind:'multiply'; column:number; right:number; name:string}
  | {kind:'fill'; column:number; replacement:string}
  | {kind:'case'; column:number; casing:'lower' | 'upper'}

function normalizeDate(value:string, format:DateFormat) {
  const match = format === 'YYYY-MM-DD'
    ? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value)
    : /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (!match) return null
  const [first,second,third] = match.slice(1).map(Number)
  const [year,month,day] = format === 'YYYY-MM-DD' ? [first,second,third] : format === 'DD/MM/YYYY' ? [third,second,first] : [third,first,second]
  if (year < 1 || month < 1 || month > 12 || day < 1) return null
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const monthLengths = [31,leap ? 29 : 28,31,30,31,30,31,31,30,31,30,31]
  if (day > monthLengths[month-1]) return null
  return [String(year).padStart(4,'0'),String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-')
}

function readNumber(value: string) {
  const text = value.trim()
  if (!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

export function transform(data: Dataset, change: Transform): {data:Dataset; audit:Audit} {
  const {headers,rows} = data
  const label = headers[change.column]
  if (label === undefined) throw Error('Select a column.')
  if (change.kind === 'rename' || change.kind === 'multiply' || change.kind === 'calculate' || change.kind === 'duplicate') {
    if (!change.name.trim()) throw Error('Enter a column name.')
    if (headers.some((header,i) => header === change.name.trim() && (change.kind !== 'rename' || i !== change.column))) throw Error('This column name already exists.')
  }
  if (change.kind === 'rename') return {
    data:{headers:headers.map((header,i) => i === change.column ? change.name.trim() : header),rows},
    audit:{operation:'Rename ' + label,affected:Number(label !== change.name.trim())},
  }
  if (change.kind === 'remove') {
    if (headers.length < 2) throw Error('Keep at least one column.')
    return {data:{headers:headers.filter((_,i) => i !== change.column),rows:rows.map(row => row.filter((_,i) => i !== change.column))},audit:{operation:'Remove ' + label,affected:1}}
  }
  if (change.kind === 'multiply' || change.kind === 'calculate') {
    if (headers[change.right] === undefined) throw Error('Select a second column.')
    if (headers.length >= maxColumns) throw Error('Calculating another column would exceed the 100-column limit.')
    const operator = change.kind === 'multiply' ? 'multiply' : change.operator
    const next = rows.map((row,i) => {
      if (!row[change.column].trim() || !row[change.right].trim()) return [...row,'']
      const left = readNumber(row[change.column])
      const right = readNumber(row[change.right])
      if (left === null || right === null) throw Error('Row ' + (i + 1) + ' has an invalid numeric operand.')
      if (operator === 'divide' && right === 0) throw Error('Row ' + (i + 1) + ' divides by zero.')
      const value = arithmetic[operator].run(left,right)
      if (!Number.isFinite(value)) throw Error('Row ' + (i + 1) + ' produces a number outside the supported range.')
      return [...row,String(Number(value.toPrecision(15)))]
    })
    return {data:{headers:[...headers,change.name.trim()],rows:next},audit:{operation:'Calculate ' + change.name.trim(),affected:next.filter(row => row.at(-1) !== '').length}}
  }
  if (change.kind === 'fill' || change.kind === 'case') {
    if (change.kind === 'fill' && !change.replacement.trim()) throw Error('Enter a nonblank replacement.')
    let affected = 0
    const next = rows.map(row => {
      const cell = row[change.column]
      const value = change.kind === 'fill'
        ? cell.trim() ? cell : change.replacement
        : change.casing === 'lower' ? cell.toLowerCase() : cell.toUpperCase()
      if (value === cell) return row
      affected++
      return row.map((entry,i) => i === change.column ? value : entry)
    })
    const operation = change.kind === 'fill' ? 'Fill blanks in ' : 'Convert to ' + change.casing + 'case in '
    return {data:{headers,rows:next},audit:{operation:operation + label,affected}}
  }
  if (change.kind === 'duplicate') {
    if (headers.length >= maxColumns) throw Error('Duplicating would exceed the 100-column limit.')
    const name = change.name.trim()
    return {
      data:{headers:[...headers,name],rows:rows.map(row=>[...row,row[change.column]])},
      audit:{operation:'Copy ' + label + ' to ' + name,affected:1},
    }
  }
  if (change.kind === 'move') {
    const {column,destination} = change
    if (!Number.isInteger(destination) || destination < 0 || destination >= headers.length) throw Error('Choose a valid column position.')
    if (column === destination) return {data,audit:{operation:'Move ' + label,affected:0}}
    const order = headers.map((_,index)=>index)
    order.splice(column,1)
    order.splice(destination,0,column)
    return {
      data:{headers:order.map(index=>headers[index]),rows:rows.map(row=>order.map(index=>row[index]))},
      audit:{operation:'Move ' + label + ' to position ' + (destination+1),affected:1},
    }
  }
  if (change.kind === 'replace') {
    if (!change.find) throw Error('Enter text to find.')
    let affected = 0
    const next = rows.map(row => {
      const cell = row[change.column]
      const value = change.match === 'cell'
        ? cell === change.find ? change.replacement : cell
        : cell.replaceAll(change.find, () => change.replacement)
      if (value === cell) return row
      affected++
      return row.map((entry,index) => index === change.column ? value : entry)
    })
    return {
      data:{headers,rows:next},
      audit:{operation:'Find and replace in ' + label + (change.match === 'cell' ? ' (whole cell)' : ' (substring)'),affected},
    }
  }
  if (change.kind === 'deduplicateBy') {
    const retained = new Map<string,number>()
    rows.forEach((row,index) => {
      const key = row[change.column].trim()
      if (key && (change.keep === 'last' || !retained.has(key))) retained.set(key,index)
    })
    const next = rows.filter((row,index) => {
      const key = row[change.column].trim()
      return !key || retained.get(key) === index
    })
    return {
      data:{headers,rows:next},
      audit:{operation:'Deduplicate by ' + label + ' (keep ' + change.keep + ')',affected:rows.length-next.length},
    }
  }
  if (change.kind === 'combine') {
    const otherLabel = headers[change.right]
    const name = change.name.trim()
    if (otherLabel === undefined || change.right === change.column) throw Error('Select two different columns.')
    if (!name || headers.includes(name)) throw Error('Enter a unique name for the new column.')
    if (headers.length >= maxColumns) throw Error('Combining would exceed the 100-column limit.')
    let affected = 0
    const next = rows.map(row => {
      const combined = [row[change.column].trim(),row[change.right].trim()].filter(Boolean).join(change.separator)
      if (combined) affected++
      return [...row,combined]
    })
    return {
      data:{headers:[...headers,name],rows:next},
      audit:{operation:'Combine ' + label + ' and ' + otherLabel + ' into ' + name,affected},
    }
  }
  if (change.kind === 'split') {
    const leftName = change.leftName.trim()
    const rightName = change.rightName.trim()
    if (!change.separator) throw Error('Enter a separator.')
    if (!leftName || !rightName) throw Error('Enter both column names.')
    if (leftName === rightName || headers.includes(leftName) || headers.includes(rightName)) throw Error('Choose two unique column names.')
    if (headers.length + 2 > maxColumns) throw Error('Splitting would exceed the 100-column limit.')
    let affected = 0
    const next = rows.map(row => {
      const cell = row[change.column]
      const index = cell.indexOf(change.separator)
      if (index === -1) return [...row,cell.trim(),'']
      affected++
      return [...row,cell.slice(0,index).trim(),cell.slice(index+change.separator.length).trim()]
    })
    return {
      data:{headers:[...headers,leftName,rightName],rows:next},
      audit:{operation:'Split ' + label + ' into ' + leftName + ' and ' + rightName,affected},
    }
  }
  if (change.kind === 'sort') {
    const collator = new Intl.Collator('en',{sensitivity:'base',numeric:true})
    const ordered = rows.map((row,index) => {
      const cell = row[change.column].trim()
      const value = cell && change.mode === 'number' ? readNumber(cell) : cell || null
      if (cell && value === null) throw Error('Row ' + (index + 1) + ' contains a value that is not a plain number.')
      return {row,index,value}
    })
    const direction = change.order === 'ascending' ? 1 : -1
    ordered.sort((a,b) => {
      if (a.value === null) return b.value === null ? 0 : 1
      if (b.value === null) return -1
      const compared = typeof a.value === 'number' && typeof b.value === 'number'
        ? a.value - b.value
        : collator.compare(String(a.value),String(b.value))
      return direction * compared
    })
    return {
      data:{headers,rows:ordered.map(item=>item.row)},
      audit:{operation:'Sort ' + label + ' (' + change.mode + ', ' + change.order + ')',affected:ordered.filter((item,index)=>item.index !== index).length},
    }
  }
  if (change.kind === 'date') {
    let affected = 0
    const next = rows.map((row,index) => {
      const cell = row[change.column]
      if (!cell.trim()) return row
      const normalized = normalizeDate(cell.trim(),change.format)
      if (normalized === null) throw Error('Row ' + (index + 1) + ' is not a valid date in ' + change.format + '. No dates were changed.')
      if (normalized === cell) return row
      affected++
      return row.map((value,i) => i === change.column ? normalized : value)
    })
    return {data:{headers,rows:next},audit:{operation:'Normalize dates in ' + label + ' from ' + change.format,affected}}
  }
  let affected = 0
  const next = rows.map((row,i) => row.map((cell,j) => {
    if (j !== change.column || !cell.trim()) return cell
    const numeric = readNumber(cell)
    if (numeric === null) throw Error('Row ' + (i + 1) + ' contains a value that is not a plain number.')
    const normalized = String(numeric)
    affected += Number(cell !== normalized)
    return normalized
  }))
  return {data:{headers,rows:next},audit:{operation:'Normalize numbers in ' + label,affected}}
}

export function exportCSV(data:Dataset,safeForSpreadsheet = true) {
  return exportDelimited(data,',',safeForSpreadsheet)
}

export function exportTSV(data:Dataset,safeForSpreadsheet = true) {
  return exportDelimited(data,'\t',safeForSpreadsheet)
}

function exportDelimited({headers,rows}:Dataset,delimiter:','|'\t',safeForSpreadsheet:boolean) {
  return [headers,...rows].map(row => row.map(cell => {
    const guarded = safeForSpreadsheet && (/^[\t\r\n]/.test(cell) || (/^\s*[=+\-@＝＋－＠]/u.test(cell) && readNumber(cell) === null)) ? "'" + cell : cell
    return '"' + guarded.replaceAll('"','""') + '"'
  }).join(delimiter)).join('\r\n')
}

export const demo = ` Sale Date , Product ,Category, Units Sold , Unit Price ,Payment
2026-09-02, Iced Latte ,Coffee,02,115,Cash
2026-09-02,Cold Brew,Coffee,1,120,Card
2026-09-03,Matcha Latte,Tea,3,135,Card
2026-09-03,Croissant,Pastry,2,85,
2026-09-04,Iced Latte,Coffee,2,115,Cash
2026-09-04,Iced Latte,Coffee,2,115,Cash
2026-09-05,Cold Brew,Coffee,4,120,Card
,,,,,
2026-09-06,Matcha Latte,Tea,,135,Cash
2026-09-06,Croissant,Pastry,05,85,Card
2026-09-07,"Cookie, chocolate",Pastry,2,55,Cash
2026-09-07,Iced Latte,Coffee,3,115,Card`

export type SummaryOperation = 'count' | 'sum' | 'average' | 'minimum' | 'maximum' | 'median'

export function summarize(data: Dataset, groupColumn: number, operation: SummaryOperation, valueColumn: number) {
  const grouped = new Map<string, {count:number; valid:number; total:number; min:number; max:number; values:number[]}>()
  let skipped = 0
  for (const row of data.rows) {
    const key = row[groupColumn].trim() ? row[groupColumn] : ''
    let item = grouped.get(key)
    if (!item) {
      item = {count:0,valid:0,total:0,min:Infinity,max:-Infinity,values:[]}
      grouped.set(key,item)
    }
    item.count++
    if (operation === 'count') continue
    const numeric = readNumber(row[valueColumn])
    if (numeric === null) {
      skipped++
      continue
    }
    item.valid++
    item.total += numeric
    item.min = Math.min(item.min,numeric)
    item.max = Math.max(item.max,numeric)
    if (operation === 'median') item.values.push(numeric)
  }

  const groups = Array.from(grouped, ([key,item]) => {
    let value: number | null = null
    if (operation === 'count') value = item.count
    else if (item.valid) {
      switch (operation) {
        case 'minimum': value = item.min; break
        case 'maximum': value = item.max; break
        case 'sum': value = Number.isFinite(item.total) ? item.total : null; break
        case 'average': value = Number.isFinite(item.total) ? item.total / item.valid : null; break
        case 'median': {
          item.values.sort((a,b)=>a-b)
          const middle = Math.floor(item.values.length / 2)
          const low = item.values[Math.ceil(item.values.length / 2) - 1]
          const high = item.values[middle]
          value = low < 0 && high > 0 ? (low + high) / 2 : low + (high - low) / 2
          break
        }
      }
    }
    return {key,value}
  })
  groups.sort((a,b)=>{
    if (a.value === b.value) return a.key.localeCompare(b.key)
    if (a.value === null) return 1
    if (b.value === null) return -1
    return b.value - a.value
  })
  return {groups,skipped}
}
export type FilterOperation = 'equals' | 'contains' | 'blank' | 'filled' | 'greater' | 'less'
export type RowFilter = {column: number; operation: FilterOperation; value: string}

export function filterRows(data: Dataset, rule: RowFilter): {data: Dataset; audit: Audit} {
  const header = data.headers[rule.column]
  if (header === undefined) throw Error('Select a column.')
  const input = rule.value.trim()
  const numeric = rule.operation === 'greater' || rule.operation === 'less'
  const threshold = numeric ? readNumber(input) : null
  if (numeric && threshold === null) throw Error('Enter a plain number for the filter.')
  if ((rule.operation === 'equals' || rule.operation === 'contains') && !input) throw Error('Enter a match value or choose Is blank.')
  const text = input.toLowerCase()
  const rows = data.rows.filter(row=>{
    const cell = row[rule.column].trim()
    switch(rule.operation) {
      case 'equals': return cell.toLowerCase() === text
      case 'contains': return cell.toLowerCase().includes(text)
      case 'blank': return cell === ''
      case 'filled': return cell !== ''
      case 'greater':
      case 'less': {
        const value = readNumber(cell)
        return threshold !== null && value !== null && (rule.operation === 'greater' ? value > threshold : value < threshold)
      }
    }
  })
  const conditions: Record<FilterOperation,string> = {equals:'equals',contains:'contains',blank:'is blank',filled:'is not blank',greater:'is greater than',less:'is less than'}
  const criterion = rule.operation === 'blank' || rule.operation === 'filled' ? '' : ' ' + input
  return {data:{headers:data.headers,rows},audit:{operation:'Keep rows where ' + (header || 'column ' + (rule.column + 1)) + ' ' + conditions[rule.operation] + criterion,affected:data.rows.length - rows.length}}
}
export function crossTab(data:Dataset,rowColumn:number,categoryColumn:number) {
  const grouped = new Map<string, {counts:Map<string,number>;total:number}>()
  const columnTotals = new Map<string,number>()
  for (const row of data.rows) {
    const rowKey = row[rowColumn].trim() ? row[rowColumn] : ''
    const columnKey = row[categoryColumn].trim() ? row[categoryColumn] : ''
    let group = grouped.get(rowKey)
    if (!group) {
      group = {counts:new Map(),total:0}
      grouped.set(rowKey,group)
    }
    group.counts.set(columnKey,(group.counts.get(columnKey) ?? 0)+1)
    group.total++
    columnTotals.set(columnKey,(columnTotals.get(columnKey) ?? 0)+1)
  }
  const rows = Array.from(grouped,([key,item])=>({key,...item}))
  rows.sort((a,b)=>b.total-a.total || a.key.localeCompare(b.key))
  const columns = Array.from(columnTotals).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).map(([key])=>key)
  return {rows,columns}
}
export function crossTabDataset(data:Dataset,rowColumn:number,categoryColumn:number,result:ReturnType<typeof crossTab>):Dataset {
  const rowLabel=data.headers[rowColumn] || 'Unnamed column ' + (rowColumn+1)
  const columnLabel=data.headers[categoryColumn] || 'Unnamed column ' + (categoryColumn+1)
  return {
    headers:['Row: ' + rowLabel,'Column: ' + columnLabel,'Count'],
    rows:result.rows.flatMap(({key,counts})=>Array.from(counts,([category,count])=>[key,category,String(count)])),
  }
}