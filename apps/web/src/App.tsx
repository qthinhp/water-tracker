import { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase, syncTimezone } from "./lib/supabase";
import Login from "./screens/Login";
import Today from "./screens/Today";
import ScanRoute from "./screens/ScanRoute";
import History from "./screens/History";
import Settings from "./screens/Settings";
import RegisterBottle from "./screens/RegisterBottle";
import Bottles from "./screens/Bottles";
import Buddies from "./screens/Buddies";
import PetPicker from "./screens/PetPicker";
import { DEFAULT_PET, PetFull } from "./art/Pet";
import { PetProvider } from "./lib/pet";

function Ambient() {
  // a handful of slow pastel bubbles drifting up behind everything
  const bubbles = [
    { left: "8%", size: 46, dur: 26, delay: 0 },
    { left: "22%", size: 24, dur: 34, delay: 8 },
    { left: "55%", size: 34, dur: 30, delay: 4 },
    { left: "78%", size: 20, dur: 38, delay: 14 },
    { left: "90%", size: 40, dur: 28, delay: 10 },
  ];
  return (
    <div className="ambient" aria-hidden="true">
      {bubbles.map((b, i) => (
        <span key={i} style={{
          left: b.left, width: b.size, height: b.size,
          animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s`,
        }} />
      ))}
    </div>
  );
}

function Gate({ session }: { session: Session | null }) {
  const location = useLocation();

  // A tapped sticker may land here signed-out: remember where to resume.
  useEffect(() => {
    if (!session && location.pathname.startsWith("/t/")) {
      sessionStorage.setItem("resume-scan", location.pathname);
    }
  }, [session, location.pathname]);

  if (!session) return <Login />;

  return (
    <Routes>
      <Route path="/" element={<Today />} />
      <Route path="/t/:code" element={<ScanRoute />} />
      <Route path="/history" element={<History />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/buddies" element={<Buddies />} />
      <Route path="/pet" element={<PetPicker />} />
      <Route path="/bottles" element={<Bottles />} />
      <Route path="/bottles/new" element={<RegisterBottle />} />
      <Route path="*" element={<Today />} />
    </Routes>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setBooted(true);
      if (data.session) void syncTimezone();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) void syncTimezone();
      // Resume an interrupted sticker tap right after sign-in.
      const resume = sessionStorage.getItem("resume-scan");
      if (s && resume) {
        sessionStorage.removeItem("resume-scan");
        if (!location.pathname.startsWith("/t/")) location.assign(resume);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!booted) {
    return (
      <div className="shell" style={{ justifyContent: "center", alignItems: "center" }}>
        <PetFull pet={DEFAULT_PET} mood="content" size={110} />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Ambient />
      <PetProvider>
        <Gate session={session} />
      </PetProvider>
    </BrowserRouter>
  );
}
