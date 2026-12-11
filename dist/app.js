/* Browser-local file conversion. No observation data is sent to a server. */
'use strict';
const B=BirdBridge,$=id=>document.getElementById(id);
const esc=value=>B.text(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults=()=>({rules:{},locations:{},library:null});
let settings=defaults(),storageWarning='';
try{const old=JSON.parse(localStorage.getItem('bird-bridge-v1')||'{}');settings={rules:old.rules||{},locations:old.locations||{},library:old.library||old.libraries?.ebird||null};}
catch{storageWarning='本机存储不可用，已确认对应与地点仅本次有效。';}
let library=settings.library||BIRD_DATA.ebird,index=B.buildIndex(library,BIRD_DATA.reviewSplits),groups=[],results=[],busy=false;
function message(value){$('messages').textContent=value;}
function save(){try{localStorage.setItem('bird-bridge-v1',JSON.stringify(settings));}catch{message('本机存储不足，请备份对应与地点。');}}
function download(data,name,type='application/octet-stream'){
 const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function field(label,key,g,type='text',options=null){
 const value=B.text(g[key]);
 const control=options?`<select data-field="${key}">${options.map(([v,label])=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(label)}</option>`).join('')}</select>`:`<input data-field="${key}" type="${type}" value="${esc(value)}" ${['duration','distance','lat','lon'].includes(key)?'step="any"':''}>`;
 return `<label>${label}${control}</label>`;
}
function metadataForm(g){
 const effort=['Stationary','Traveling'].includes(g.protocol);
 const defs=[
  ['日期','date','date',!B.dateParts(g.date).date],
  ['开始时刻','time','time',effort&&!B.parseTime(g.time)],
  ['时长（分钟）','duration','number',effort&&(B.blank(g.duration)||!(+g.duration>0))],
  ['观察人数','observers','number',!Number.isInteger(+g.observers)||+g.observers<1],
  ['观察地点','location','text',!g.location],
  ['国家代码','country','text',!/^[A-Z]{2}$/.test(g.country)],
  ['省份代码','province','text',g.country==='CN'&&!B.provinces.some(p=>p[1]===g.province)],
  ['观察方式','protocol','text',!['Stationary','Traveling','Incidental','Historical'].includes(g.protocol),[['','请选择'],['Stationary','定点'],['Traveling','行进'],['Incidental','随手'],['Historical','历史']]],
  ['是否记录全部鸟种','complete','text',!['Y','N'].includes(g.complete),[['','请选择'],['Y','是'],['N','否']]],
  ['行进距离（公里）','distance','number',g.protocol==='Traveling'&&!(+g.distance>0)],
  ['纬度（可选）','lat','number',false],['经度（可选）','lon','number',false],
  ['坐标系','coordSystem','text',!B.blank(g.lat)&&!g.coordSystem,[['','请选择'],['WGS84','WGS84（GPS / eBird）'],['GCJ02','GCJ-02（高德 / 腾讯）']]],
  ['清单备注','notes','text',false]
 ];
 const draw=d=>field(d[0],d[1],g,d[2],d[4]);
 return (defs.some(d=>d[3])?`<div class="form-grid">${defs.filter(d=>d[3]).map(draw).join('')}</div>`:'')+`<details class="optional"><summary>编辑时间与地点等信息</summary><div class="form-grid">${defs.filter(d=>!d[3]).map(draw).join('')}</div></details>`;
}
function taxonControl(m,j){
 return `<input type="search" data-search="${j}" placeholder="搜索鸟名或学名" aria-label="搜索目标鸟种"><select data-taxon="${j}" aria-label="选择目标鸟种"><option value="">请选择</option>${(m.candidates||[]).map(t=>`<option value="${esc(t.code)}">${esc(t.name)} · ${esc(t.sci)}</option>`).join('')}</select><label><input type="checkbox" data-remember> 记住此对应</label>`;
}
function render(){
 results=groups.map(g=>B.validate(g,'ebird',index,settings.rules));
 const ready=results.filter(r=>r.ready).length,observations=groups.reduce((n,g)=>n+g.observations.length,0);
 $('results').hidden=!groups.length;
 $('summary').textContent=`${groups.length} 份清单 · ${observations} 条记录`;
 const batch=[['observers','batchObservers'],['complete','batchComplete'],['protocol','batchProtocol'],['country','batchCountry']];
 for(const [key,id]of batch)$(id).closest('label').hidden=!groups.some(g=>B.blank(g[key]));
 $('batchSection').hidden=!groups.some(g=>batch.some(([key])=>B.blank(g[key])));
 $('download').disabled=!groups.length||ready!==groups.length||busy;
 $('download').textContent='下载导入文件';
 $('exportSummary').textContent=!groups.length?'上传并补全信息后即可下载。':ready===groups.length?`${groups.length} 份清单已就绪。`:`${groups.length-ready} 份清单待补充，完成后下载。`;
 const manual=[...new Set(results.flatMap(r=>r.matches.filter(m=>m.taxon&&['Gallinago gallinago','Columba livia'].includes(m.taxon.sci)).map(m=>m.taxon.name)))];if(ready===groups.length&&manual.length)$('exportSummary').textContent+=` ${manual.join('、')}在 eBird 中可能需点“应用修正”。`;
 $('libraryStatus').textContent=`eBird 名录 ${library.length.toLocaleString()} 项 · ${Object.keys(settings.locations).length} 个常用地点`;
 const open=new Set([...document.querySelectorAll('.checklist[open]')].map(e=>+e.dataset.g));
 $('groups').innerHTML=groups.map((g,i)=>{
  const r=results[i],needsSpecies=r.matches.some(m=>m.error||m.count.error);
  return `<details class="card checklist" data-g="${i}" ${open.has(i)?'open':''}><summary><div class="checklist-title">${esc(g.location||'地点缺失')}<small>${esc(g.date||'日期缺失')} · ${esc(g.time||'时间缺失')} · ${g.observations.length} 条</small></div><span class="pill ${r.ready?'':'warn'}">${r.ready?'就绪':'待补充'}</span></summary><div class="checklist-body">${r.errors.length?`<div class="issues"><ul>${r.errors.slice(0,10).map(s=>`<li>${esc(s)}</li>`).join('')}</ul>${r.errors.length>10?'其余问题见鸟种列表。':''}</div>`:''}${metadataForm(g)}${r.warnings.length?`<p class="notice">${[...new Set(r.warnings)].map(esc).join('<br>')}</p>`:''}<details class="optional" ${needsSpecies?'open':''}><summary>核对鸟种（${g.observations.length}）</summary><div class="species-scroll"><table><thead><tr><th>原始鸟种</th><th>eBird 对应</th><th>数量</th></tr></thead><tbody>${g.observations.map((o,j)=>{
   const m=r.matches[j];
   return `<tr><td>${esc(o.common||o.scientific)}<small>${esc(o.scientific)}</small></td><td>${m.taxon?`${esc(m.taxon.name)}<small>${esc(m.taxon.sci)}</small><button class="quiet" data-action="remap" data-o="${j}">更改</button>`:`<span class="species-error">${esc(m.error)}</span>${taxonControl(m,j)}`}${m.taxon&&o.remapping?taxonControl(m,j):''}</td><td><input aria-label="${esc(o.common||o.scientific)}数量" data-count="${j}" value="${esc(o.count)}">${m.count.error?'<small class="species-error">需确认</small>':''}<button class="quiet danger" data-action="removeObs" data-o="${j}">移除</button></td></tr>`;
  }).join('')}</tbody></table></div></details><div class="group-actions"><button class="quiet" data-action="remember">记住地点</button><button class="quiet danger" data-action="remove">移除清单</button></div></div></details>`;
 }).join('');
}
async function readTables(bytes,name){
 if(/\.csv$/i.test(name)){
  let value;try{value=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{value=new TextDecoder('gb18030').decode(bytes);}
  return [{name:'CSV',rows:B.parseCSV(value)}];
 }
 const book=XLSX.read(bytes,{type:'array',cellDates:false});
 return book.SheetNames.map(name=>({name,rows:XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:true})}));
}
async function importFiles(files){
 if(busy||!files.length)return;
 busy=true;$('files').disabled=true;message('');let failed=[],added=0,duplicates=0;
 try{
  for(const file of files){
   try{
    if(!/\.(xlsx?|csv)$/i.test(file.name))throw Error('请上传记录中心导出的 Excel 或 CSV。');
    if(file.size>50*1024*1024)throw Error('文件超过 50 MB，请分批导入。');
    const tables=await readTables(new Uint8Array(await file.arrayBuffer()),file.name);let incoming=[],errors=[];
    for(const table of tables){
     if(!table.rows.length)continue;
     try{
      const records=B.parseRows(table.rows,file.name,table.name);
      if(records.some(r=>r.meta.source!=='birdreport'))throw Error('当前仅支持记录中心转 eBird，请上传记录中心导出文件。');
      incoming.push(...B.groupRows(records));
     }catch(e){errors.push(e.message);}
    }
    const dataErrors=errors.filter(error=>!error.includes('未识别到鸟名与数量表头'));if(dataErrors.length)throw Error(dataErrors.join('；'));
    if(!incoming.length)throw Error(errors.join('；')||'未找到记录。');
    for(const g of incoming){
     if(groups.some(old=>old.id===g.id)){duplicates++;continue;}
     const cached=settings.locations[B.locationKey(g)];
     if(cached)for(const [key,value]of Object.entries(cached))if(B.blank(g[key]))g[key]=value;
     groups.push(g);added++;
    }
   }catch(e){failed.push(`${file.name}：${e.message}`);}
  }
  $('fileStatus').textContent=`已载入 ${groups.length} 份清单`;
  message([failed.join('\n'),duplicates?`已跳过 ${duplicates} 份重复报告。`:'',storageWarning].filter(Boolean).join('\n'));
 }finally{busy=false;$('files').disabled=false;$('files').value='';render();}
}
$('files').onchange=e=>importFiles([...e.target.files]);
$('dropzone').ondragover=e=>{e.preventDefault();$('dropzone').classList.add('dragging');};
$('dropzone').ondragleave=()=>$('dropzone').classList.remove('dragging');
$('dropzone').ondrop=e=>{e.preventDefault();$('dropzone').classList.remove('dragging');importFiles([...e.dataTransfer.files]);};
$('applyBatch').onclick=()=>{
 for(const g of groups)for(const [key,id]of [['observers','batchObservers'],['complete','batchComplete'],['protocol','batchProtocol'],['country','batchCountry']])if(B.blank(g[key])&&$(id).value)g[key]=$(id).value.trim();
 render();
};
$('groups').addEventListener('change',event=>{
 const el=event.target,box=el.closest('[data-g]');if(!box)return;const g=groups[+box.dataset.g];
 if(el.dataset.field){g[el.dataset.field]=el.value;if(['duration','date'].includes(el.dataset.field)){g.endDate='';g.endTime='';}render();}
 else if(el.dataset.count!==undefined){g.observations[+el.dataset.count].count=el.value;render();}
 else if(el.dataset.taxon!==undefined&&el.value){
  const o=g.observations[+el.dataset.taxon],name=B.names(o);o.overrides={...(o.overrides||{}),ebird:el.value};o.remapping=false;
  if(el.parentElement.querySelector('[data-remember]')?.checked){settings.rules['birdreport>ebird|'+(B.latin(name.scientific)||B.norm(name.common))]=el.value;save();}
  render();
 }
});
$('groups').addEventListener('input',event=>{
 if(event.target.dataset.search===undefined)return;const query=B.latin(event.target.value),select=event.target.nextElementSibling;
 const hits=query?library.filter(t=>[t.name,t.en,t.sci,t.code].some(v=>B.latin(v).includes(query))).slice(0,60):[];
 select.innerHTML='<option value="">请选择</option>'+hits.map(t=>`<option value="${esc(t.code)}">${esc(t.name)} · ${esc(t.sci)}</option>`).join('');
});
$('groups').addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');if(!button)return;const i=+button.closest('[data-g]').dataset.g,g=groups[i];
 switch(button.dataset.action){
  case 'remember':settings.locations[B.locationKey(g)]={lat:g.lat,lon:g.lon,coordSystem:g.coordSystem,country:g.country,province:g.province};save();message(`已记住地点：${g.location}`);break;
  case 'remove':groups.splice(i,1);break;
  case 'removeObs':g.observations.splice(+button.dataset.o,1);break;
  case 'remap':g.observations[+button.dataset.o].remapping=true;break;
 }
 render();
});
$('clear').onclick=()=>{groups=[];message('');$('fileStatus').textContent='尚未上传文件';render();};
$('download').onclick=()=>{
 try{
  const entries=groups.map(g=>({g,result:B.validate(g,'ebird',index,settings.rules)}));
  if(!entries.length||entries.some(e=>!e.result.ready))throw Error('请先补全所有清单。');
  const files=B.packEbird(entries),name=i=>`ebird_RECORD_FORMAT_SCIENTIFIC_ONLY_${String(i+1).padStart(3,'0')}.csv`;
  if(files.length===1)download(files[0],name(0),'text/csv;charset=utf-8');
  else{const zip={};files.forEach((csv,i)=>zip[name(i)]=fflate.strToU8(csv));download(fflate.zipSync(zip,{level:6}),'ebird_RECORD_FORMAT.zip','application/zip');}
  message(`已导出 ${groups.length} 份清单、${groups.reduce((n,g)=>n+g.observations.length,0)} 条记录。eBird 导入请选择 Record Format (Extended)。`);
 }catch(e){message(e.message);}
};
$('ebLibrary').onchange=async event=>{
 const file=event.target.files[0];if(!file)return;
 try{
  const tables=await readTables(new Uint8Array(await file.arrayBuffer()),file.name);let rows=[];
  for(const table of tables){
   let start=-1,columns={};
   for(let i=0;i<Math.min(30,table.rows.length);i++){
    const names=table.rows[i].map(B.norm),find=aliases=>names.findIndex(v=>aliases.some(a=>B.norm(a)===v));
    columns={name:find(['Common Name','COMMON_NAME','中文名']),sci:find(['Scientific Name','SCIENTIFIC_NAME','拉丁名']),code:find(['Species Code','SPECIES_CODE','编号']),category:find(['CATEGORY','Category'])};
    if(columns.name>=0&&columns.sci>=0&&columns.code>=0){start=i;break;}
   }
   if(start<0)continue;
   rows.push(...table.rows.slice(start+1).filter(r=>r[columns.name]&&r[columns.sci]&&r[columns.code]).map(r=>({name:B.text(r[columns.name]),en:B.text(r[columns.name]),sci:B.text(r[columns.sci]),code:B.text(r[columns.code]),category:columns.category>=0?B.text(r[columns.category]):'species'})));
  }
  if(!rows.length||new Set(rows.map(t=>t.code)).size!==rows.length)throw Error('名录需包含唯一 SPECIES_CODE、COMMON_NAME 和 SCIENTIFIC_NAME。');
  library=rows;settings.library=rows;index=B.buildIndex(library,BIRD_DATA.reviewSplits);save();render();message(`已更新 ${rows.length} 项 eBird 名录。`);
 }catch(e){message(e.message);}finally{event.target.value='';}
};
$('exportSettings').onclick=()=>download(JSON.stringify({birdBridgeSettings:1,...settings},null,2),'birdreport-to-ebird-settings.json','application/json');
$('importSettings').onchange=async event=>{
 try{
  const value=JSON.parse(await event.target.files[0].text()),rows=value.library||value.libraries?.ebird||null;
  if(value.birdBridgeSettings!==1||!value.rules||!value.locations||(rows&&(!Array.isArray(rows)||rows.some(t=>!t.code||!t.sci||!t.name))))throw Error('备份文件无效。');
  settings={rules:value.rules,locations:value.locations,library:rows};library=rows||BIRD_DATA.ebird;index=B.buildIndex(library,BIRD_DATA.reviewSplits);save();render();message('已恢复对应与地点。');
 }catch(e){message(e.message);}finally{event.target.value='';}
};
$('resetSettings').onclick=()=>{if(!confirm('清除本机保存的对应、地点和自定义名录？'))return;settings=defaults();library=BIRD_DATA.ebird;index=B.buildIndex(library,BIRD_DATA.reviewSplits);save();render();};
render();if(storageWarning)message(storageWarning);
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
