import { redirect } from "next/navigation";

/** Compatibility for old profile links; /konto retains its session checks. */
export default function AccountAliasPage() {
  redirect("/konto");
}
