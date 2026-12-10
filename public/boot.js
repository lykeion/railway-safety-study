(async function(){
 'use strict';
 const selectionKey='railway-share-selected-v1',message=document.querySelector('#sync-status');
 const status=text=>{message.textContent=text;document.querySelector('#settings-status').textContent=text;};
 const fileText=async file=>{if(!file||file.size>20000000)throw Error('20MB 이하 JSON 파일을 선택해 주세요.');return JSON.parse(await file.text());};
 const digest=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const download=(value,name)=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 async function install(raw){const book=RailwayData.normalize(raw);if(raw.demo!==true&&raw.id==='demo-v1')throw Error('문제집 ID demo-v1은 가상 체험용입니다.');const version=await digest(JSON.stringify(book)),mode=book.demo?'demo':'personal',key=mode+':'+book.id;await RailnoteCache.put('share-book:'+key,{raw,book:{...book,version}});localStorage.setItem(selectionKey,key);location.reload();}
 let saved;
 try {const selected=localStorage.getItem(selectionKey);saved=selected?await RailnoteCache.get('share-book:'+selected):null;}catch(error){throw Error('기기 저장소를 사용할 수 없습니다. '+error.message);}
 const raw=saved?.raw||RailwayData.empty(),checked=RailwayData.normalize(raw),version=await digest(JSON.stringify(checked)),book={...checked,version};
 const scope='railway-share:'+(book.demo?'demo':'personal')+':'+book.id;
 globalThis.RailnoteData=book;
 globalThis.RailnoteExamContext=Object.freeze({id:'railway-safety',title:'철도교통안전관리자',subjects:RailwayData.subjects,miniQuotas:[5,5,5,5],fullQuotas:[50,25,25,25],localScope:scope,localKey:key=>scope+':'+key});
 const owned=key=>key.startsWith(scope+':')||key.startsWith('railnote-learning-rounds-v1:'+scope+':')||key==='railnote-review-round-v1:'+scope;
 globalThis.RailwayShare={async useDemo(){try{await install(RailwayDemo.create());}catch(e){status(e.message);}},scope};
 document.querySelector('#account-menu').onclick=()=>document.querySelector('#account-dialog').showModal();
 document.querySelectorAll('[data-close-dialog]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.closeDialog).close());
 document.addEventListener('click',event=>{if(event.target.closest('[data-use-demo]'))RailwayShare.useDemo();if(event.target.closest('[data-open-import]'))document.querySelector('#book-file').click();});
 document.querySelector('#book-file').onchange=async event=>{try{const value=await fileText(event.target.files[0]),candidate=RailwayData.normalize(value);if(!candidate.questions.length){status('빈 파일입니다. 기존 문제집을 유지합니다. 빈 화면은 별도 버튼으로 열 수 있습니다.');return;}if(!confirm(candidate.title+' · '+candidate.questions.length+'문항을 사용할까요? 기존 문제집 기록은 유지됩니다.'))return;await install(value);}catch(e){status(e.message);}finally{event.target.value='';}};
 document.querySelector('#empty-book').onclick=()=>{localStorage.removeItem(selectionKey);location.reload();};
 document.querySelector('#export-book').onclick=()=>download(raw,'railway-book.json');
 document.querySelector('#keep-data').onclick=async()=>{try{status(await navigator.storage?.persist?.()?'기기 저장 유지가 허용되었습니다.':'저장 유지 여부는 브라우저가 관리합니다.');}catch(e){status(e.message);}};
 const mode=document.querySelector('#data-mode');mode.textContent=book.demo?'가상 예제 체험 · 실제 학습 자료가 아닙니다':book.title;mode.classList.toggle('demo',book.demo);document.querySelector('#book-info').textContent=book.title+' · '+book.questions.length+'문항 · 기기 내 저장';
 for(const name of ['sync-model.js','question-policy.js','content.js','question-screen.js','exam-session.js','exam.js','concept-catalog.js','concept-notes.js','wrong-review.js','explanation-tabs.js','sidebar.js','page-clock.js','app.js'])await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=name;script.onload=resolve;script.onerror=()=>reject(Error(name+' 파일을 불러오지 못했습니다.'));document.body.append(script);});
 document.querySelector('#export').onclick=()=>{saveActiveLearningSession();if(examSaveError){status('진행 상태를 저장하지 못했습니다. 다시 시도해 주세요.');return;}const entries=Object.fromEntries(Object.keys(localStorage).filter(owned).map(key=>[key,localStorage.getItem(key)]));download({schemaVersion:1,examId:'railway-safety',scope,bookVersion:book.version,entries},'railway-progress.json');};
 document.querySelector('#progress-file').onchange=async event=>{try{const value=await fileText(event.target.files[0]);if(value.schemaVersion!==1||value.examId!=='railway-safety'||value.scope!==scope||value.bookVersion!==book.version||!value.entries||typeof value.entries!=='object'||Array.isArray(value.entries))throw Error('현재 자료와 일치하는 기록 백업이 아닙니다.');for(const [key,item]of Object.entries(value.entries)){if(!owned(key)||typeof item!=='string')throw Error('백업의 저장 범위가 올바르지 않습니다.');JSON.parse(item);}if(!confirm('현재 문제집의 기록을 백업 내용으로 복원할까요?'))return;const before=Object.fromEntries(Object.keys(localStorage).filter(owned).map(key=>[key,localStorage.getItem(key)]));try{Object.keys(localStorage).filter(owned).forEach(key=>localStorage.removeItem(key));for(const[key,item]of Object.entries(value.entries))localStorage.setItem(key,item);}catch(error){Object.keys(localStorage).filter(owned).forEach(key=>localStorage.removeItem(key));for(const[key,item]of Object.entries(before))localStorage.setItem(key,item);throw error;}location.reload();}catch(e){status(e.message);}finally{event.target.value='';}};
 document.querySelector('#boot-gate').hidden=true;document.body.classList.remove('booting');
 if(!book.questions.length)document.querySelectorAll('#stats .stat')[1]?.querySelector('strong')?.replaceChildren(document.createTextNode('—'));
 window.addEventListener('beforeunload',()=>saveActiveLearningSession());
})().catch(error=>{document.querySelector('#boot-message').textContent=error.message;console.error(error);});
