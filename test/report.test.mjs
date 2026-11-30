import test from 'node:test'
import assert from 'node:assert/strict'
import {buildReport} from '../src/report.ts'
import {parseCSV,profileData,summarize} from '../src/data.ts'

test('includes current quality checks, audit entries and all grouped results',()=>{
  const data=parseCSV('Product,Revenue\nLatte,30\nLatte,\nTea,20')
  const summary=summarize(data,0,'sum',1)
  const result=buildReport({source:'demo.csv',sample:true,data,profile:profileData(data),audit:[{operation:'Trim whitespace',affected:2}],summary:{groupIndex:0,valueIndex:1,operation:'sum',...summary}})
  assert.match(result,/Synthetic café sales demonstration/)
  assert.match(result,/Empty cells: 1/)
  assert.match(result,/Trim whitespace \(2 affected\)/)
  assert.match(result,/Sum of Revenue/)
  assert.match(result,/blank or nonnumeric\): 1/)
  assert.match(result,/"Latte": 30/)
  assert.match(result,/"Tea": 20/)
})
