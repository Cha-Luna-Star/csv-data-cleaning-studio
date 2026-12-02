import test from 'node:test'
import assert from 'node:assert/strict'
import {buildAuditDataset,buildGroupedDataset,buildProfileDataset,buildReport} from '../src/report.ts'
import {exportCSV,parseCSV,profileData,summarize} from '../src/data.ts'

test('includes current quality checks, audit entries and all grouped results',()=>{
  const data=parseCSV('Product,Revenue\nLatte,30\nLatte,\nTea,20')
  const summary=summarize(data,0,'sum',1)
  const result=buildReport({source:'demo.csv',sample:true,data,profile:profileData(data),audit:[{operation:'Trim whitespace',affected:2}],summary:{groupIndex:0,valueIndex:1,operation:'sum',...summary}})
  assert.match(result,/Synthetic café sales demonstration/)
  assert.match(result,/Empty cells: 1/)
  assert.match(result,/Product: 0 empty; 2 distinct; 1 appear once/)
  assert.match(result,/Trim whitespace \(2 affected\)/)
  assert.match(result,/Sum of Revenue/)
  assert.match(result,/blank or nonnumeric\): 1/)
  assert.match(result,/"Latte": 30/)
  assert.match(result,/"Tea": 20/)
})

test('exports every grouped result as a spreadsheet-safe CSV with blank unavailable values',()=>{
  const data=parseCSV('Product,Revenue\n"Coffee, iced",12.5\n=Tea,2\nCake,')
  const summary={groupIndex:0,valueIndex:1,operation:'sum',...summarize(data,0,'sum',1)}
  const csv=exportCSV(buildGroupedDataset(data,summary))
  assert.deepEqual(parseCSV(csv),{
    headers:['Product','Sum of Revenue'],
    rows:[['Coffee, iced','12.5'],["'=Tea",'2'],['Cake','']],
  })
})
test('exports the complete column profile and preserves column positions',()=>{
  const data=parseCSV('Product,Amount,\nCafe,10,\nCafe,mixed,x\nTea,,x')
  const result=parseCSV(exportCSV(buildProfileDataset(data,profileData(data))))
  assert.deepEqual(result.headers,['Column position','Column name','Empty cells','Distinct values','Values appearing once','Mixed numeric and text'])
  assert.deepEqual(result.rows,[
    ['1','Product','0','2','1','No'],
    ['2','Amount','1','2','2','Yes'],
    ['3','','1','1','0','No'],
  ])
})
test('exports audit steps in order and includes steps with zero changes',()=>{
  const log=[{operation:'Trim whitespace',affected:0},{operation:'Keep rows where Size equals Large, iced',affected:2}]
  const result=parseCSV(exportCSV(buildAuditDataset(log)))
  assert.deepEqual(result,{
    headers:['Step','Operation','Affected'],
    rows:[['1','Trim whitespace','0'],['2','Keep rows where Size equals Large, iced','2']],
  })
})