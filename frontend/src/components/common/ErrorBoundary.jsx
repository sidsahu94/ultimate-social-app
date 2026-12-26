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
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#0D0A0C] text-[#F7F7FC]">
          <div className="max-w-xl text-center bg-[#141013] p-8 rounded border border-white/10">
            <h2 className="text-2xl font-black mb-2 text-[#B8914B] font-serif">Something went wrong</h2>
            <p className="text-[#CBD5E1]/80 mb-6 font-light">
              An unexpected error occurred. Please try refreshing the page.
            </p>
            
            <details className="text-left text-xs text-[#CBD5E1]/60 bg-[#0A111E] p-4 rounded-lg overflow-auto max-h-48 mb-6 border border-white/5">
              <summary className="cursor-pointer font-bold mb-2 hover:text-[#60A5FA] transition">View Technical Details</summary>
              <pre className="whitespace-pre-wrap font-mono">
                {this.state.error && this.state.error.toString()}
                <br />
                {this.state.info && this.state.info.componentStack}
              </pre>
            </details>

            <div className="flex flex-wrap gap-3 justify-center">
              <button
                onClick={() => this.setState({ hasError: false, error: null, info: null })}
                className="px-6 py-2.5 rounded-lg bg-[#1E3F66]/20 border border-[#1E3F66]/40 text-[#60A5FA] font-bold hover:bg-[#1E3F66]/30 transition cursor-pointer"
              >
                Try Again
              </button>
              <button 
                onClick={() => window.location.reload()} 
                className="px-6 py-2.5 rounded-lg bg-[#1E3F66] text-[#F8FAFC] font-bold hover:opacity-90 transition border border-white/10 cursor-pointer"
              >
                Reload Page
              </button>
              <button 
                onClick={() => window.location.href = '/'} 
                className="px-6 py-2.5 rounded-lg border border-white/10 text-[#CBD5E1] hover:bg-[#EFE7DC]/5 transition cursor-pointer"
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
