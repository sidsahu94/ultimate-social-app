// frontend/src/components/common/ErrorBoundary.jsx
import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('Uncaught error:', error, info);
    this.setState({ info });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#04070D] text-[#F7F7FC]">
          <div className="max-w-xl text-center bg-[#070B14] p-8 rounded-xl border border-white/10">
            <h2 className="text-2xl font-black mb-2 text-[#B8914B] font-serif">Something went wrong</h2>
            <p className="text-[#CBD5E1]/80 mb-6 font-light">
              An unexpected error occurred. Please try refreshing the page.
            </p>
            
            <details className="text-left text-xs text-[#CBD5E1]/60 bg-[#0A111E] p-4 rounded-2xl overflow-auto max-h-48 mb-6 border border-white/5">
              <summary className="cursor-pointer font-bold mb-2 hover:text-[#2563EB] transition">View Technical Details</summary>
              <pre className="whitespace-pre-wrap font-mono">
                {this.state.error && this.state.error.toString()}
                <br />
                {this.state.info && this.state.info.componentStack}
              </pre>
            </details>

            <div className="flex flex-wrap gap-3 justify-center">
              <button
                onClick={() => this.setState({ hasError: false, error: null, info: null })}
                className="px-6 py-2.5 rounded-2xl bg-[#2563EB]/20 border border-[#2563EB]/40 text-[#2563EB] font-bold hover:bg-[#2563EB]/30 transition"
              >
                Try Again
              </button>
              <button 
                onClick={() => window.location.reload()} 
                className="px-6 py-2.5 rounded-2xl bg-[#2563EB] text-white font-bold hover:opacity-90 transition shadow-blue-900/30 border border-white/10"
              >
                Reload Page
              </button>
              <button 
                onClick={() => window.location.href = '/'} 
                className="px-6 py-2.5 rounded-2xl border border-white/10 text-[#CBD5E1] hover:bg-white/5 transition"
              >
                Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
