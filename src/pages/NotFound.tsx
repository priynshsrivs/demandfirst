import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <Compass className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-sm text-muted-foreground">This page does not exist, or the pool was removed when the demo was reset.</p>
      <div className="flex gap-2">
        <Button asChild variant="outline"><Link to="/pools">Browse pools</Link></Button>
        <Button asChild><Link to="/">Go home</Link></Button>
      </div>
    </div>
  );
}
