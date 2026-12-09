import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Landing } from "@/components/landing/landing";

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  return <Landing />;
}
