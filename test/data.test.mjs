import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCSV,profileData,cleanData,transform,exportCSV,demo} from '../src/data.ts'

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