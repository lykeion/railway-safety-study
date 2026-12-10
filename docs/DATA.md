# 문항 입력 형식

최상위 필드는 schemaVersion 1, examId railway-safety, 문제집 id, title, demo와 questions입니다. 문제집 id는 영문·숫자·밑줄·하이픈만 사용합니다. 개인 자료는 demo를 false로 둡니다. id demo-v1은 가상 체험에 사용합니다.

| 문항 필드 | 내용 |
| --- | --- |
| id | 자료 안에서 고유한 문자열 |
| subject_name | 교통법규·교통안전관리론·철도공학·열차운전 중 하나 |
| chapter_id, chapter_name | 직접 정한 단원 식별자와 제목 |
| question | 문제 본문 |
| choices | number와 text를 가진 선택지 2~9개 |
| selection_mode | single 또는 multiple |
| answer_numbers | 원래 선택지 번호의 정답 배열 |
| needs_review | 정답 검토 필요 여부, 기본 false |
| explanation | 선택, 기본 해설 |
| concept_tags | 선택, 문자열 배열 |
| type_group_id | 선택, 유사 유형 식별자 |
| supplementary | 선택, 보충 해설 객체 |

단일 정답은 정답 배열 길이가 1, 복수 정답은 2 이상이어야 합니다. 검토 필요 문항은 정답 배열을 비울 수 있으며 채점과 시험 출제에서 제외합니다. 단원은 과목 안에서 chapter_id로 묶으며 같은 ID에는 같은 제목을 사용합니다.

보충 해설은 summary와 선택적인 choices, related_concepts, sources, checked_at을 사용합니다. choices의 각 항목은 number와 explanation, sources의 각 항목은 title과 HTTPS url을 가집니다. 선택지별 해설은 화면 순서에 맞게 번호를 표시합니다.

이미지·PDF·실행 코드·임의 HTML은 입력 규격에 포함하지 않습니다. 문항의 HTML처럼 보이는 텍스트도 글자로 표시합니다. 파일 크기는 20MB, 문항 수는 최대 10,000개입니다.

빈 배열은 정상 빈 상태를 표현할 수 있지만, 기존 문제집을 자동으로 빈 파일로 교체하지 않습니다. 빈 화면 전환은 별도 버튼을 사용합니다.

개인 자료 파일은 user-data 폴더에 보관할 수 있습니다. 이 폴더와 backups는 Git 추적에서 제외됩니다. 공개 저장소에 올릴 파일은 직접 만든 가상 예제만 사용하세요.
