import { ButtonLink } from "@/ui/Button";
import { PageHead } from "@/ui/bits";

export default function NotFound() {
  return (
    <div className="sheet-w pb-24">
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
  );
}
