import { Component } from "react";
import type { ReactNode } from "react";
import { reportCaughtError } from "../utils/uiInteractionTracking";

type AppErrorBoundaryProps = { children: ReactNode };
type AppErrorBoundaryState = { hasError: boolean };

// 화면을 그리다 오류가 나면 흰 화면 대신 안내를 보입니다. 오류 경계는 React 구조상 클래스 컴포넌트여야 합니다.
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    reportCaughtError(error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="app-container" style={{ alignItems: "center", justifyContent: "center", padding: 16 }}>
        <div role="alert" className="linear-card linear-card--static" style={{ width: "min(480px, 100%)", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: 14, boxShadow: "var(--shadow-lg)" }}>
          <h1 style={{ margin: 0, fontSize: "var(--linear-text-xl)" }}>편집기에 문제가 생겼어요</h1>
          <div>
            <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.6 }}>꾸미던 작업은 지워졌을 수 있어요. 죄송해요.</p>
            <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.6 }}>다시 시작해도 계속 안 되면 직원을 불러 주세요.</p>
          </div>
          <button
            type="button"
            className="linear-button linear-button--primary"
            style={{ minHeight: "44px", fontSize: "15px" }}
            onClick={() => window.location.reload()}
          >
            다시 시작하기
          </button>
        </div>
      </div>
    );
  }
}
