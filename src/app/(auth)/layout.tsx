import Link from "next/link";
import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 block text-center text-2xl">
          <Logo />
        </Link>
        <div className="card p-6">{children}</div>
      </div>
    </main>
  );
}
