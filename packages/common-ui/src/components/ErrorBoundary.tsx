import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
    children: ReactNode;
    /** What to do about an error, shown beneath the message saying there's been one. Given as a function, it's passed one to call to show the children again. */
    suggestion?: ReactNode | ((tryAgain: () => void) => ReactNode);
}

interface State {
    hasError: boolean;
    error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Uncaught error:', error, errorInfo);
    }

    private readonly tryAgain = () => {
        this.setState({ hasError: false, error: undefined });
    };

    public render() {
        if (this.state.hasError) {
            const { suggestion } = this.props;

            return (
                <div style={{ padding: '1em' }}>
                    <h1>Sorry... there was an error</h1>
                    <p>Something went wrong while rendering the application.</p>
                    {typeof suggestion === 'function' ? suggestion(this.tryAgain) : suggestion}
                    <details style={{ whiteSpace: 'pre-wrap' }}>
                        {this.state.error && this.state.error.toString()}
                        <br />
                        {this.state.error?.stack}
                    </details>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
