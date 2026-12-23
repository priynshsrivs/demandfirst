import { HashRouter, Route, Routes } from "react-router-dom";
import { TourProvider } from "@/demo/TourProvider";
import { Shell } from "@/parts/Shell";
import { PAGES as P } from "@/pages";
import Landing from "@/pages/Landing";

/** Every screen, without a router, so the build can render the landing page to plain HTML. */
export function Screens() {
  return (
    <TourProvider>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Landing />} />
          <Route path="pools" element={<P.pools />} />
          <Route path="pools/:id" element={<P.pool />} />
          <Route path="buyer" element={<P.buyer />} />
          <Route path="maker" element={<P.maker />} />
          <Route path="admin" element={<P.admin />} />
          <Route path="map" element={<P.map />} />
          <Route path="ai" element={<P.ai />} />
          <Route path="pitch" element={<P.pitch />} />
          <Route path="live" element={<P.live />} />
          <Route path="join/:code?" element={<P.join />} />
          <Route path="*" element={<P.missing />} />
        </Route>
      </Routes>
    </TourProvider>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Screens />
    </HashRouter>
  );
}
