import test from 'node:test'
import assert from 'node:assert/strict'
import {buildGroupedDataset,buildReport} from '../src/report.ts'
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