// 마지막으로 시작한 요청만 결과를 쓰게 하는 요청 번호입니다.
// 달력 장을 받는 사이 다른 틀 고르기가 일어나면 무효화해, 늦게 온 장이 아무것도 하지 않게 합니다(리뷰 Spec 1).
export const createLatestRequest = () => {
  let latestRequestId = 0;
  return {
    start: (): number => {
      latestRequestId += 1;
      return latestRequestId;
    },
    cancel: (): void => {
      latestRequestId += 1;
    },
    isLatest: (requestId: number): boolean => requestId === latestRequestId,
  };
};
