import { CapLink, Page } from "@/components/ui";

export default function NotFound() {
  return (
    <Page narrow>
      <h1 className="display text-4xl">There is no page here.</h1>
      <p className="mt-4 text-dim">The address may have changed since you saved it.</p>
      <div className="mt-7"><CapLink href="/">Go to training</CapLink></div>
    </Page>
  );
}
