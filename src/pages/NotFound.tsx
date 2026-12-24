import { useState } from "react";
import { secret } from "@/eggs/secrets";
import { Button, ButtonLink } from "@/ui/Button";
import { Product } from "@/ui/Product";
import { PageHead, Tape } from "@/ui/bits";

export default function NotFound() {
  const [asked, setAsked] = useState(false);
  return (
    <div className="sheet-w grid items-center gap-x-12 pb-20 md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div>
        <PageHead title="Nothing is made here">
          This address does not lead to a page. The link may be old, or typed wrongly.
        </PageHead>
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink to="/">Go to the start</ButtonLink>
          <ButtonLink to="/pools" kind="line">
            See the pools
          </ButtonLink>
          {!asked && (
            <Button
              kind="quiet"
              onClick={() => {
                setAsked(true);
                secret("lost", "Counted. Tell 399 friends.");
              }}
            >
              I want this page
            </Button>
          )}
        </div>
        {asked && (
          <div className="enter panel mt-6 max-w-lg p-5">
            <p>
              <span className="num text-[1.5rem] font-bold">1</span> of 400 people want this page
            </p>
            <Tape value={1} target={400} unit="people" className="mt-3" />
            <p className="mt-3 text-soft">We make it when the pool is full. One person counts once.</p>
          </div>
        )}
      </div>
      <Product icon="package" eager sizes="24rem" className="mt-10 w-full max-w-sm" />
    </div>
  );
}
