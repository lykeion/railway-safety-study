(function(g){
 'use strict';
 const subjects=['교통법규','교통안전관리론','철도공학','열차운전'];
 const text=(value,name,max=50000)=>{if(typeof value!=='string'||!value.trim()||value.length>max)throw Error(name+' 형식이 올바르지 않습니다.');return value.trim();};
 function normalize(input){
  if(!input||input.schemaVersion!==1||input.examId!=='railway-safety'||!Array.isArray(input.questions))throw Error('철교안 문제집 형식이 아닙니다.');
  if(input.questions.length>10000)throw Error('문항 수는 10,000개 이하로 준비해 주세요.');
  const id=text(input.id,'문제집 ID',80);if(!/^[a-z0-9][a-z0-9_-]*$/i.test(id))throw Error('문제집 ID는 영문·숫자·밑줄·하이픈을 사용하세요.');
  const seen=new Set(),chapters=new Map();
  const questions=input.questions.map((q,index)=>{
   const label=(index+1)+'번째 문항',qid=text(q?.id,label+' ID',120);
   if(seen.has(qid))throw Error('중복 문항 ID: '+qid);seen.add(qid);
   const subject=subjects.indexOf(q.subject_name);if(subject<0)throw Error(label+' 과목명이 올바르지 않습니다.');
   const chapterId=text(q.chapter_id,label+' 단원 ID',120),chapterName=text(q.chapter_name,label+' 단원명',200),chapterKey=subject+':'+chapterId;
   if(chapters.has(chapterKey)&&chapters.get(chapterKey).name!==chapterName)throw Error(label+'의 단원명이 같은 단원 ID와 일치하지 않습니다.');
   if(!chapters.has(chapterKey))chapters.set(chapterKey,{number:[...chapters.keys()].filter(k=>k.startsWith(subject+':')).length+1,name:chapterName});
   if(!Array.isArray(q.choices)||q.choices.length<2||q.choices.length>9)throw Error(label+' 선택지는 2~9개여야 합니다.');
   const numbers=new Set();const choices=q.choices.map(c=>{if(!Number.isSafeInteger(c.number)||c.number<1||c.number>20||numbers.has(c.number))throw Error(label+' 선택지 번호가 올바르지 않습니다.');numbers.add(c.number);return {number:c.number,text:text(c.text,label+' 선택지')};});
   if(!['single','multiple'].includes(q.selection_mode))throw Error(label+' 선택 방식을 확인해 주세요.');
   if(typeof q.needs_review!=='boolean'&&q.needs_review!==undefined)throw Error(label+' 검토 상태를 확인해 주세요.');
   const review=q.needs_review===true,answers=q.answer_numbers;
   if(!Array.isArray(answers)||answers.some(n=>!numbers.has(n))||new Set(answers).size!==answers.length||(!review&&(q.selection_mode==='single'?answers.length!==1:answers.length<2)))throw Error(label+' 정답 번호를 확인해 주세요.');
   if(q.concept_tags!==undefined&&(!Array.isArray(q.concept_tags)||q.concept_tags.some(t=>typeof t!=='string'||t.length>200)))throw Error(label+' 개념 태그를 확인해 주세요.');
   if(q.explanation!==undefined&&(typeof q.explanation!=='string'||q.explanation.length>50000))throw Error(label+' 해설을 확인해 주세요.');
   const chapter=chapters.get(chapterKey),question=text(q.question,label+' 본문');
   let supplement=null;
   if(q.supplementary!=null){const s=q.supplementary;if(typeof s!=='object'||Array.isArray(s)||!Array.isArray(s.choices||[])||!Array.isArray(s.sources||[])||!Array.isArray(s.related_concepts||[]))throw Error(label+' 보충 해설 형식을 확인해 주세요.');
    supplement={summary:text(s.summary,label+' 보충 해설'),choices:(s.choices||[]).map(c=>{if(!numbers.has(c.number))throw Error(label+' 보충 해설 선택지 번호를 확인해 주세요.');return {number:c.number,explanation:text(c.explanation,label+' 선택지 해설')};}),sources:(s.sources||[]).map(item=>{const url=new URL(item.url);if(url.protocol!=='https:')throw Error('근거 링크는 HTTPS 주소를 사용하세요.');return {title:text(item.title,'근거 제목',300),url:url.href};}),related_concepts:(s.related_concepts||[]).map(v=>text(v,'관련 개념',200)),checked_at:typeof s.checked_at==='string'?s.checked_at.slice(0,30):'',question_signature:JSON.stringify([question,choices])};
   }
   return {id:qid,subject_name:subjects[subject],subject_number:subject+1,chapter_number:chapter.number,chapter_name:chapter.name,original_question_number:index+1,question,choices,
    selection_mode:q.selection_mode,answer:!review&&answers.length===1?answers[0]:null,printed_answer_numbers:[...answers],confirmed_answer_numbers:review?null:[...answers],answer_confirmation:review?null:{source:'사용자 입력'},answer_verification:null,
    needs_review:review,review_reasons:review?['정답 확인 필요']:[],explanation:q.explanation||'',concept_tags:[...new Set(q.concept_tags||[])],type_group_id:typeof q.type_group_id==='string'?q.type_group_id:qid,
    assets:[],printed_pages:[],pdf_pages:[],source_relative_path:'',asset_base:'',exam_year:null,exact_question_frequency:null,researched_explanation:supplement};
  });
  return {id,title:text(input.title||id,'문제집 이름',200),demo:input.demo===true,questions};
 }
 const empty=()=>({schemaVersion:1,examId:'railway-safety',id:'empty',title:'빈 학습 화면',demo:false,questions:[]});
 const api={subjects,normalize,empty};g.RailwayData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
