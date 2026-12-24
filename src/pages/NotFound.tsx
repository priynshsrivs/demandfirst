import { ButtonLink } from "@/ui/Button";
import { Product } from "@/ui/Product";
import { PageHead } from "@/ui/bits";

export default function NotFound() {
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
        </div>
      </div>
      <Product icon="package" eager sizes="24rem" className="mt-10 w-full max-w-sm" />
    </div>
  );
}
