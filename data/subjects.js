// 과목 목록 (샘플 교재 목차 순서). 과목 내용은 data/<id>.js (이론·문제)와 data/<id>_gen.js (자동 출제 규칙)로 추가한다.
// 내용 파일이 없는 과목은 첫 화면에 "준비 중"으로 표시된다.
window.SUBJECTS = [
  { id: 'sensor', name: '센서 활용 기술' },
  { id: 'elec', name: '전기 전자 장치 조립' },
  { id: 'hmi', name: 'HMI 프로그램 개발' },
  { id: 'plc', name: 'PLC 특수 모듈 프로그램 개발' },
  { id: 'drawing', name: '조립 도면 작성' },
  { id: 'pneumatic', name: '공기압 제어' },
  { id: 'fastener', name: '체결 요소 설계' },
  { id: 'motor', name: '모터 제어' },
  { id: 'hydraulic', name: '유압 제어' },
];
