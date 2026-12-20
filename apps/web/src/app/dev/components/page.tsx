import { notFound } from "next/navigation";
import { ComponentPreview } from "./preview";

/** Local preview of the cinema primitives. Not served in production. */
export default function DevComponents() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ComponentPreview />;
}
