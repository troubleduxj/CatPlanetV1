import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** minimal inline fallback (for canvases inside pages) */
  compact?: boolean;
}

interface State {
  hasError: boolean;
  message?: string;
}

/**
 * Catches render/runtime errors in its subtree. Used at page level and around
 * 3D canvases so a WebGL failure degrades gracefully instead of a blank app.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error),
    };
  }

  componentDidCatch(error: unknown) {
    console.error('[ErrorBoundary]', error);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    if (this.props.compact) {
      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            background: 'radial-gradient(circle at 50% 30%, #141a2a 0%, #0a0d16 76%)',
            color: 'var(--text-dim)',
            fontSize: 13,
            textAlign: 'center',
            padding: 20,
          }}
        >
          <div>
            <div style={{ fontSize: 30, marginBottom: 8 }}>🪐</div>
            3D view unavailable on this device
          </div>
        </div>
      );
    }

    return (
      <div className="page page-pad" style={{ justifyContent: 'center' }}>
        <div className="empty-state">
          <div className="glyph">🪐</div>
          <h2 className="display">Something drifted off course</h2>
          <p className="muted small">{this.state.message ?? 'Unexpected error'}</p>
          <button className="btn btn-ghost" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
