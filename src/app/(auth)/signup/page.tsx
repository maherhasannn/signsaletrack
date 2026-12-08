import { SignupForm } from "./form";
export const metadata = { title: "Create account" };
export default async function Page({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  return <SignupForm email={typeof sp.email === "string" ? sp.email : ""} />;
}
