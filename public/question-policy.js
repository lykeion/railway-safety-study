function questionDuplicateKey(q){return q.id;}
function uniquePracticeQuestions(items){return [...new Map(items.map(q=>[q.id,q])).values()];}
function questionDuplicateIds(q){return [q.id];}
function questionLearningRecord(q){return record(q);}
function questionGenerationUsage(q,history){const used=history.questions[q.id]||{};return {count:used.count||0,last:used.last||0};}
function questionMatchesPracticeScope(){return true;}
function sanitizeLearningPolicy(data){return data;}
