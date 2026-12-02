import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCSV,profileData,cleanData,transform,exportCSV,exportTSV,demo,summarize,filterRows,crossTab,crossTabDataset} from '../src/data.ts'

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
test('normalizes selected date formats without guessing and rejects impossible dates', () => {
  const data=parseCSV('date\n03/04/2026\n29/02/2024\n""')
  const converted=transform(data,{kind:'date',column:0,format:'DD/MM/YYYY'})
  assert.deepEqual(converted.data.rows,[['2026-04-03'],['2024-02-29'],['']])
  assert.equal(converted.audit.affected,2)
  assert.equal(transform(parseCSV('date\n03/04/2026'),{kind:'date',column:0,format:'MM/DD/YYYY'}).data.rows[0][0],'2026-03-04')
  assert.throws(()=>transform(parseCSV('date\n2024-02-29\n1900-02-29'),{kind:'date',column:0,format:'YYYY-MM-DD'}),/Row 2/)
  assert.throws(()=>transform(parseCSV('date\n31/04/2026'),{kind:'date',column:0,format:'DD/MM/YYYY'}),/not a valid date/)
  assert.equal(data.rows[0][0],'03/04/2026')
})
test('sorts rows stably with blanks last and audits moved rows', () => {
  const data=parseCSV('product,revenue\nCoffee,2\nLatte,10\nCake,10\nTea,')
  const result=transform(data,{kind:'sort',column:1,mode:'number',order:'descending'})
  assert.deepEqual(result.data.rows.map(row=>row[0]),['Latte','Cake','Coffee','Tea'])
  assert.equal(result.audit.affected,3)
  assert.deepEqual(transform(data,{kind:'sort',column:0,mode:'text',order:'ascending'}).data.rows.map(row=>row[0]),['Cake','Coffee','Latte','Tea'])
  assert.throws(()=>transform(data,{kind:'sort',column:0,mode:'number',order:'ascending'}),/plain number/)
  assert.equal(data.rows[0][0],'Coffee')
})
test('splits at the first literal separator, preserves source values, and validates column names', () => {
  const data=parseCSV('item,qty\nCoffee / Iced Latte / Large,2\nCroissant,1\n,3')
  const change={kind:'split',column:0,separator:' / ',leftName:'Category',rightName:'Product'}
  const result=transform(data,change)
  assert.deepEqual(result.data.headers,['item','qty','Category','Product'])
  assert.deepEqual(result.data.rows,[
    ['Coffee / Iced Latte / Large','2','Coffee','Iced Latte / Large'],
    ['Croissant','1','Croissant',''],
    ['','3','',''],
  ])
  assert.equal(result.audit.affected,1)
  assert.throws(()=>transform(data,{...change,leftName:'qty'}),/unique column names/)
  assert.throws(()=>transform(data,{...change,separator:''}),/separator/)
  assert.equal(data.rows[0].length,2)
})
test('combines two columns with a separator only when both cells contain values', () => {
  const data=parseCSV('category,product\n Coffee , Latte\nPastry,\n,Croissant\n,')
  const change={kind:'combine',column:0,right:1,name:'Item',separator:' / '}
  const result=transform(data,change)
  assert.deepEqual(result.data.headers,['category','product','Item'])
  assert.deepEqual(result.data.rows.map(row=>row.at(-1)),['Coffee / Latte','Pastry','Croissant',''])
  assert.equal(result.audit.affected,3)
  assert.equal(transform(data,{...change,separator:''}).data.rows[0].at(-1),'CoffeeLatte')
  assert.throws(()=>transform(data,{...change,right:0}),/different columns/)
  assert.throws(()=>transform(data,{...change,name:'product'}),/unique name/)
  assert.equal(data.rows[0].length,2)
})
test('deduplicates nonblank keys while retaining row order and blank keys', () => {
  const data=parseCSV('id,amount\nA,10\n,20\n A ,30\na,40\n ,50\nB,60')
  const operation={kind:'deduplicateBy',column:0,keep:'first'}
  const first=transform(data,operation)
  const last=transform(data,{...operation,keep:'last'})
  assert.deepEqual(first.data.rows.map(row=>row[1]),['10','20','40','50','60'])
  assert.deepEqual(last.data.rows.map(row=>row[1]),['20','30','40','50','60'])
  assert.equal(first.audit.affected,1)
  assert.equal(data.rows.length,6)
})
test('imports quoted tab-separated fields without treating commas as delimiters', () => {
  const data=parseCSV('Name\tNotes\r\n"Cookie, chocolate"\t"contains\ta tab"\r\nTea\tplain, unquoted','\t')
  assert.deepEqual(data,{headers:['Name','Notes'],rows:[['Cookie, chocolate','contains\ta tab'],['Tea','plain, unquoted']]})
  assert.deepEqual(parseCSV(exportCSV(data)),data)
  assert.throws(()=>parseCSV('a\tb\n1\t2\t3','\t'),/Expected 2/)
})
test('calculates group medians for odd and even counts and preserves unavailable groups', () => {
  const data=parseCSV('Group,Value\nOdd,99\nOdd,1\nOdd,5\nEven,10\nEven,-4\nEmpty,text\nEmpty,')
  const lookup=operation=>Object.fromEntries(summarize(data,0,operation,1).groups.map(group=>[group.key,group.value]))
  assert.deepEqual(lookup('median'),{Odd:5,Even:3,Empty:null})
  assert.deepEqual(lookup('minimum'),{Odd:1,Even:-4,Empty:null})
  assert.deepEqual(lookup('maximum'),{Odd:99,Even:10,Empty:null})
  assert.equal(summarize(data,0,'median',1).skipped,2)
})
test('replaces whole cells or every literal substring in one column', () => {
  const data=parseCSV('product,notes\nCoffee,Coffee\nIced Coffee Coffee,Cold\ncoffee,')
  const change={kind:'replace',column:0,find:'Coffee',replacement:'Latte',match:'cell'}
  const exact=transform(data,change)
  assert.deepEqual(exact.data.rows.map(row=>row[0]),['Latte','Iced Coffee Coffee','coffee'])
  assert.equal(exact.audit.affected,1)
  const substring=transform(data,{...change,replacement:'$&!',match:'substring'})
  assert.deepEqual(substring.data.rows,[['$&!','Coffee'],['Iced $&! $&!','Cold'],['coffee','']])
  assert.equal(substring.audit.affected,2)
  assert.equal(transform(data,{...change,replacement:''}).data.rows[0][0],'')
  assert.throws(()=>transform(data,{...change,find:''}),/text to find/)
  assert.equal(data.rows[0][0],'Coffee')
})
test('calculates addition, subtraction, multiplication, and division without changing the source', () => {
  const data=parseCSV('revenue,cost\n120,30\n,2')
  const change={kind:'calculate',column:0,right:1,name:'result'}
  for (const [operator,expected] of Object.entries({multiply:'3600',add:'150',subtract:'90',divide:'4'})) {
    const result=transform(data,{...change,operator})
    assert.deepEqual(result.data.rows.map(row=>row[2]),[expected,''])
    assert.equal(result.audit.affected,1)
  }
  assert.throws(()=>transform(parseCSV('a,b\n1,2\n3,0'),{...change,operator:'divide'}),/Row 2 divides by zero/)
  assert.equal(data.rows[0].length,2)
})
test('cross-tabulates categories by count and treats blank cells as a category',()=>{
  const data=parseCSV('Product,Payment\nLatte,Card\nLatte,Card\nLatte,Cash\nTea,\nTea,Cash')
  const result=crossTab(data,0,1)
  assert.deepEqual(result.columns,['Card','Cash',''])
  assert.deepEqual(result.rows.map(({key,total})=>[key,total]),[['Latte',3],['Tea',2]])
  assert.equal(result.rows[0].counts.get('Card'),2)
  assert.equal(result.rows[1].counts.get(''),1)
  assert.equal(result.rows[1].counts.get('Card'),undefined)
  assert.deepEqual(crossTab(parseCSV('Product,Payment'),0,1),{rows:[],columns:[]})
})
test('exports observed cross-tab pairs including categories beyond the preview',()=>{
  const rows=Array.from({length:35},(_,i)=>['Product '+i,'Method '+i])
  rows.push(['Product 0',''],['Product 0',''],['=Example','Cash'])
  const data={headers:['Product','Payment'],rows}
  const output=parseCSV(exportCSV(crossTabDataset(data,0,1,crossTab(data,0,1))))
  assert.deepEqual(output.headers,['Row: Product','Column: Payment','Count'])
  assert.equal(output.rows.length,37)
  assert.ok(output.rows.some(row=>row[0]==='Product 34' && row[1]==='Method 34' && row[2]==='1'))
  assert.ok(output.rows.some(row=>row[0]==='Product 0' && row[1]==='' && row[2]==='2'))
  assert.ok(output.rows.some(row=>row[0]==="'=Example"))
})
test('counts distinct and one-time nonblank values after trimming with case preserved',()=>{
  const data=parseCSV('Product,Amount\n Latte ,1\nLatte,text\nlatte,1\n,\n ,')
  const {missing,distinct,oneTime,mixed}=profileData(data)
  assert.deepEqual(missing,[2,2])
  assert.deepEqual(distinct,[2,2])
  assert.deepEqual(oneTime,[1,1])
  assert.deepEqual(mixed,[false,true])
})
test('moves a column while keeping headers and values aligned',()=>{
  const data=parseCSV('A,B,C\n1,2,3\n4,5,6')
  const moved=transform(data,{kind:'move',column:0,destination:2})
  assert.deepEqual(moved.data,{headers:['B','C','A'],rows:[['2','3','1'],['5','6','4']]})
  assert.deepEqual(transform(moved.data,{kind:'move',column:2,destination:0}).data,data)
  assert.throws(()=>transform(data,{kind:'move',column:0,destination:3}),/valid column position/)
})
test('exports tab-delimited data with quoted tabs and spreadsheet protection',()=>{
  const data={headers:['Product','Notes'],rows:[['Iced, large','with\tmilk'],['Tea','=example']]}
  assert.deepEqual(parseCSV(exportTSV(data,false),'\t'),data)
  assert.deepEqual(parseCSV(exportTSV(data),'\t').rows,[['Iced, large','with\tmilk'],['Tea',"'=example"]])
})
test('duplicates exact column values and validates the new header',()=>{
  const data=parseCSV('Date,Product\n 3/4/2026 ,Latte\n,Tea')
  const result=transform(data,{kind:'duplicate',column:0,name:' Original Date '})
  assert.deepEqual(result.data.headers,['Date','Product','Original Date'])
  assert.deepEqual(result.data.rows,[[' 3/4/2026 ','Latte',' 3/4/2026 '],['','Tea','']])
  assert.equal(result.audit.affected,1)
  assert.throws(()=>transform(data,{kind:'duplicate',column:0,name:'Date'}),/already exists/)
  assert.equal(data.headers.length,2)
})