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
            <div className="h-full w-full flex flex-col items-center justify-center bg-[#050505] text-[#e0e0e0] p-6 text-center">
                <h1 className="text-2xl font-bold text-danger tracking-widest uppercase mb-2">
                    System Failure
                </h1>
                <p className="text-xs text-[#888] font-mono mb-6 max-w-[320px] break-words">
                    {this.state.message}
                </p>
                <div className="flex flex-col gap-2 w-full max-w-[240px]">
                    <button
                        type="button"
                        onClick={this.handleReload}
                        className="bg-primary text-black font-bold uppercase text-xs py-2.5 px-4 cursor-pointer border-none hover:brightness-110"
                    >
                        Reload
                    </button>
                    <button
                        type="button"
                        onClick={this.handleResetSave}
                        className="bg-transparent text-danger border border-danger font-bold uppercase text-xs py-2 px-4 cursor-pointer hover:bg-danger hover:text-black transition-colors"
                    >
                        Clear Save &amp; Restart
                    </button>
                </div>
            </div>
        );
    }
}
