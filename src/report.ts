import type { Audit, Dataset, SummaryOperation, profileData } from './data'

type Profile = ReturnType<typeof profileData>
type Group = {key:string; value:number | null}
type Report = {
  source: string
  sample: boolean
  data: Dataset
  profile: Profile
  audit: Audit[]
  summary: {groupIndex:number; valueIndex:number; operation:SummaryOperation; groups:Group[]; skipped:number}
}

const operationNames = {count:'Count rows',sum:'Sum',average:'Average',minimum:'Minimum',maximum:'Maximum',median:'Median'}
const oneLine = (value:string) => value.replace(/[\u0000-\u001f\u007f]+/g,' ').trim()
const number = new Intl.NumberFormat('en-US',{maximumSignificantDigits:12})
const header = (data:Dataset,index:number) => oneLine(data.headers[index]) || 'Unnamed column ' + (index + 1)

export function buildReport({source,sample,data,profile,audit,summary}:Report) {
  const lines = [
    'CSV Data Cleaning Studio — Analysis report',
    'Source: ' + oneLine(source),
    ...(sample ? ['Dataset: Synthetic café sales demonstration'] : []),
    '',
    'Working copy',
    'Rows: ' + data.rows.length,
    'Columns: ' + data.headers.length,
    'Empty cells: ' + profile.missing.reduce((sum,count)=>sum+count,0),
    'Exact duplicate rows: ' + profile.duplicate,
    '',
    'Column quality',
    ...data.headers.map((_,i)=>'- ' + header(data,i) + ': ' + profile.missing[i] + ' empty; ' + profile.distinct[i] + ' distinct; ' + profile.oneTime[i] + ' appear once' + (profile.mixed[i] ? '; mixed numeric and text' : '')),
    '',
    'Audit log',
    ...(audit.length ? audit.map(entry=>'- ' + oneLine(entry.operation) + ' (' + entry.affected + ' affected)') : ['No changes applied.']),
    '',
    'Group summary',
    'Group by: ' + header(data,summary.groupIndex),
    'Calculation: ' + operationNames[summary.operation] + (summary.operation === 'count' ? '' : ' of ' + header(data,summary.valueIndex)),
    ...(summary.operation === 'count' ? [] : ['Rows excluded from this calculation (blank or nonnumeric): ' + summary.skipped]),
    ...(summary.groups.length ? summary.groups.map(group=>'- ' + (group.key ? JSON.stringify(oneLine(group.key)) : '(blank)') + ': ' + (group.value === null ? 'Unavailable' : number.format(group.value))) : ['No rows to group.']),
  ]
  return lines.join('\n') + '\n'
}

export function buildGroupedDataset(data:Dataset, summary:Report['summary']):Dataset {
  const groupLabel = header(data,summary.groupIndex)
  const calculation = operationNames[summary.operation]
  const resultLabel = summary.operation === 'count' ? calculation : calculation + ' of ' + header(data,summary.valueIndex)
  return {
    headers:[groupLabel === resultLabel ? 'Group: ' + groupLabel : groupLabel, resultLabel],
    rows:summary.groups.map(group=>[group.key, group.value === null ? '' : String(group.value)]),
  }
}
export function buildProfileDataset(data:Dataset,profile:Profile):Dataset {
  return {
    headers:['Column position','Column name','Empty cells','Distinct values','Values appearing once','Mixed numeric and text'],
    rows:data.headers.map((name,index)=>[
      String(index+1),
      name,
      String(profile.missing[index]),
      String(profile.distinct[index]),
      String(profile.oneTime[index]),
      profile.mixed[index] ? 'Yes' : 'No',
    ]),
  }
}
export function buildAuditDataset(audit:Audit[]):Dataset {
  return {
    headers:['Step','Operation','Affected'],
    rows:audit.map((entry,index)=>[String(index+1),entry.operation,String(entry.affected)]),
  }
}