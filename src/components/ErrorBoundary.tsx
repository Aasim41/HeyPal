'use client';

import React, { Component, type ReactNode } from 'react';
import { AlertTriangle, Copy, Home, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, copied: false };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('HeyPal ErrorBoundary caught:', error, errorInfo);
  }

  private handleCopy = () => {
    const msg = `HeyPal Error\n${this.state.error?.name || 'Error'}: ${this.state.error?.message || 'Unknown'}\nRoute: ${typeof window !== 'undefined' ? window.location.pathname : ''}`;
    try {
      navigator.clipboard?.writeText(msg);
      this.setState({ copied: true });
    } catch {}
  };

  private handleReload = () => {
    this.setState({ hasError: false, error: null, copied: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: null, copied: false });
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF6F1] text-[#2E1F18] flex items-center justify-center p-5">
          <div className="w-full max-w-sm bg-white border border-[#E5D7C8] rounded-3xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FDF2EC] border border-[#EED5C7] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-[#B5542B]" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display font-bold text-lg text-[#2E1F18]">
                Something went wrong
              </h1>
              <p className="text-xs text-[#7A6150] leading-relaxed">
                Your data is safely stored on this device. Tap below to continue cleanly.
              </p>
            </div>
            {this.state.error?.message && (
              <p className="text-[11px] text-[#7A543B] bg-[#FAF6F1] border border-[#E9DCCD] rounded-xl p-2.5 break-words font-mono text-left max-h-24 overflow-auto">
                {this.state.error.message}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="py-2.5 px-3 rounded-xl bg-[#2A6B4F] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reload
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="py-2.5 px-3 rounded-xl bg-[#FAF6F1] border border-[#E5D7C8] text-[#3F2C21] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <Home className="w-3.5 h-3.5" /> Home
              </button>
            </div>
            <button
              type="button"
              onClick={this.handleCopy}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7A543B] underline"
            >
              <Copy className="w-3 h-3" /> {this.state.copied ? 'Details copied' : 'Copy error details'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
