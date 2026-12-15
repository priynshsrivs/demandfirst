import { lazy, Suspense } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { Layout } from "@/components/Layout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { TourProvider } from "@/demo/tour";
import Landing from "@/pages/Landing";

const Pools = lazy(() => import("@/pages/Pools"));
const PoolDetail = lazy(() => import("@/pages/PoolDetail"));
const Buyer = lazy(() => import("@/pages/Buyer"));
const Maker = lazy(() => import("@/pages/Maker"));
const Admin = lazy(() => import("@/pages/Admin"));
const MapPage = lazy(() => import("@/pages/MapPage"));
const Pitch = lazy(() => import("@/pages/Pitch"));
const NotFound = lazy(() => import("@/pages/NotFound"));

function PageFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-10 sm:px-6" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <TourProvider>
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Landing />} />
                <Route path="pools" element={<Pools />} />
                <Route path="pools/:id" element={<PoolDetail />} />
                <Route path="buyer" element={<Buyer />} />
                <Route path="maker" element={<Maker />} />
                <Route path="admin" element={<Admin />} />
                <Route path="map" element={<MapPage />} />
                <Route path="pitch" element={<Pitch />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </TourProvider>
      <Toaster richColors closeButton position="top-center" theme="system" />
    </HashRouter>
  );
}
