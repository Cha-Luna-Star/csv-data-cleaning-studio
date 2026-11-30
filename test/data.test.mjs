import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCSV,profileData,cleanData,transform,exportCSV,demo,summarize,filterRows} from '../src/data.ts'

test('parses BOM, escaped quotes, CRLF, and embedded newlines', () => {
  const data = parseCSV('\uFEFFName,Notes\r\nLatte,"a ""quote"",\nb"\r\n')
  assert.deepEqual(data,{headers:['Name','Notes'],rows:[['Latte','a "quote",\nb']]})
  assert.deepEqual(parseCSV(exportCSV(data)),data)
})
test('rejects malformed and ragged data', () => {
  assert.throws(()=>parseCSV('a,b\n"unclosed'), /closing quote/)
  assert.throws(()=>parseCSV('a,b\n1,2,3'), /Expected 2/)
  assert.throws(()=>parseCSV(''), /header/)
})
test('profiles and cleans the demonstration without changing the input', () => {
  const data = parseCSV(demo)
  assert.equal(profileData(data).duplicate,1)
  const result = cleanData(data,{trim:true,headers:true,deduplicate:true,dropEmpty:true})
  assert.equal(data.rows.length,12)
  assert.equal(result.data.rows.length,10)
  assert.equal(result.data.headers[0],'sale_date')
  assert.equal(result.audit.length,4)
})
test('normalizes numbers, derives revenue, and rejects invalid operands', () => {
  const data = parseCSV('qty,price\n02,115\n,120')
  assert.equal(transform(data,{kind:'number',column:0}).data.rows[0][0],'2')
  assert.deepEqual(transform(data,{kind:'multiply',column:0,right:1,name:'Revenue'}).data.rows,[['02','115','230'],['','120','']])
  assert.throws(()=>transform(parseCSV('qty,price\nx,2'),{kind:'multiply',column:0,right:1,name:'Revenue'}), /invalid numeric/)
})
test('protects formula-like values while preserving signed numbers', () => {
  const data = parseCSV('a,b\n=1+1,-20')
  assert.deepEqual(parseCSV(exportCSV(data)).rows,[["'=1+1",'-20']])
  assert.deepEqual(parseCSV(exportCSV(data,false)),data)
})
test('groups counts, totals and averages, and reports excluded rows', () => {
  const data = parseCSV('product,revenue\nLatte,10\nLatte,30\nLatte,\nCake,15\nCake,text\nTea,\n,7')
  assert.deepEqual(summarize(data,0,'count',1).groups.map(item=>item.value),[3,2,1,1])
  assert.deepEqual(summarize(data,0,'sum',1),{groups:[{key:'Latte',value:40},{key:'Cake',value:15},{key:'',value:7},{key:'Tea',value:null}],skipped:3})
  assert.equal(summarize(data,0,'average',1).groups[0].value,20)
})
test('filters case-insensitive text, blank cells, and numeric thresholds', () => {
  const data = parseCSV('product,qty\n Latte ,2\niced latte,04\nTea,\nCake,unknown')
  assert.equal(filterRows(data,{column:0,operation:'contains',value:'LATTE'}).data.rows.length,2)
  assert.equal(filterRows(data,{column:0,operation:'equals',value:'latte'}).audit.affected,3)
  assert.deepEqual(filterRows(data,{column:1,operation:'blank',value:''}).data.rows,[['Tea','']])
  assert.deepEqual(filterRows(data,{column:1,operation:'greater',value:'2'}).data.rows,[['iced latte','04']])
  assert.throws(()=>filterRows(data,{column:1,operation:'less',value:'invalid'}), /plain number/)
  assert.equal(data.rows.length,4)
})
test('fills only blanks and normalizes text casing in the selected column', () => {
  const data=parseCSV('Product,Payment\nLatte,\nlATTE, Card \nCake,  ')
  const filled=transform(data,{kind:'fill',column:1,replacement:'Unknown'})
  assert.deepEqual(filled.data.rows,[['Latte','Unknown'],['lATTE',' Card '],['Cake','Unknown']])
  assert.equal(filled.audit.affected,2)
  assert.throws(()=>transform(data,{kind:'fill',column:1,replacement:' '}),/nonblank/)
  const cased=transform(filled.data,{kind:'case',column:0,casing:'lower'})
  assert.deepEqual(cased.data.rows,[['latte','Unknown'],['latte',' Card '],['cake','Unknown']])
  assert.equal(cased.audit.affected,3)
  assert.equal(data.rows[0][1],'')
})