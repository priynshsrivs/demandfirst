import { useState } from "react";
import { isOpen } from "@/data/pricing";
import { useStore } from "@/data/store";
import type { Pool } from "@/data/types";
import { PoolRow } from "@/parts/pool-bits";
import { ButtonLink } from "@/ui/Button";
import { Choice } from "@/ui/Field";
import { Empty, PageHead } from "@/ui/bits";

type Filter = "all" | "bidding" | "pooling" | "done";
const KEEP: Record<Filter, (p: Pool) => boolean> = {
  all: () => true,
  bidding: (p) => p.status === "bidding" && isOpen(p),
  pooling: (p) => p.status === "pooling" && isOpen(p),
  done: (p) => !isOpen(p),
};

export default function Pools() {
  const pools = useStore((s) => s.pools);
  const [filter, setFilter] = useState<Filter>("all");
  const shown = pools.filter(KEEP[filter]);
  return (
    <div className="sheet-w pb-16">
      <PageHead title="Pools" actions={<ButtonLink to="/buyer">Write a demand</ButtonLink>}>
        A pool is everyone who asked for the same thing. Counts include verified buyers only. Factories can bid at any
        time, and a bid can be accepted once the target is reached.
      </PageHead>
      <Choice
        legend="Show pools"
        hideLegend
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "bidding", label: "Bidding" },
          { value: "pooling", label: "Gathering" },
          { value: "done", label: "Finished" },
        ]}
      />
      {shown.length ? (
        <ul className="mt-6 border-b border-edge">
          {shown.map((p) => (
            <PoolRow key={p.id} pool={p} />
          ))}
        </ul>
      ) : (
        <div className="mt-6">
          <Empty
            title="No pools here right now"
            action={
              <ButtonLink to="/buyer" kind="line">
                Write a demand
              </ButtonLink>
            }
          >
            Write what you want. If nobody is asking for it yet, you can start the pool.
          </Empty>
        </div>
      )}
    </div>
  );
}
