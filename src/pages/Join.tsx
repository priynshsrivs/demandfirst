import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { store, useStore } from "@/data/store";
import { enterSession, resumeSession, useSession } from "@/live/session";
import { Opening } from "@/parts/live";
import { Button, ButtonLink } from "@/ui/Button";
import { PageHead } from "@/ui/bits";
import { toast } from "@/ui/toast";
import { CodeForm } from "./Live";

/** Where a scanned code lands: take a seat, then go straight to the action. */
export default function Join() {
  const { code = "" } = useParams();
  const go = useNavigate();
  const session = useSession(),
    live = useStore((s) => s.live);
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(""),
    here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const enter = useCallback(
    async (c: string) => {
      setError(null);
      try {
        const { seat } = await enterSession(c);
        const maker = seat.maker && !seat.buyer;
        toast.success(
          seat.admin ? "You are the host" : maker ? "You are in, as a manufacturer" : "You are in, as a buyer",
          "Everyone in this session sees what you do. Do not enter anything private.",
        );
        // Waiting in line can take a while. Do not pull away someone who went to look at another page.
        if (here.current) void go(maker ? "/maker" : "/pools/vit-hoodie", { replace: true });
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [go],
  );
  useEffect(() => {
    if (!code || tried.current === code) return;
    tried.current = code;
    // Someone who is already in a session decides for themselves whether to switch.
    void resumeSession().then(() => {
      if (!store.shared()) void enter(code);
    });
  }, [code, enter]);

  if (live)
    return (
      <div className="sheet-w pb-16">
        <PageHead title="You are already in a session">Joining another one takes you out of this one.</PageHead>
        <div className="flex flex-wrap gap-2.5">
          <Button onClick={() => void enter(code)} disabled={!code || session.kind === "opening"}>
            Switch to the new one
          </Button>
          <ButtonLink to="/live" kind="line">
            Stay where I am
          </ButtonLink>
        </div>
        {error && (
          <p role="alert" className="mt-4 font-medium text-bad">
            {error}
          </p>
        )}
      </div>
    );
  if (code && !error)
    return (
      <div className="sheet-w min-h-[60vh] pb-16">
        <PageHead title="Joining the session" />
        <Opening label="Finding your seat" />
      </div>
    );
  return (
    <div className="sheet-w pb-16">
      <PageHead title="Join a session">Type the code from the host’s screen.</PageHead>
      <div className="panel max-w-xl p-5 sm:p-8">
        <CodeForm
          error={error}
          onCode={(c) => {
            if (c === code) void enter(c);
            else void go(`/join/${c}`);
          }}
          busy={session.kind === "opening"}
        />
      </div>
      <p className="mt-6">
        <ButtonLink to="/pools" kind="line">
          Use the demo on this device
        </ButtonLink>
      </p>
    </div>
  );
}
