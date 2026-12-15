import { Component, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { actions } from "@/data/store";

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <AlertTriangle className="size-8 text-destructive" aria-hidden />
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">{this.state.error.message || "An unexpected error occurred."}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => location.reload()}>Reload</Button>
          <Button onClick={() => { actions.reset(); this.setState({ error: null }); location.hash = "#/"; }}>Reset demo and go home</Button>
        </div>
      </div>
    );
  }
}
