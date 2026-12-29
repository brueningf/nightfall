import React from 'react';
import { clearSave } from '../engine/persistence';

interface ErrorBoundaryProps {
    children: React.ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
    message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    public constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false, message: '' };
    }

    public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return {
            hasError: true,
            message: error.message || 'An unexpected error occurred.',
        };
    }

    public override componentDidCatch(error: Error, info: React.ErrorInfo): void {
        console.error('Unhandled UI error:', error, info.componentStack);
    }

    private handleReload = (): void => {
        window.location.reload();
    };

    private handleResetSave = (): void => {
        clearSave();
        window.location.reload();
    };

    public override render(): React.ReactNode {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <div className="h-full w-full flex flex-col items-center justify-center bg-[#07070c] text-[#e8eef5] p-5 text-center relative">
                <div className="absolute inset-0 pixel-scanlines pointer-events-none" />
                <div className="relative z-10 pixel-panel bg-[#141422] border-[#e03c28] p-6 w-full max-w-[300px] flex flex-col items-center">
                    <span className="bg-[#7a131c] border-2 border-[#e03c28] text-[#e8eef5] text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-0.5 mb-3">
                        FATAL ERROR
                    </span>
                    <h1 className="text-xl font-bold text-[#e03c28] tracking-[0.18em] uppercase pixel-text-shadow mb-3 m-0">
                        System Failure
                    </h1>
                    <p className="pixel-panel-dark p-2.5 text-[11px] text-[#8b9bb4] font-mono mb-5 w-full break-words m-0">
                        {this.state.message}
                    </p>
                    <div className="flex flex-col gap-2.5 w-full">
                        <button
                            type="button"
                            onClick={this.handleReload}
                            className="pixel-btn bg-[#1e6b4f] border-[#33d6a6] text-[#e8eef5] text-xs py-2.5 px-4 hover:bg-[#33d6a6] hover:text-[#07070c]"
                        >
                            Reload
                        </button>
                        <button
                            type="button"
                            onClick={this.handleResetSave}
                            className="pixel-btn bg-[#7a131c] border-[#e03c28] text-[#e8eef5] text-xs py-2 px-4 hover:bg-[#e03c28] hover:text-[#07070c]"
                        >
                            Clear Save &amp; Restart
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}
